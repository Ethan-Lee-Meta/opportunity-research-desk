import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import worker from '../dist/server/index.js';
import { openResearchDatabase, workerDatabase } from './storage.mjs';

const host = process.env.DESK_HOST || '127.0.0.1';
const port = Number(process.env.DESK_PORT || 8484);
const password = process.env.DESK_PASSWORD;
const user = process.env.DESK_USER || 'desk';
const cert = process.env.DESK_TLS_CERT;
const key = process.env.DESK_TLS_KEY;
const publicRead = process.env.DESK_PUBLIC_READ === '1';
const monitorCache = process.env.DESK_MONITOR_CACHE ?? 'data/monitor.json';
if (!password || password.length < 16 || user.includes(':')) {
  throw new Error('Set DESK_PASSWORD to a unique password of at least 16 characters.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DESK_PORT.');
if (Boolean(cert) !== Boolean(key)) throw new Error('Configure both DESK_TLS_CERT and DESK_TLS_KEY.');
if (!cert && !['127.0.0.1', '::1'].includes(host)) throw new Error('A network listener requires TLS. Use loopback for an SSH tunnel or local HTTPS reverse proxy.');

const digest = value => createHash('sha256').update(value).digest();
const basic = digest('Basic ' + Buffer.from(user + ':' + password).toString('base64'));
const db = openResearchDatabase();
const identity = 'self-host-owner';
const env = { DB: workerDatabase(db), RESEARCH_OWNER_USER_ID: identity };

async function serveMonitor(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { allow: 'GET, HEAD' }).end();
    return;
  }

  let status = 200;
  let body;
  try {
    body = await readFile(monitorCache, 'utf8');
    const snapshot = JSON.parse(body);
    if (snapshot?.version !== 1 || typeof snapshot.checkedAt !== 'string' ||
        !Number.isFinite(Date.parse(snapshot.checkedAt)) || !Array.isArray(snapshot.sources) ||
        !Array.isArray(snapshot.entries)) {
      throw new Error('Invalid monitoring snapshot');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Could not read monitoring snapshot:', error.message);
      status = 503;
    }
    body = JSON.stringify({ version: 1, checkedAt: null, sources: [], entries: [] });
  }

  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  }).end(req.method === 'HEAD' ? undefined : body);
}

async function handle(req, res) {
  if (!req.url?.startsWith('/') || req.url.startsWith('//')) {
    res.writeHead(400).end();
    return;
  }
  const url = new URL('http://localhost' + req.url);
  const authorized = timingSafeEqual(digest(req.headers.authorization ?? ''), basic);
  const anonymousRead = publicRead && ['GET', 'HEAD'].includes(req.method) && url.pathname !== '/mcp';
  if (!authorized && !anonymousRead) {
    res.writeHead(401, {
      'www-authenticate': 'Basic realm="Opportunity Desk", charset="UTF-8"',
      'cache-control': 'no-store',
    }).end();
    return;
  }
  if (url.pathname === '/api/monitor') {
    await serveMonitor(req, res);
    return;
  }
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
    res.writeHead(405, { allow: 'GET, HEAD, POST' }).end();
    return;
  }
  try {
    const headers = new Headers();
    for (const name of ['accept', 'content-type']) {
      if (typeof req.headers[name] === 'string') headers.set(name, req.headers[name]);
    }
    if (authorized) headers.set('oai-authenticated-user-id', identity);
    const options = { method: req.method, headers };
    if (req.method === 'POST') {
      // Machine clients write via JSON RPC. A browser cannot submit cross-site writes.
      if (url.pathname !== '/mcp' || !headers.get('content-type')?.startsWith('application/json') || req.headers.origin) {
        res.writeHead(415).end();
        return;
      }
      const chunks = [];
      let length = 0;
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        length += chunk.length;
        if (length > 65536) {
          res.writeHead(413, { connection: 'close' }).end();
          return;
        }
        chunks.push(chunk);
      }
      options.body = Buffer.concat(chunks);
    }
    const result = await worker.fetch(new Request(url, options), env);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { 'cache-control': 'no-store' });
    res.end('Internal server error');
  }
}

const server = cert
  ? createHttpsServer({ cert: readFileSync(cert), key: readFileSync(key) }, handle)
  : createHttpServer(handle);
server.requestTimeout = 30000;
server.listen(port, host, () => console.log('Opportunity Desk listening on', host, port));
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => db.close()));
}
