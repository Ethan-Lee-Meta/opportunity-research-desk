import { execFile } from 'node:child_process';
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import {
  assertPrivateIncomeDir, hasDueIncomeRetry, incomeIntakeFile, incomeStateFile,
  maxIncomeCaptureBytes, pendingIncomeFile, readIncomeState,
} from './income-collection-state.mjs';

const defaultMonitorUrl = 'http://47.120.61.170/api/monitor';
const maxSiteBytes = 16 * 1024 * 1024;
const maxMonitorBytes = 2 * 1024 * 1024;
const maxIncomeBytes = 1024 * 1024;
const incomeIntervalMs = 6 * 60 * 60 * 1000;
const incomeFile = 'income-monitor.json';
const execute = promisify(execFile);
const digest = body => createHash('sha256').update(body).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shortText = (value, length) => typeof value === 'string' && value.length > 0 && value.length <= length;
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

class RelayError extends Error {}

function assert(condition, message) {
  if (!condition) throw new RelayError(message);
}

function credentialHeaders(env) {
  const token = env.DESK_SITES_SERVICE_TOKEN;
  const key = env.DESK_SYNC_KEY;
  assert(shortText(token, 8192) && /^[\x21-\x7e]+$/.test(token), 'DESK_SITES_SERVICE_TOKEN is missing or invalid');
  assert(shortText(key, 8192) && /^[\x21-\x7e]+$/.test(key), 'DESK_SYNC_KEY is missing or invalid');
  return { 'OAI-Sites-Authorization': `Bearer ${token}`, 'X-Desk-Sync-Key': key };
}

function siteOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new RelayError('Set DESK_SITES_ORIGIN to the published HTTPS Site origin'); }
  assert(url.protocol === 'https:' && url.hostname.endsWith('.chatgpt.site') && !url.username && !url.password &&
    !url.port && url.pathname === '/' && !url.search && !url.hash, 'DESK_SITES_ORIGIN must be a bare HTTPS *.chatgpt.site origin');
  return url.origin;
}

function monitorUrl(env) {
  // The ECS monitor endpoint is public and its snapshot is signature-checked,
  // so plain HTTP to the current IP-only host is tolerable for now. Allow
  // DESK_MONITOR_URL to point at an HTTPS domain once one exists, without a
  // code change; credentials in the URL are never accepted.
  const value = env.DESK_MONITOR_URL || defaultMonitorUrl;
  let url;
  try { url = new URL(value); } catch { throw new RelayError('DESK_MONITOR_URL is not a valid URL'); }
  assert(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password,
    'DESK_MONITOR_URL must be an http(s) URL without credentials');
  if (url.protocol === 'http:' && value !== defaultMonitorUrl) {
    console.warn(`DESK_MONITOR_URL uses plain HTTP (${url.origin}); prefer HTTPS once a domain is available`);
  }
  return url.href;
}

function publicUrl(value) {
  if (!shortText(value, 2000)) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

async function request(fetchImpl, url, options, label) {
  let response;
  try {
    response = await fetchImpl(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(40_000) });
  } catch { throw new RelayError(`${label}: connection failed or timed out`); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new RelayError(`${label}: HTTP ${response.status}`);
  }
  return response;
}

async function bytes(response, maximum, label) {
  assert(response.body && Number(response.headers.get('content-length') ?? 0) <= maximum, `${label}: missing or oversized body`);
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      assert(length <= maximum, `${label}: oversized body`);
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof RelayError) throw error;
    throw new RelayError(`${label}: response could not be read`);
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks, length);
}

function parse(body, label) {
  try { return JSON.parse(body.toString('utf8')); } catch { throw new RelayError(`${label}: invalid JSON`); }
}

const assetTypes = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  ico: 'image/x-icon', woff2: 'font/woff2',
};

function siteExport(value) {
  assert(object(value) && value.version === 1 && shortText(value.revision, 150) && object(value.research) &&
    value.research.lastRun === null && Array.isArray(value.research.entries) && value.research.entries.length <= 500 &&
    object(value.assets) && Object.hasOwn(value.assets, '/index.html'), 'Site export: invalid public export format');
  const entries = [];
  const seen = new Set();
  for (const entry of value.research.entries) {
    assert(object(entry) && shortText(entry.category, 40) && shortText(entry.platform, 100) &&
      shortText(entry.title, 160) && shortText(entry.summary, 1200) && publicUrl(entry.sourceUrl) &&
      date(entry.observedOn) && /^\d{4}-\d{2}-\d{2}$/.test(entry.observedOn) && date(entry.updatedAt) &&
      (entry.detail === undefined || (typeof entry.detail === 'string' && entry.detail.length <= 3200)),
    'Site export: invalid public research record');
    const { id, category, platform, title, summary, sourceUrl, observedOn, detail = '', updatedAt } = entry;
    const identity = `${sourceUrl} ${observedOn}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    entries.push({ ...(Number.isSafeInteger(id) ? { id } : {}), category, platform, title, summary, sourceUrl, observedOn, detail, updatedAt });
  }
  const assets = Object.entries(value.assets).sort(([a], [b]) => a.localeCompare(b, 'en'));
  assert(assets.length <= 2000, 'Site export: too many assets');
  for (const [path, asset] of assets) {
    const extension = path.split('.').at(-1);
    const media = assetTypes[extension];
    assert(/^\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.[a-z0-9]+$/.test(path) &&
      path.length <= 250 && Object.hasOwn(assetTypes, extension) && object(asset) &&
      typeof asset.type === 'string' && asset.type.split(';', 1)[0] === media &&
      typeof asset.data === 'string' && typeof asset.binary === 'boolean' &&
      asset.binary === (extension !== 'svg' && (media.startsWith('image/') || media.startsWith('font/'))) &&
      (!asset.binary || Buffer.from(asset.data, 'base64').toString('base64') === asset.data), 'Site export: invalid asset');
  }
  return { version: 1, revision: value.revision, research: { entries, lastRun: null },
    assets: Object.fromEntries(assets.map(([path, { type, binary, data }]) => [path, { type, binary, data }])) };
}

function monitorSnapshot(value, now) {
  assert(object(value) && value.version === 1 && date(value.checkedAt) &&
    Date.parse(value.checkedAt) <= now + 10 * 60 * 1000 &&
    Array.isArray(value.sources) && value.sources.length > 0 && value.sources.length <= 200 &&
    Array.isArray(value.entries) && value.entries.length <= 2000 &&
    (value.history === undefined || (Array.isArray(value.history) && value.history.length <= 2000)),
  'ECS monitor: invalid snapshot');
  const sourceIds = new Set();
  for (const source of value.sources) {
    assert(object(source) && shortText(source.id, 200) && !sourceIds.has(source.id) && publicUrl(source.url) &&
      ['ok', 'stale', 'error', 'manual'].includes(source.status), 'ECS monitor: invalid or duplicate source');
    sourceIds.add(source.id);
  }
  const entryIds = new Set();
  for (const entry of [...value.entries, ...(value.history ?? [])]) {
    assert(object(entry) && shortText(entry.id, 1000) && !entryIds.has(entry.id) && sourceIds.has(entry.sourceId) &&
      shortText(entry.title, 1000) && publicUrl(entry.sourceUrl), 'ECS monitor: invalid or duplicate entry');
    entryIds.add(entry.id);
  }
  return value;
}

function monitorSignature(body, header, pem) {
  let key;
  try { key = createPublicKey(pem?.replace(/\\n/g, '\n')); } catch { throw new RelayError('DESK_MONITOR_PUBLIC_KEY is missing or invalid'); }
  assert(key.asymmetricKeyType === 'ed25519', 'DESK_MONITOR_PUBLIC_KEY must be an Ed25519 public key');
  assert(typeof header === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(header) &&
    verify(null, body, key, Buffer.from(header, 'base64')), 'ECS monitor: missing or invalid signature');
}

function assertNoCredentials(body, env) {
  for (const secret of [env.DESK_SITES_SERVICE_TOKEN, env.DESK_SYNC_KEY]) {
    assert(!secret || !body.includes(secret), 'Snapshot contained a service credential');
  }
}

async function previous(path) {
  try { return await readFile(path); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new RelayError('Could not read previous relay snapshot');
  }
}

async function replace(path, body) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, body, { flag: 'wx', mode: 0o600 });
    await rename(temp, path);
  } finally { await rm(temp, { force: true }); }
}

async function runIncomeCollector(directory, { stateDir, snapshotDir, intakeDir, retryOnly = false } = {}) {
  const script = fileURLToPath(new URL('./income-monitor.mjs', import.meta.url));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(path|systemroot|ssl_cert_file|ssl_cert_dir|node_extra_ca_certs)$/i.test(key)));
  if (stateDir) env.DESK_INCOME_STATE_DIR = resolve(stateDir);
  if (snapshotDir) env.DESK_INCOME_SNAPSHOT_DIR = resolve(snapshotDir);
  if (retryOnly) env.DESK_INCOME_RETRY_ONLY = '1';
  if (intakeDir) env.DESK_INCOME_INTAKE_DIR = resolve(intakeDir);
  const { stderr } = await execute(process.execPath, [script, directory],
    { env, timeout: 130_000, maxBuffer: 64 * 1024, windowsHide: true });
  // Surface collector warnings (quarantined state, omitted captures) in the
  // relay log instead of discarding the subprocess stderr.
  if (stderr.trim()) console.warn(stderr.trim());
}

async function readIncomeCaptures(directory) {
  const body = await previous(join(directory, incomeIntakeFile));
  if (!body) return [];
  assert(body.length <= 8 * 1024 * 1024, 'Income capture: staging file is oversized');
  const captures = parse(body, 'Income capture');
  assert(Array.isArray(captures) && captures.length <= 64 && captures.every(capture => object(capture) &&
    publicUrl(capture.url) && capture.channel === 'income-platform-monitor' && ['en', 'zh'].includes(capture.language) &&
    capture.kind === 'reference' && date(capture.capturedAt) && typeof capture.body === 'string' &&
    Buffer.byteLength(capture.body) <= maxIncomeCaptureBytes), 'Income capture: invalid staged records');
  return captures;
}

function incomeCaptureRequests(captures) {
  // Deterministic idempotency key per capture: URL + channel + body, with
  // capturedAt excluded so a retry of the same page content after a failed
  // intake carries the same key and the Site pipeline can deduplicate it.
  captures = captures.map(capture => ({ ...capture,
    idempotencyKey: digest(`${capture.url}\n${capture.channel}\n${capture.body}`) }));
  const bodies = [];
  let current = [];
  for (const capture of captures) {
    const next = [...current, capture];
    if (Buffer.byteLength(JSON.stringify({ captures: next })) > 1024 * 1024) {
      assert(current.length > 0, 'Income capture: one record cannot fit the intake request');
      bodies.push(JSON.stringify({ captures: current }));
      current = [capture];
      assert(Buffer.byteLength(JSON.stringify({ captures: current })) <= 1024 * 1024,
        'Income capture: one record cannot fit the intake request');
    } else current = next;
  }
  if (current.length) bodies.push(JSON.stringify({ captures: current }));
  return bodies;
}

function incomeTime(snapshot, now, label) {
  const size = Buffer.byteLength(snapshot);
  assert(size > 0 && size <= maxIncomeBytes, `${label}: missing or oversized snapshot`);
  const value = parse(snapshot, label);
  const checkedAt = value?.checkedAt;
  const time = Date.parse(checkedAt);
  assert(value?.version === 1 && Number.isFinite(time) && new Date(time).toISOString() === checkedAt &&
    time <= now + 10 * 60 * 1000 && Array.isArray(value.sources) && value.sources.length > 0,
  `${label}: invalid income snapshot`);
  return { checkedAt, time };
}

export async function relay({ out, mode = 'both', env = process.env, fetchImpl = fetch, now = Date.now(), collectIncome = runIncomeCollector }) {
  assert(out && ['both', 'site', 'monitor', 'income'].includes(mode), 'Choose both, site, monitor, or income and specify an output directory');
  const origin = siteOrigin(env.DESK_SITES_ORIGIN);
  const headers = { ...credentialHeaders(env), accept: 'application/json' };
  await mkdir(out, { recursive: true });
  const pipelineEnabled = env.DESK_INCOME_PIPELINE_INTAKE === '1';
  let captures = [];
  let captureFailure;

  async function syncSite(expectedIncomeAt) {
    const path = join(out, 'site-export.json');
    const response = await request(fetchImpl, `${origin}/api/sync/export`, { headers }, 'Site export');
    const raw = await bytes(response, maxSiteBytes, 'Site export');
    const data = siteExport(parse(raw, 'Site export'));
    if (expectedIncomeAt) {
      const asset = data.assets['/income-monitor.json'];
      assert(asset && incomeTime(asset.data, now, 'Site export income snapshot').checkedAt === expectedIncomeAt,
        'Site export: acknowledged income snapshot was not exported');
    }
    const snapshot = Buffer.from(JSON.stringify(data) + '\n');
    assertNoCredentials(snapshot, env);
    const old = await previous(path);
    if (old && digest(old) === digest(snapshot)) return 'unchanged';
    await replace(path, snapshot);
    return 'updated';
  }

  async function syncMonitor() {
    const path = join(out, 'monitor.json');
    // This is a public HTTP endpoint. No credentials or authenticated headers go to ECS.
    const response = await request(fetchImpl, monitorUrl(env), { headers: { accept: 'application/json' } }, 'ECS monitor');
    const snapshot = await bytes(response, maxMonitorBytes, 'ECS monitor');
    const signature = response.headers.get('X-Desk-Monitor-Signature');
    monitorSignature(snapshot, signature, env.DESK_MONITOR_PUBLIC_KEY);
    const data = monitorSnapshot(parse(snapshot, 'ECS monitor'), now);
    assertNoCredentials(snapshot, env);
    const old = await previous(path);
    if (old && digest(old) === digest(snapshot)) return 'unchanged';
    if (old) {
      const previousDate = parse(old, 'Previous ECS monitor').checkedAt;
      assert(date(previousDate) && Date.parse(data.checkedAt) >= Date.parse(previousDate), 'ECS monitor: snapshot is older than the last delivered one');
    }
    const acknowledgement = await request(fetchImpl, `${origin}/api/sync/monitor`, {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json', 'X-Desk-Monitor-Signature': signature }, body: snapshot,
    }, 'Site monitor');
    const confirmed = parse(await bytes(acknowledgement, 16384, 'Site monitor'), 'Site monitor');
    assert(confirmed?.version === 1 && confirmed.checkedAt === data.checkedAt && typeof confirmed.applied === 'boolean',
      'Site monitor: response did not acknowledge this snapshot');
    await replace(path, snapshot);
    return confirmed.applied ? 'updated' : 'already delivered';
  }

  async function syncIncome() {
    const path = join(out, incomeFile);
    const snapshotDir = env.DESK_INCOME_SNAPSHOT_DIR;
    const stateDir = env.DESK_INCOME_STATE_DIR || snapshotDir;
    assertPrivateIncomeDir(stateDir, out);
    assertPrivateIncomeDir(snapshotDir, out);
    const old = await previous(path);
    const prior = old && incomeTime(old, now, 'Previous income snapshot');
    const pendingPath = stateDir && join(stateDir, pendingIncomeFile);
    let pending = pendingPath ? await previous(pendingPath) : null;
    let pendingDate = null;
    if (pending) {
      try {
        pendingDate = incomeTime(pending, now, 'Pending income snapshot');
      } catch {
        // A corrupt pending snapshot restored from cache must not fail every
        // run. Quarantine it and fall through to a fresh collection.
        const quarantine = `${pendingPath}.corrupt-${now}`;
        await rename(pendingPath, quarantine).catch(() => rm(pendingPath, { force: true }));
        console.warn(`Pending income snapshot quarantined: ${quarantine}`);
        pending = null;
      }
    }
    // Acknowledgement can precede a failed branch push. Clear pending only once
    // the next relay checkout already contains this publication or a newer one.
    const canReplay = pendingDate && (!prior || pendingDate.time > prior.time);
    if (pending && !canReplay) await rm(pendingPath, { force: true });
    if (stateDir && !await stat(join(stateDir, incomeStateFile)).catch(() => null)) {
      // Cache restore is best-effort in the workflow; make a lost retry
      // state visible instead of silently restarting backoff from zero.
      console.warn('Income retry state not found (first run or cache miss); starting with fresh state');
    }
    const state = await readIncomeState(stateDir);
    const fullDue = !prior || mode === 'income' || now - (state.lastFullScanAt ?? prior.time) >= incomeIntervalMs;
    const retryDue = hasDueIncomeRetry(state, now);
    let snapshot = old;
    if (canReplay) snapshot = pending;
    else if (fullDue || retryDue) {
      // The collector can read the last acknowledged cache, but it cannot replace it.
      const staging = await mkdtemp(join(resolve(out), '.income-'));
      let intakeDir;
      try {
        if (pipelineEnabled) intakeDir = await mkdtemp(join(tmpdir(), 'desk-income-intake-'));
        const stagingFile = join(staging, incomeFile);
        if (old) await writeFile(stagingFile, old, { flag: 'wx', mode: 0o600 });
        let collectionFailed = false;
        try { await collectIncome(staging, { stateDir, snapshotDir, intakeDir, retryOnly: !fullDue }); }
        catch { collectionFailed = true; }
        if (intakeDir) {
          try { captures = await readIncomeCaptures(intakeDir); }
          catch (error) { captureFailure = error; }
        }
        if (collectionFailed) throw new RelayError('Income sources: collection failed; previous snapshot retained');
        snapshot = await previous(stagingFile);
        assert(snapshot, 'Income sources: collector did not produce a snapshot');
      } finally {
        await rm(staging, { recursive: true, force: true });
        if (intakeDir) await rm(intakeDir, { recursive: true, force: true });
      }
    }

    const { checkedAt, time } = incomeTime(snapshot, now, 'Income sources');
    const unchanged = old?.equals(snapshot);
    assert(!prior || time > prior.time || unchanged, 'Income sources: snapshot is older than or conflicts with the last delivered one');
    assertNoCredentials(snapshot, env);
    if (pendingPath && !unchanged && !canReplay) {
      await mkdir(stateDir, { recursive: true, mode: 0o700 });
      await replace(pendingPath, snapshot);
    }

    // Replaying the same acknowledged snapshot also repairs a lost publication.
    const acknowledgement = await request(fetchImpl, `${origin}/api/sync/income-monitor`, {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: snapshot,
    }, 'Site income monitor');
    const confirmed = parse(await bytes(acknowledgement, 16384, 'Site income monitor'), 'Site income monitor');
    assert(confirmed?.version === 1 && confirmed.checkedAt === checkedAt && typeof confirmed.applied === 'boolean',
      'Site income monitor: response did not acknowledge this snapshot');
    if (!unchanged) await replace(path, snapshot);
    const status = confirmed.applied ? 'updated' : unchanged ? 'unchanged' : 'already delivered';
    return { status, checkedAt };
  }

  const income = mode === 'both' || mode === 'income' ? syncIncome() : null;
  const jobs = [];
  if (mode !== 'monitor') jobs.push(['Site → GitHub', async () => {
    // Export after the income attempt so the ECS mirror sees the acknowledged snapshot.
    // A failed collection or delivery should still allow the original site export.
    const confirmedIncome = await income?.catch(() => null);
    return syncSite(confirmedIncome?.checkedAt);
  }]);
  if (mode === 'both' || mode === 'monitor') jobs.push(['ECS → Site → GitHub', syncMonitor]);
  if (income) jobs.push(['Income sources → Site → GitHub', async () => (await income).status]);
  if (income && pipelineEnabled) jobs.push(['Income references → Site pipeline', async () => {
    await income.catch(() => null);
    // The tick in `finally` is intentional: the weekly batch advances on
    // schedule even when intake fails, and failed captures are re-collected
    // and resubmitted on the next full scan. That is only safe because each
    // capture carries a deterministic idempotencyKey (see
    // incomeCaptureRequests); the Site pipeline must deduplicate on it
    // before DESK_INCOME_PIPELINE_INTAKE is enabled.
    try {
      if (captureFailure) throw captureFailure;
      for (const body of incomeCaptureRequests(captures)) {
        assertNoCredentials(body, env);
        const response = await request(fetchImpl, `${origin}/api/research-pipeline/intake`, {
          method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body,
        }, 'Site income capture intake');
        await response.body?.cancel();
      }
    } finally {
      const response = await request(fetchImpl, `${origin}/api/research-pipeline/tick`, { method: 'POST', headers }, 'Site research pipeline tick');
      await response.body?.cancel();
    }
    return captures.length ? 'submitted and ticked' : 'ticked';
  }]);
  const results = await Promise.allSettled(jobs.map(([, sync]) => sync()));
  return results.map((result, index) => ({ label: jobs[index][0],
    ...(result.status === 'fulfilled' ? { status: result.value } : {
      status: 'failed', error: result.reason instanceof RelayError ? result.reason.message : 'Unexpected relay failure',
    }),
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [, , out, mode] = process.argv;
    const results = await relay({ out, mode });
    for (const result of results) {
      const message = `${result.label}: ${result.status}${result.error ? ` (${result.error})` : ''}`;
      if (result.error) {
        console.error(message);
        process.exitCode = 1;
      } else console.log(message);
    }
  } catch (error) {
    console.error(error instanceof RelayError ? error.message : 'Relay configuration or output directory is unavailable');
    process.exitCode = 1;
  }
}
