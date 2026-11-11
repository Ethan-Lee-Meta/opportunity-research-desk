const syncSnapshotLimit = 1024 * 1024;
const deskTopLevelAssets = new Set([
  '/index.html', '/desk.css', '/desk.js', '/data.js', '/desk-hero.svg', '/desk-icon.svg',
  '/research-games.json', '/research-creator.json', '/followup-forge.json', '/followup-git.json',
  '/followup-kit.json', '/followup-meow.json', '/game-learning.json', '/transfer-methods.json',
  '/game-ideas.json', '/resources-3d.json', '/ai-catalog.json', '/ai-income.json',
  '/ai-games.json', '/ai-creator.json', '/ai-resources.json', '/ai-platforms.json',
  '/income-sources.json', '/income-evidence.json',
]);
const syncMediaPath = /^\/(?:visuals|creator-media)\/(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(?:png|svg)$/;
const syncIncomeCasePath = /^\/income-case-[a-z0-9-]+\.json$/;
const sensitiveQuery = /^(?:x-(?:amz|goog)-.*|.*(?:password|credential|signature|session|secret|token|cookie|authorization)|auth|key|api[_-]?key|sig|otp|email|phone|mobile)$/i;
const sensitiveText = [
  /[\w.%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  /(?:^|[^\d])(?:\+?86[ -]?)?1[3-9]\d(?:[ -]?\d){8}(?!\d)/,
  /(?:^|[^\d])\d{17}[\dXx](?!\d)/,
  /\b(?:localhost|(?:10|127)\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/i,
  /\b(?:sk-[\w-]{16,}|gh[pousr]_[a-z0-9]{20,}|github_pat_[\w-]{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{30,}|eyJ[\w-]{8,}\.[\w-]{12,}\.[\w-]{12,})\b/,
  /(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:bearer|basic)\s+[a-z0-9+/_=-]{12,})/i,
  /(?:password|passphrase|access[_ -]?key|api[_ -]?key|refresh[_ -]?token|authorization|secret|token|cookie|密码|密钥|令牌|私钥|身份证|手机号|微信号|住址|姓名|收件人|内部备注)\s*[:=：]\s*[^\s，。]{2,}/i,
  /[?&](?:x-amz-signature|x-goog-signature|token|secret|api[_-]?key|auth|password)=[^\s&#]+/i,
];

function isDeskFrontendAsset(path) {
  return deskTopLevelAssets.has(path) || syncIncomeCasePath.test(path) || syncMediaPath.test(path);
}

function syncPublicText(value, maxLength, multiline = false) {
  if (typeof value !== 'string') return '';
  const clean = (multiline
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    : value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ')).trim();
  if (!clean || sensitiveText.some(pattern => pattern.test(clean.normalize('NFKC')))) return '';
  return clean.slice(0, maxLength).toWellFormed();
}

function syncPublicUrl(value) {
  if (typeof value !== 'string' || value.length > 1800) return '';
  try {
    const url = new URL(value);
    const unsafeParams = params => [...params].some(([key, data]) =>
      sensitiveQuery.test(key) || sensitiveText.some(pattern => pattern.test(data.normalize('NFKC'))));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port ||
        !/[a-z0-9]\.[a-z]/i.test(url.hostname) || /\.(?:localhost|local|internal|test|invalid)$/i.test(url.hostname) ||
        unsafeParams(url.searchParams) || unsafeParams(new URLSearchParams(url.hash.slice(1))) ||
        !syncPublicText(decodeURIComponent(url.pathname), 1800)) return '';
    return url.href;
  } catch {
    return '';
  }
}

function syncIso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value ? value : null;
}

function syncDay(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && syncIso(value + 'T00:00:00.000Z') ? value : null;
}

function syncConfigured(env) {
  return typeof env.DESK_SYNC_TOKEN_SHA256 === 'string' && env.DESK_SYNC_TOKEN_SHA256.length > 0;
}

async function authorizedSync(request, env) {
  const secret = request.headers.get('X-Desk-Sync-Key') ?? '';
  const expected = env.DESK_SYNC_TOKEN_SHA256 ?? '';
  if (!/^[!-~]{32,256}$/.test(secret) || !/^[0-9a-f]{64}$/.test(expected)) return false;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const digest = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ digest.charCodeAt(i);
  return difference === 0;
}

function publicResearchEntry(row) {
  const sourceUrl = syncPublicUrl(row.sourceUrl);
  const observedOn = syncDay(row.observedOn);
  const platform = syncPublicText(row.platform, 60);
  const title = syncPublicText(row.title, 120);
  const summary = syncPublicText(row.summary, 500, true);
  if (!sourceUrl || !observedOn || !platform || !title || !summary || !categories.includes(row.category)) return null;
  return {
    id: row.id, category: row.category, platform, title, summary, sourceUrl, observedOn,
    detail: syncPublicText(row.detail, 1600, true), updatedAt: syncIso(row.updatedAt) ?? observedOn + 'T00:00:00.000Z',
  };
}

async function exportForDesk(env) {
  const research = await readResearch(env.DB, true);
  const rows = new Map([...research.entries, ...research.incomeEntries].map(row => [row.id, row]));
  const entries = Array.from(rows.values(), publicResearchEntry).filter(Boolean);
  const frontend = Object.fromEntries(Object.entries(assets).filter(([path]) => isDeskFrontendAsset(path)));
  frontend['/income-monitor.json'] = { type: 'application/json; charset=utf-8', binary: false, data: await incomeMonitorJson(env) };
  return {
    version: 1,
    revision: assetRevision,
    research: { entries, lastRun: null },
    assets: frontend,
  };
}

const syncSourceStates = new Set(['ok', 'stale', 'error', 'manual']);
const syncEntryTypes = new Set(['game', 'developer']);
const syncId = value => typeof value === 'string' && /^[a-z0-9:_-]{1,160}$/i.test(value) ? value : '';
const syncCount = value => Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 1_000_000) : 0;
const syncRank = value => Number.isSafeInteger(value) && value > 0 && value <= 1000 ? value : null;

function syncMonitorSource(row) {
  if (!plainObject(row)) return null;
  const id = syncId(row.id);
  const platform = syncPublicText(row.platform, 90);
  const title = syncPublicText(row.title, 150);
  const url = syncPublicUrl(row.url);
  if (!id || !platform || !title || !url || !syncEntryTypes.has(row.category) || !syncSourceStates.has(row.status)) return null;
  return {
    id, platform, title, url, category: row.category, status: row.status,
    scope: syncPublicText(row.scope, 600), message: syncPublicText(row.message, 350),
    checkedAt: syncIso(row.checkedAt), lastSuccessAt: syncIso(row.lastSuccessAt),
    sourceUpdatedAt: syncIso(row.sourceUpdatedAt), count: syncCount(row.count), newCount: syncCount(row.newCount),
  };
}

function syncMonitorEntry(row, sourceById) {
  if (!plainObject(row)) return null;
  const id = syncId(row.id);
  const sourceId = syncId(row.sourceId);
  const source = sourceById.get(sourceId);
  const title = syncPublicText(row.title, 160);
  const sourceUrl = syncPublicUrl(row.sourceUrl);
  const observedOn = syncDay(row.observedOn);
  if (!id || !source || !title || !sourceUrl || !observedOn) return null;
  const image = typeof row.image === 'string' && syncMediaPath.test(row.image) ? row.image : syncPublicUrl(row.image);
  return {
    id, sourceId, platform: source.platform, category: source.category, title, sourceUrl, observedOn,
    summary: syncPublicText(row.summary, 500), analysis: syncPublicText(row.analysis, 800), advice: syncPublicText(row.advice, 800),
    image, imageAlt: image ? syncPublicText(row.imageAlt, 200) : '', metric: syncPublicText(row.metric, 220),
    tags: Array.isArray(row.tags) ? row.tags.slice(0, 10).map(tag => syncPublicText(tag, 60)).filter(Boolean) : [],
    publishedAt: syncIso(row.publishedAt), sourceUpdatedAt: syncIso(row.sourceUpdatedAt),
    firstSeenAt: syncIso(row.firstSeenAt), lastSeenAt: syncIso(row.lastSeenAt), isNew: row.isNew === true,
    rank: syncRank(row.rank), previousRank: syncRank(row.previousRank),
  };
}

function parsePublicMonitor(snapshot) {
  if (!plainObject(snapshot) || snapshot.version !== 1 ||
    !Array.isArray(snapshot.sources) || snapshot.sources.length > 64 ||
    !Array.isArray(snapshot.entries) || snapshot.entries.length > 256 ||
    (snapshot.history !== undefined && (!Array.isArray(snapshot.history) || snapshot.history.length > 256))) return null;
  const checkedAt = syncIso(snapshot.checkedAt);
  if (!checkedAt || Date.parse(checkedAt) > Date.now() + 10 * 60_000) return null;
  const sources = snapshot.sources.map(syncMonitorSource).filter(Boolean);
  const byId = new Map(sources.map(source => [source.id, source]));
  if (!sources.length || byId.size !== sources.length) return null;
  const entries = snapshot.entries.map(row => syncMonitorEntry(row, byId)).filter(Boolean);
  if (snapshot.entries.length && !entries.length) return null;
  const history = (snapshot.history ?? []).map(row => syncMonitorEntry(row, byId)).filter(Boolean);
  return { version: 1, checkedAt, sources, entries, history };
}

async function readSyncBody(request) {
  if (Number(request.headers.get('content-length')) > syncSnapshotLimit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let count = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      count += value.byteLength;
      if (count > syncSnapshotLimit) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

async function acceptDeskMonitor(request, env) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: '需要 JSON 请求。' }, 415);
  }
  let snapshot;
  try {
    const body = await readSyncBody(request);
    if (body === null) return json({ error: '监测快照过大。' }, 413);
    if (!(await verifyDeskMonitor(request, env, body))) return json({ error: '监测快照签名无效。' }, 403);
    snapshot = parsePublicMonitor(JSON.parse(body));
  } catch {
    return json({ error: '监测快照格式无效。' }, 400);
  }
  if (!snapshot) return json({ error: '监测快照格式无效。' }, 400);
  const [write, read] = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO research_monitor_sync (id, checked_at, payload) VALUES (1, ?, ?)
      ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at, payload = excluded.payload
      WHERE research_monitor_sync.checked_at < excluded.checked_at
      RETURNING checked_at AS checkedAt
    `).bind(snapshot.checkedAt, JSON.stringify(snapshot)),
    env.DB.prepare('SELECT checked_at AS checkedAt FROM research_monitor_sync WHERE id = 1'),
  ]);
  return json({ version: 1, checkedAt: read.results[0].checkedAt, applied: write.results.length === 1 });
}

async function verifyDeskMonitor(request, env, body) {
  const pem = String(env.DESK_MONITOR_PUBLIC_KEY ?? '');
  const signature = request.headers.get('X-Desk-Monitor-Signature') ?? '';
  if (!/^-----BEGIN PUBLIC KEY-----\s+[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----\s*$/.test(pem) ||
      !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
  try {
    const encodedKey = pem.replace(/-----[^-]+-----|\s/g, '');
    const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey('spki', bytes(encodedKey), 'Ed25519', false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, bytes(signature), new TextEncoder().encode(body));
  } catch {
    return false;
  }
}

async function readSyncedMonitor(env) {
  if (!env.DB) return null;
  try {
    const [result] = await env.DB.batch([env.DB.prepare('SELECT payload FROM research_monitor_sync WHERE id = 1')]);
    const payload = result.results[0]?.payload;
    return payload ? { ...JSON.parse(payload), mode: 'synced' } : null;
  } catch {
    return null;
  }
}

// The existing snapshot table keeps the game monitor at id 1 and income coverage at id 2.
async function incomeMonitorJson(env) {
  if (env.DB) {
    const [result] = await env.DB.batch([env.DB.prepare('SELECT payload FROM research_monitor_sync WHERE id = 2')]);
    if (result.results[0]?.payload) return result.results[0].payload;
  }
  return JSON.stringify({ version: 1, checkedAt: null, sources: [] });
}

function parseIncomeMonitor(value) {
  const checkedAt = syncIso(value?.checkedAt);
  if (!plainObject(value) || value.version !== 1 || !checkedAt ||
      Date.parse(checkedAt) > Date.now() + 10 * 60_000 || !Array.isArray(value.sources)) return null;
  const directory = JSON.parse(assets['/income-sources.json'].data).platforms;
  if (!value.sources.length || value.sources.length > directory.length) return null;
  const byId = new Map(directory.map(source => [source.id, source]));
  const seen = new Set();
  const sources = [];
  for (const source of value.sources) {
    const config = byId.get(source?.id);
    if (!config || seen.has(source.id) || !syncSourceStates.has(source.status) || !Array.isArray(source.evidence) ||
        source.evidence.length > 8 || (config.access === 'manual') !== (source.status === 'manual')) return null;
    const allowedHosts = new Set([config.url, config.evidenceUrl].filter(Boolean).map(url => new URL(url).hostname));
    const evidence = [];
    for (const item of source.evidence) {
      const url = syncPublicUrl(item?.url);
      const text = syncPublicText(item?.text, 260);
      if (!url || !text || !allowedHosts.has(new URL(url).hostname) || !['rules', 'pricing'].includes(item.type)) return null;
      evidence.push({ type: item.type, text, url });
    }
    const sourceCheckedAt = syncIso(source.checkedAt);
    const lastSuccessAt = syncIso(source.lastSuccessAt);
    const publishedAt = syncIso(source.publishedAt);
    const sourceUpdatedAt = syncIso(source.sourceUpdatedAt);
    if ([['checkedAt', sourceCheckedAt], ['lastSuccessAt', lastSuccessAt], ['publishedAt', publishedAt], ['sourceUpdatedAt', sourceUpdatedAt]]
      .some(([key, date]) => source[key] != null && !date)) return null;
    if ((source.status === 'manual' || source.status === 'error') && (lastSuccessAt || evidence.length)) return null;
    if ((source.status === 'ok' || source.status === 'stale') && (!lastSuccessAt || !evidence.length)) return null;
    if (lastSuccessAt && (!sourceCheckedAt || lastSuccessAt > sourceCheckedAt)) return null;
    seen.add(source.id);
    sources.push({ id: source.id, status: source.status, checkedAt: sourceCheckedAt, lastSuccessAt, publishedAt, sourceUpdatedAt,
      evidence, message: syncPublicText(source.message, 240) });
  }
  return { version: 1, checkedAt, sources };
}

async function acceptIncomeMonitor(request, env) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: '需要 JSON 请求。' }, 415);
  }
  let snapshot;
  try {
    const body = await readSyncBody(request);
    if (body === null) return json({ error: '监测快照过大。' }, 413);
    snapshot = parseIncomeMonitor(JSON.parse(body));
  } catch {
    return json({ error: '收入平台快照格式无效。' }, 400);
  }
  if (!snapshot) return json({ error: '收入平台快照格式无效。' }, 400);
  const payload = JSON.stringify(snapshot);
  const [write, read] = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO research_monitor_sync (id, checked_at, payload) VALUES (2, ?, ?)
      ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at, payload = excluded.payload
      WHERE research_monitor_sync.checked_at < excluded.checked_at
      RETURNING checked_at
    `).bind(snapshot.checkedAt, payload),
    env.DB.prepare('SELECT payload FROM research_monitor_sync WHERE id = 2'),
  ]);
  if (read.results[0]?.payload !== payload) return json({ error: '已有更新或不同的收入平台快照。' }, 409);
  return json({ version: 1, checkedAt: snapshot.checkedAt, applied: write.results.length === 1 });
}

async function handleDeskSync(request, env) {
  const path = new URL(request.url).pathname;
  if (!['/api/sync/export', '/api/sync/monitor', '/api/sync/income-monitor'].includes(path)) return null;
  if (!(await authorizedSync(request, env))) return json({ error: '需要有效的同步授权。' }, 403);
  const method = path === '/api/sync/export' ? 'GET' : 'POST';
  if (request.method !== method) return new Response(null, { status: 405, headers: { allow: method, 'cache-control': 'no-store' } });
  try {
    if (method === 'GET') return json(await exportForDesk(env));
    if (path === '/api/sync/income-monitor') return await acceptIncomeMonitor(request, env);
    return await acceptDeskMonitor(request, env);
  } catch {
    return json({ error: '同步服务暂不可用。' }, 503);
  }
}
