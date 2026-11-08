import { readFile, stat } from 'node:fs/promises';
import { parseSiteMirror } from '../scripts/site-mirror.mjs';

export function createSiteMirror(path) {
  let current = null;
  let previous = null;
  let observed = '';
  let reading = null;

  async function refresh() {
    try {
      const file = await stat(path);
      const fingerprint = `${file.ino}:${file.size}:${file.mtimeMs}`;
      if (fingerprint === observed) return;
      observed = fingerprint;
      const next = parseSiteMirror(await readFile(path));
      if (current && current.revision !== next.revision) previous = current;
      current = next;
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not load synchronized Site snapshot:', error.message);
    }
  }

  return async function readSiteMirror(revision) {
    if (!path) return null;
    if (!reading) reading = refresh().finally(() => { reading = null; });
    await reading;
    return revision && previous?.revision === revision ? previous : current;
  };
}

export function serveSiteMirror(req, res, url, mirror) {
  if (!mirror || !['GET', 'HEAD'].includes(req.method)) return false;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (path === '/api/research' && req.method === 'GET') {
    const entries = mirror.research.entries;
    const body = { entries: entries.slice(0, 50), lastRun: null, mode: 'site-sync' };
    if (url.searchParams.get('include') === 'income') body.incomeEntries = entries.filter(row => row.category === 'income').slice(0, 50);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
    return true;
  }
  if (!Object.hasOwn(mirror.assets, path)) {
    if (path.startsWith('/api/') || path === '/mcp') return false;
    res.writeHead(404, { 'cache-control': 'no-store' }).end();
    return true;
  }
  const asset = mirror.assets[path];
  const body = Buffer.from(asset.data, asset.binary ? 'base64' : 'utf8');
  res.writeHead(200, { 'content-type': asset.type, 'x-content-type-options': 'nosniff',
    'cache-control': /\.(html|js|css|json)$/.test(path) ? 'no-cache' : 'private, max-age=300',
    'content-length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
