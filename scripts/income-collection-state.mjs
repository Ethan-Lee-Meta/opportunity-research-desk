import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const hour = 60 * 60 * 1000;
const maxStateBytes = 128 * 1024;
const backoff = [5 * 60_000, 30 * 60_000, 2 * hour, 12 * hour];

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
  const date = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
  return Number.isFinite(date) && date >= now && date <= 8.64e15 ? date : 0;
}

export function incomeSourceState(state, id, target) {
  const previous = state.sources[id];
  return previous?.url === target.href ? previous : { url: target.href };
}

export function incomeRetryAt(state, source, now) {
  const pause = state.hosts[incomeHost(new URL(source.url))] ?? 0;
  return Math.max(source.nextAttemptAt ?? 0, pause > now ? pause : 0);
}

export function hasDueIncomeRetry(state, now) {
  return Object.values(state.sources).some(source =>
    source.nextAttemptAt != null && incomeRetryAt(state, source, now) <= now);
}

export function recordIncomeFailure(previous, failure, now, random) {
  const source = { ...previous, code: failure.code, reason: failure.message, failedAt: now };
  delete source.nextAttemptAt;
  delete source.blocked;
  if (failure.code === 'host-pause') return { ...source, nextAttemptAt: failure.resumeAt };

  if (failure.code === 'temporary' || failure.code === 'rate-limited') {
    const continuing = previous.firstFailureAt != null && now - previous.firstFailureAt < 24 * hour;
    const firstFailureAt = continuing ? previous.firstFailureAt : now;
    const attempts = continuing ? (previous.attempts ?? 0) + 1 : 1;
    const delay = previous.probe ? undefined : backoff[attempts - 1];
    const retryAt = Math.max(now + Math.ceil((delay ?? 24 * hour) * (1 + random() * 0.1)), failure.resumeAt);
    const probe = !delay || retryAt > firstFailureAt + 24 * hour;
    const nextAttemptAt = probe ? Math.max(retryAt, now + 24 * hour) : retryAt;
    return { ...source, firstFailureAt, attempts, nextAttemptAt, probe };
  }

  delete source.firstFailureAt;
  delete source.attempts;
  delete source.probe;
  if (failure.code === 'missing' && previous.code !== 'missing') return { ...source, nextAttemptAt: now + 24 * hour };
  if (['missing', 'gone', 'auth', 'forbidden', 'invalid-url', 'redirect'].includes(failure.code)) {
    return { ...source, blocked: true };
  }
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
  try {
    const path = join(directory, incomeStateFile);
    if ((await stat(path)).size > maxStateBytes) throw new Error('收入采集状态文件过大');
    const state = JSON.parse(await readFile(path, 'utf8'));
    if (state?.version !== 1 || !(state.lastFullScanAt === null || Number.isFinite(state.lastFullScanAt)) ||
      !state.sources || Array.isArray(state.sources) || typeof state.sources !== 'object' ||
      !state.hosts || Array.isArray(state.hosts) || typeof state.hosts !== 'object' ||
      Object.values(state.sources).some(source => !source || typeof source.url !== 'string' ||
        canonicalIncomeUrl(source.url).href !== source.url ||
        ['nextAttemptAt', 'firstFailureAt', 'failedAt', 'observedAt', 'changedAt', 'attempts'].some(field =>
          source[field] !== undefined && !Number.isSafeInteger(source[field])) ||
        (source.hash !== undefined && !/^[a-f0-9]{64}$/.test(source.hash))) ||
      Object.values(state.hosts).some(until => !Number.isFinite(until))) {
      throw new Error('收入采集状态文件格式无效');
    }
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return newIncomeState();
    throw error;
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

export async function observeIncomePage(directory, previous, body, now) {
  const hash = createHash('sha256').update(body).digest('hex');
  const revision = { hash, observedAt: now, changedAt: previous.hash === hash ? previous.changedAt ?? now : now };
  if (!directory) return revision;

  const rawPath = join(directory, 'body', hash + '.html');
  await writeMissingSnapshot(rawPath, body);
  const sourceKey = createHash('sha256').update(previous.url).digest('hex');
  const revisionPath = join(directory, 'source', sourceKey, `${revision.changedAt}-${hash}.json`);
  await writeMissingSnapshot(revisionPath, JSON.stringify({ url: previous.url, hash, capturedAt: revision.changedAt }) + '\n');
  return revision;
}
