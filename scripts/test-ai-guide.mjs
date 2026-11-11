import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { parseSiteMirror } from './site-mirror.mjs';
import { workerDatabase } from '../server/storage.mjs';

const workerPath = resolve(process.argv[2] ?? 'dist/server/index.js');
const { default: worker } = await import(pathToFileURL(workerPath));
const origin = 'https://desk.example';
const key = 'local-guide-test-key-no-production-credential';
const database = new DatabaseSync(':memory:');
const migrations = new URL('../drizzle/', import.meta.url);
for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
  database.exec(readFileSync(new URL(file, migrations), 'utf8'));
}
const env = {
  DESK_SYNC_TOKEN_SHA256: createHash('sha256').update(key).digest('hex'),
  DB: workerDatabase(database),
};
const fetchPath = (path, init) => worker.fetch(new Request(origin + path, init), env);
const denied = await fetchPath('/api/sync/export');
assert.equal(denied.status, 403);
const response = await fetchPath('/api/sync/export', { headers: { 'X-Desk-Sync-Key': key } });
assert.equal(response.status, 200);
const { assets, revision } = parseSiteMirror(await response.text());
assert(assets['/index.html'].data.includes(`/desk.js?v=${revision}`));
assert.match(assets['/index.html'].data, /<h1[^>]*>从案例找到赚钱方案<\/h1>/);
assert.match(assets['/index.html'].data, /rel="alternate" type="application\/json" href="\/ai-catalog\.json"/);
for (const [, dependency] of assets['/desk.js'].data.matchAll(/^import.*?['"](\/[^'"]+)['"]/gm)) {
  assert(assets[dependency], `The mirror is missing a browser module: ${dependency}`);
}
for (const privateAsset of ['/llms.txt', '/asset-index.json', '/codex/workbench.json', '/codex/skill/SKILL.md']) {
  assert.equal(assets[privateAsset], undefined, `Unexpected mirror asset: ${privateAsset}`);
}
assert.equal((await fetchPath('/llms.txt')).status, 200);
const catalog = JSON.parse(assets['/ai-catalog.json'].data);
assert.deepEqual(catalog.tracks.map(track => track.id), ['income','platforms','creator','resources','games']);
const ids = new Set();
for (const track of catalog.tracks) {
  const itemResponse = await fetchPath(track.path);
  assert.match(itemResponse.headers.get('content-type') ?? '', /^application\/json/);
  const bytes = await itemResponse.text();
  assert.equal(bytes, assets[track.path].data);
  assert(Buffer.byteLength(bytes) + Buffer.byteLength(assets['/ai-catalog.json'].data) < 8 * 1024,
    `Catalog + one topic exceeds 8 KiB: ${track.id}`);
  const pack = JSON.parse(bytes);
  assert(pack.items.length >= 3);
  for (const item of pack.items) {
    assert.match(item.id, /^[a-z0-9-]+$/);
    assert(!ids.has(item.id), `Duplicate item ID: ${item.id}`);
    ids.add(item.id);
    assert(Object.hasOwn(catalog.statuses, item.status));
    assert(item.useWhen && item.next && item.check && item.sources.length);
    for (const source of item.sources) {
      if (source.url.startsWith('/')) {
        const path = new URL(source.url, origin).pathname;
        assert(assets[path === '/' ? '/index.html' : path], `Missing local source: ${source.url}`);
      } else {
        const url = new URL(source.url);
        assert(url.protocol === 'https:' && !url.username && !url.password);
      }
    }
  }
}

const directory = JSON.parse(assets['/income-sources.json'].data);
const documented = JSON.parse(assets['/income-evidence.json'].data);
const cases = JSON.parse(assets['/income-case-index.json'].data);
const platformIds = new Set(directory.platforms.map(platform => platform.id));
assert.equal(platformIds.size, directory.platforms.length);
assert(platformIds.size >= 25);
assert(new Set(directory.platforms.flatMap(platform => platform.modes)).size >= 7);
assert.equal(cases.cases.length, directory.platforms.length);
assert.deepEqual(new Set(cases.cases.map(item => item.platformId)), platformIds);
for (const item of cases.cases) {
  assert.equal(item.path, `/income-case-${item.platformId}.json`);
  const text = await (await fetchPath(item.path)).text();
  assert.equal(text, assets[item.path].data);
  assert(Buffer.byteLength(text) <= 4096, `Case exceeds 4 KiB: ${item.platformId}`);
  const record = JSON.parse(text);
  assert.equal(record.level, item.level);
  assert(record.acquisition && record.charging && record.transaction && record.costs && record.firstStep);
}
for (const record of documented.records) {
  assert(platformIds.has(record.platformId), `Unknown platform: ${record.platformId}`);
  assert.match(record.observedOn, /^\d{4}-\d\d-\d\d$/);
  assert.equal(new URL(record.url).protocol, 'https:');
}

const automatic = directory.platforms.find(platform => platform.access === 'automatic');
const checkedAt = new Date().toISOString();
const snapshot = { version: 1, checkedAt, sources: [{ id: automatic.id, status: 'ok', checkedAt,
  lastSuccessAt: checkedAt, publishedAt: null, evidence: [{ type: 'rules', text: 'Official source test.', url: automatic.evidenceUrl }], message: '' }] };
const submit = (body, authorized = true) => fetchPath('/api/sync/income-monitor', {
  method: 'POST', headers: { 'content-type': 'application/json', ...(authorized ? { 'X-Desk-Sync-Key': key } : {}) },
  body: JSON.stringify(body),
});
assert.equal((await submit(snapshot, false)).status, 403);
const invalid = structuredClone(snapshot);
invalid.sources[0].evidence[0].type = 'transaction';
assert.equal((await submit(invalid)).status, 400);
invalid.sources[0].evidence[0] = { type: 'rules', text: 'Unrelated source', url: 'https://example.org/' };
assert.equal((await submit(invalid)).status, 400);
const accepted = await submit(snapshot);
assert.equal(accepted.status, 200);
assert.deepEqual(await accepted.json(), { version: 1, checkedAt, applied: true });
assert.deepEqual(await (await submit(snapshot)).json(), { version: 1, checkedAt, applied: false });
assert.equal((await submit({ ...snapshot, checkedAt: new Date(Date.now() - 60_000).toISOString() })).status, 409);
assert.equal((await submit({ ...snapshot, sources: [{ ...snapshot.sources[0], message: 'Different same-time snapshot' }] })).status, 409);
const latest = await (await fetchPath('/income-monitor.json')).json();
assert.equal(latest.checkedAt, checkedAt);
const withIncome = parseSiteMirror(await (await fetchPath('/api/sync/export', { headers: { 'X-Desk-Sync-Key': key } })).text());
assert.deepEqual(JSON.parse(withIncome.assets['/income-monitor.json'].data), latest);
assert.equal(database.prepare('SELECT count(*) AS count FROM research_monitor_sync WHERE id = 1').get().count, 0);
if (process.argv[3]) {
  const sample = JSON.parse(readFileSync(resolve(process.argv[3]), 'utf8'));
  database.exec('DELETE FROM research_monitor_sync WHERE id = 2');
  const loaded = await submit(sample);
  assert.equal(loaded.status, 200, `Collected income snapshot rejected: ${await loaded.text()}`);
  const fetched = await (await fetchPath('/income-monitor.json')).json();
  assert.equal(fetched.checkedAt, sample.checkedAt);
  assert.equal(fetched.sources.length, directory.platforms.length);
  assert(fetched.sources.some(source => source.status === 'ok'));
}
database.close();
console.log(`PASS: ${ids.size} compact guide items, ${platformIds.size} platform IDs, authorized monitor, mirror ${revision}.`);
