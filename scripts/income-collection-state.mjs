import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const maxStateBytes = 128 * 1024;
const maxRetryAfterMs = 7 * day;
const backoff = [5 * 60_000, 30 * 60_000, 2 * hour, 12 * hour];
// Access failures are rechecked instead of blocked forever: a 403 is often a
// transient anti-bot or rate-limit response, not a permanent refusal.
const blockedRecheckMs = (code, previousCode) => code === 'forbidden'
  ? (previousCode === 'forbidden' ? 7 * day : day)
  : code === 'auth' ? 7 * day : 30 * day;

export const incomeStateFile = 'income-collection-state.json';
export const pendingIncomeFile = 'pending-income-monitor.json';
export const incomeIntakeFile = '.income-intake.json';
export const maxIncomeCaptureBytes = 250 * 1024;

export class IncomeCollectionError extends Error {
  constructor(code, message, resumeAt = 0) {
    super(message);
    this.code = code;
    this.resumeAt = resumeAt;
  }
}

export const newIncomeState = () => ({ version: 1, lastFullScanAt: null, sources: {}, hosts: {} });

export function canonicalIncomeUrl(input) {
  const url = new URL(input);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
    isIP(hostname) || !hostname.includes('.') || /\.(?:local|localhost|internal)\.?$/i.test(hostname)) {
    throw new IncomeCollectionError('invalid-url', '规则来源不是可采集的 HTTPS 官网地址');
  }
  url.hash = '';
  // Keep content IDs, locale and repeated/query-order-sensitive parameters intact.
  const parameters = url.search.slice(1).split('&').filter(field =>
    !/^(?:utm_[a-z0-9_]+|fbclid|gclid)(?:=|$)/i.test(field));
  url.search = parameters.length ? parameters.join('&') : '';
  return url;
}

export function incomeHost(url) {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

export function retryAfterAt(header, now) {
  if (!header) return 0;
  // Cap the pause: an upstream returning a far-future date or a huge number
  // of seconds must not silence the whole host indefinitely.
  if (/^\d+$/.test(header)) return now + Math.min(Number(header) * 1000, maxRetryAfterMs);
  const date = Date.parse(header);
  return Number.isFinite(date) && date >= now ? Math.min(date, now + maxRetryAfterMs) : 0;
}

const cappedResumeAt = (resumeAt, now) =>
  Number.isFinite(resumeAt) ? Math.min(Math.max(resumeAt, now), now + maxRetryAfterMs) : now;

export function incomeSourceState(state, id, target) {
  const previous = state.sources[id];
  return previous?.url === target.href ? previous : { url: target.href };
}

export function incomeRetryAt(state, source, now) {
  const pause = state.hosts[incomeHost(new URL(source.url))] ?? 0;
  return Math.max(source.nextAttemptAt ?? 0, source.blockedUntil ?? 0, pause > now ? pause : 0);
}

export function hasDueIncomeRetry(state, now) {
  return Object.values(state.sources).some(source =>
    source.nextAttemptAt != null && incomeRetryAt(state, source, now) <= now);
}

export function recordIncomeFailure(previous, failure, now, random) {
  const source = { ...previous, code: failure.code, reason: failure.message, failedAt: now };
  delete source.nextAttemptAt;
  delete source.blocked;
  delete source.blockedUntil;
  if (failure.code === 'host-pause') return { ...source, nextAttemptAt: cappedResumeAt(failure.resumeAt, now) };

  if (['temporary', 'rate-limited', 'unreadable', 'request'].includes(failure.code)) {
    const continuing = previous.firstFailureAt != null && now - previous.firstFailureAt < day;
    const firstFailureAt = continuing ? previous.firstFailureAt : now;
    const attempts = continuing ? (previous.attempts ?? 0) + 1 : 1;
    const delay = previous.probe ? undefined : backoff[attempts - 1];
    const retryAt = Math.max(now + Math.ceil((delay ?? day) * (1 + random() * 0.1)),
      cappedResumeAt(failure.resumeAt, now));
    const probe = !delay || retryAt > firstFailureAt + day;
    const nextAttemptAt = probe ? Math.max(retryAt, now + day) : retryAt;
    return { ...source, firstFailureAt, attempts, nextAttemptAt, probe };
  }

  delete source.firstFailureAt;
  delete source.attempts;
  delete source.probe;
  if (failure.code === 'missing' && previous.code !== 'missing') return { ...source, nextAttemptAt: now + day };
  if (['missing', 'gone', 'auth', 'forbidden', 'invalid-url', 'redirect'].includes(failure.code)) {
    const blockedUntil = now + blockedRecheckMs(failure.code, previous.code);
    return { ...source, blockedUntil, nextAttemptAt: blockedUntil };
  }
  // The page loaded but no evidence matched. Retry on the full-scan cadence
  // instead of waiting for a full scan to notice the page changed.
  if (failure.code === 'evidence-gap') return { ...source, nextAttemptAt: now + 6 * hour };
  return source;
}

export function assertPrivateIncomeDir(directory, publicDirectory) {
  if (!directory) return;
  const path = relative(resolve(publicDirectory), resolve(directory));
  if (!path || (path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path))) {
    throw new Error('收入采集私有目录必须位于公开输出目录之外');
  }
}

export async function readIncomeState(directory) {
  if (!directory) return newIncomeState();
  const path = join(directory, incomeStateFile);
  try {
    if ((await stat(path)).size > maxStateBytes) throw new Error('收入采集状态文件过大');
    const state = JSON.parse(await readFile(path, 'utf8'));
    if (state?.version !== 1 || !(state.lastFullScanAt === null || Number.isFinite(state.lastFullScanAt)) ||
      !state.sources || Array.isArray(state.sources) || typeof state.sources !== 'object' ||
      !state.hosts || Array.isArray(state.hosts) || typeof state.hosts !== 'object' ||
      Object.values(state.sources).some(source => !source || typeof source.url !== 'string' ||
        canonicalIncomeUrl(source.url).href !== source.url ||
        ['nextAttemptAt', 'blockedUntil', 'firstFailureAt', 'failedAt', 'observedAt', 'changedAt', 'attempts'].some(field =>
          source[field] !== undefined && !Number.isSafeInteger(source[field])) ||
        (source.blocked !== undefined && typeof source.blocked !== 'boolean') ||
        (source.hash !== undefined && !/^[a-f0-9]{64}$/.test(source.hash))) ||
      Object.values(state.hosts).some(until => !Number.isFinite(until))) {
      throw new Error('收入采集状态文件格式无效');
    }
    // Migrate the legacy permanent `blocked: true` flag to a recheck time so
    // sources blocked by older versions are retried instead of stuck forever.
    for (const source of Object.values(state.sources)) {
      if (source.blocked) {
        source.blockedUntil ??= (source.failedAt ?? Date.now()) + blockedRecheckMs(source.code, source.code);
        source.nextAttemptAt ??= source.blockedUntil;
      }
      delete source.blocked;
    }
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return newIncomeState();
    // A corrupt state file restored from cache would otherwise fail every
    // run until someone clears it by hand. Quarantine it and start fresh;
    // the worst case is retrying some sources earlier than planned.
    const quarantine = `${path}.corrupt-${Date.now()}`;
    try {
      await rename(path, quarantine);
    } catch {
      throw error;
    }
    console.warn(`收入采集状态文件已隔离并重新开始：${quarantine}（${error.message}）`);
    return newIncomeState();
  }
}

async function atomicPrivateWrite(path, data, immutable = false) {
  await mkdir(dirname(path), { mode: 0o700, recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, data, { flag: 'wx', mode: 0o600 });
    if (immutable) {
      try { await link(temporary, path); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    } else await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function saveIncomeState(directory, state) {
  const body = JSON.stringify(state) + '\n';
  if (Buffer.byteLength(body) > maxStateBytes) throw new Error('收入采集状态文件过大');
  await atomicPrivateWrite(join(directory, incomeStateFile), body);
}

export async function writeIncomeIntake(directory, captures) {
  await atomicPrivateWrite(join(directory, incomeIntakeFile), JSON.stringify(captures) + '\n');
}

async function writeMissingSnapshot(path, data) {
  try {
    await stat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await atomicPrivateWrite(path, data, true);
  }
}

export const defaultIncomeHistoryKeep = 20;

async function pruneIncomeHistory(directory, sourceKey, keep) {
  const sourceDir = join(directory, 'source', sourceKey);
  const revisions = (await readdir(sourceDir).catch(() => []))
    .filter(name => /^\d+-[a-f0-9]{64}\.json$/.test(name))
    .sort((a, b) => Number(a.split('-')[0]) - Number(b.split('-')[0]) || a.localeCompare(b));
  const pruned = revisions.slice(0, Math.max(0, revisions.length - keep));
  if (!pruned.length) return;
  for (const name of pruned) await rm(join(sourceDir, name), { force: true });
  // Body snapshots are shared by content hash across sources; only delete a
  // pruned body when no remaining revision anywhere still references it.
  const referenced = new Set();
  for (const key of await readdir(join(directory, 'source')).catch(() => [])) {
    for (const name of await readdir(join(directory, 'source', key)).catch(() => [])) {
      const match = name.match(/^\d+-([a-f0-9]{64})\.json$/);
      if (match) referenced.add(match[1]);
    }
  }
  for (const name of pruned) {
    const hash = name.match(/^\d+-([a-f0-9]{64})\.json$/)[1];
    if (!referenced.has(hash)) await rm(join(directory, 'body', hash + '.html'), { force: true });
  }
}

export async function observeIncomePage(directory, previous, body, now, keep = defaultIncomeHistoryKeep) {
  const hash = createHash('sha256').update(body).digest('hex');
  const revision = { hash, observedAt: now, changedAt: previous.hash === hash ? previous.changedAt ?? now : now };
  if (!directory) return revision;

  const rawPath = join(directory, 'body', hash + '.html');
  await writeMissingSnapshot(rawPath, body);
  const sourceKey = createHash('sha256').update(previous.url).digest('hex');
  const revisionPath = join(directory, 'source', sourceKey, `${revision.changedAt}-${hash}.json`);
  await writeMissingSnapshot(revisionPath, JSON.stringify({ url: previous.url, hash, capturedAt: revision.changedAt }) + '\n');
  // Self-hosted private history otherwise grows without bound.
  await pruneIncomeHistory(directory, sourceKey,
    Number.isSafeInteger(keep) && keep > 0 ? keep : defaultIncomeHistoryKeep);
  return revision;
}
