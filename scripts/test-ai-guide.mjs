import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSiteMirror } from './site-mirror.mjs';

const workerPath = resolve(process.argv[2] ?? 'dist/server/index.js');
const { default: worker } = await import(pathToFileURL(workerPath));
const origin = 'https://desk.example';
const key = 'local-guide-test-key-no-production-credential';
const env = {
  DESK_SYNC_TOKEN_SHA256: createHash('sha256').update(key).digest('hex'),
  DB: { prepare: statement => statement, batch: async statements => statements.map(() => ({ results: [] })) },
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
assert.deepEqual(catalog.tracks.map(track => track.id), ['income','games','creator','resources']);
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
console.log(`PASS: ${ids.size} compact guide items; mirror ${revision}; every browser module mirrored.`);
