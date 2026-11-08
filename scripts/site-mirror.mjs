import { randomUUID } from 'node:crypto';
import { lstat, open, readFile, rename, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

export const SITE_MIRROR_LIMIT = 8 * 1024 * 1024;
const maxAssets = 250;
const maxEntries = 500;
const mime = new Map([
  ['html', 'text/html; charset=utf-8'], ['css', 'text/css; charset=utf-8'],
  ['js', 'text/javascript; charset=utf-8'], ['json', 'application/json; charset=utf-8'],
  ['svg', 'image/svg+xml'], ['png', 'image/png'],
]);
const pageAsset = /^\/[a-z0-9][a-z0-9_-]*\.(html|css|js|json|svg)$/;
const imageAsset = /^\/(?:visuals|creator-media)\/(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(png|svg)$/;
const pngMagic = Buffer.from('89504e470d0a1a0a', 'hex');
const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');
const categories = new Set(['game', 'social', 'creator', 'income']);
const utf8 = new TextDecoder('utf-8', { fatal: true });

function invalid(reason) {
  throw new Error('Invalid site mirror: ' + reason);
}

function keysAre(value, required, optional = []) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}

function validText(value, max, { allowEmpty = false, multiline = false } = {}) {
  return typeof value === 'string' && value.isWellFormed() && value.length <= max &&
    (allowEmpty || value.trim().length > 0) &&
    !(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value);
}

function sourceUrl(value) {
  if (!validText(value, 1800) || !/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && Boolean(url.hostname);
  } catch { return false; }
}

function dateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString() === (value.length === 20 ? value.replace('Z', '.000Z') : value);
}

function validateResearch(research) {
  if (!keysAre(research, ['entries', 'lastRun']) || research.lastRun !== null ||
      !Array.isArray(research.entries) || research.entries.length > maxEntries) invalid('public research shape');

  const unique = new Set();
  for (const entry of research.entries) {
    if (!keysAre(entry, ['id', 'category', 'platform', 'title', 'summary', 'sourceUrl', 'observedOn', 'updatedAt'], ['detail']) ||
        !Number.isSafeInteger(entry.id) || entry.id <= 0 || !categories.has(entry.category) ||
        !validText(entry.platform, 60) || !validText(entry.title, 120) || !validText(entry.summary, 500, {multiline:true}) ||
        !sourceUrl(entry.sourceUrl) || !dateOnly(entry.observedOn) || !timestamp(entry.updatedAt) ||
        (Object.hasOwn(entry, 'detail') && !validText(entry.detail, 1600, {allowEmpty:true, multiline:true}))) invalid('public research entry');
    const key = new URL(entry.sourceUrl).href + '\n' + entry.observedOn;
    if (unique.has(key)) invalid('duplicate public research entry');
    unique.add(key);
  }
}

function validateAsset(path, asset) {
  const extension = (path.match(pageAsset) ?? path.match(imageAsset))?.[1];
  if (!extension || path.length > 180 || path === '/monitor-snapshot.json' ||
      (extension === 'html' && path !== '/index.html') ||
      !keysAre(asset, ['type', 'binary', 'data']) || asset.type !== mime.get(extension) ||
      asset.binary !== (extension === 'png') || typeof asset.data !== 'string' || !asset.data.length) invalid('static asset path, MIME, or encoding');

  if (asset.binary) {
    const image = Buffer.from(asset.data, 'base64');
    if (image.toString('base64') !== asset.data || image.length < 45 ||
        !image.subarray(0, 8).equals(pngMagic) || !image.subarray(-12).equals(pngEnd) ||
        image.readUInt32BE(8) !== 13 || image.toString('ascii', 12, 16) !== 'IHDR' ||
        ![image.readUInt32BE(16), image.readUInt32BE(20)].every(size => size >= 1 && size <= 8192)) invalid('PNG asset');
    return;
  }

  if (!asset.data.isWellFormed() || /\u0000/.test(asset.data)) invalid('static text asset');
  if (extension === 'json') {
    try { JSON.parse(asset.data); } catch { invalid('JSON asset'); }
  }
  if (extension === 'html' && !/^\s*<!doctype html\s*>[\s\S]*<\/html\s*>\s*$/i.test(asset.data)) invalid('HTML index');
  if (extension === 'svg' && (!/^\s*(?:<\?xml[^>]*\?>\s*)?<svg[\s>][\s\S]*<\/svg\s*>\s*$/i.test(asset.data) ||
      /<!DOCTYPE|<!ENTITY|<\s*(?:script|foreignObject)\b|\son[a-z][\w:-]*\s*=/i.test(asset.data) ||
      /\bhref\s*=\s*["'](?!#)/i.test(asset.data))) invalid('SVG asset');
}

export function parseSiteMirror(raw) {
  if (!(typeof raw === 'string' || Buffer.isBuffer(raw)) || Buffer.byteLength(raw) > SITE_MIRROR_LIMIT) invalid('size or encoding');
  let snapshot;
  try { snapshot = JSON.parse(typeof raw === 'string' ? raw : utf8.decode(raw)); } catch { invalid('JSON or UTF-8'); }
  if (!keysAre(snapshot, ['version', 'revision', 'research', 'assets']) || snapshot.version !== 1 ||
      typeof snapshot.revision !== 'string' || !/^[a-f0-9]{12}$/.test(snapshot.revision)) invalid('version or revision');

  validateResearch(snapshot.research);
  if (!snapshot.assets || typeof snapshot.assets !== 'object' || Array.isArray(snapshot.assets) ||
      Object.keys(snapshot.assets).length > maxAssets) invalid('static assets shape');
  for (const [path, asset] of Object.entries(snapshot.assets)) validateAsset(path, asset);

  for (const path of ['/index.html', '/desk.css', '/desk.js']) {
    if (!Object.hasOwn(snapshot.assets, path)) invalid('missing application asset');
  }
  const index = snapshot.assets['/index.html'].data;
  if (!index.includes(`href="/desk.css?v=${snapshot.revision}"`) ||
      !index.includes(`src="/desk.js?v=${snapshot.revision}"`)) invalid('HTML asset revision');
  return snapshot;
}

export async function replaceSiteMirror(cache, raw) {
  const snapshot = parseSiteMirror(raw);
  const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  try {
    const info = await lstat(cache);
    if (!info.isFile()) throw new Error('Site mirror cache must be a regular file');
    if (info.size === data.length && (await readFile(cache)).equals(data)) {
      return { revision: snapshot.revision, updated: false, entries: snapshot.research.entries.length };
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }

  const directory = dirname(cache);
  const temporary = join(directory, `.${basename(cache)}.${randomUUID()}.tmp`);
  const handle = await open(temporary, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(data);
      await handle.chmod(0o640);
      await handle.sync();
    } finally { await handle.close(); }
    await rename(temporary, cache);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  return { revision: snapshot.revision, updated: true, entries: snapshot.research.entries.length };
}
