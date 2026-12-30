import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { incomeCaseAssets } from './income-case-assets.mjs';

const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml', '.xml':'application/xml; charset=utf-8', '.png':'image/png', '.txt':'text/plain; charset=utf-8',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.mp4':'video/mp4', '.glb':'model/gltf-binary',
  '.zip':'application/zip', '.opml':'text/x-opml; charset=utf-8', '.md':'text/markdown; charset=utf-8',
};
const binaryExt = new Set(['.png', '.jpg', '.jpeg', '.mp4', '.glb', '.zip']);

function assetsFrom(directory, prefix = '') {
  return readdirSync(directory, {withFileTypes:true}).flatMap(entry => {
    const pathname = prefix + '/' + entry.name;
    const localPath = join(directory, entry.name);
    if (entry.isDirectory()) return assetsFrom(localPath, pathname);
    const extension = extname(entry.name);
    if (!mime[extension]) throw new Error('Unsupported Site asset: ' + localPath);
    const binary = binaryExt.has(extension);
    return [[pathname, {type:mime[extension], binary, data:readFileSync(localPath, binary?'base64':'utf8')}]];
  });
}

const assets = Object.fromEntries([...assetsFrom('public'), ...incomeCaseAssets()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
const fingerprint = createHash('sha256');
for (const [path, asset] of Object.entries(assets)) fingerprint.update(path + '\0').update(asset.data);
const revision = fingerprint.digest('hex').slice(0,12);
assets['/index.html'].data = assets['/index.html'].data.replace(/\/(desk\.css|desk\.js)(?=")/g, `/$1?v=${revision}`);
const research = readFileSync('worker/research.mjs','utf8');
const sync = readFileSync('worker/sync.mjs','utf8');
const router = readFileSync('worker/index.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js', `${research}\n${sync}\nconst assetRevision = ${JSON.stringify(revision)};\nconst assets = ${JSON.stringify(assets)};\n${router}`);
