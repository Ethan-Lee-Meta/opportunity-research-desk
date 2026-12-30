function monitorSnapshot() {
  const mode = 'release-snapshot';
  const asset = assets['/monitor-snapshot.json'];
  if (asset) {
    try {
      const snapshot = JSON.parse(asset.data);
      if (snapshot?.version === 1 && typeof snapshot.checkedAt === 'string' &&
        Number.isFinite(Date.parse(snapshot.checkedAt)) && Array.isArray(snapshot.sources) &&
        Array.isArray(snapshot.entries) && (snapshot.history === undefined || Array.isArray(snapshot.history))) {
        return { ...snapshot, mode };
      }
    } catch {
      // An invalid release asset is not a valid monitoring result.
    }
  }
  return { version: 1, mode, checkedAt: null, sources: [], entries: [], history: [] };
}

export default {
  async fetch(request, env) {
    const sync = await handleDeskSync(request, env);
    if (sync) return sync;
    const research = await handleResearch(request, env);
    if (research) return research;
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
    const pathname = new URL(request.url).pathname;
    if (pathname === '/income-monitor.json') {
      const body = request.method === 'HEAD' ? null : await incomeMonitorJson(env);
      return new Response(body, {headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff'}});
    }
    if (pathname === '/api/monitor') {
      const body = request.method === 'HEAD' ? null : JSON.stringify(await readSyncedMonitor(env) ?? monitorSnapshot());
      return new Response(body,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
    }
    const name = pathname === '/' ? '/index.html'
      : pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const versioned = /^\/desk\.(css|js)$/.test(name) && new URL(request.url).searchParams.has('v');
    const asset = Object.hasOwn(assets,name) ? assets[name] : null;
    if (!asset) return new Response('未找到页面',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
    const body = request.method === 'HEAD' ? null : asset.binary ? Uint8Array.from(atob(asset.data), char=>char.charCodeAt(0)) : asset.data;
    // 2026-12-19 perf fix: ?v=revision assets are immutable; JSON data
    // gets a short cache; HTML and unversioned JS/CSS stay no-cache.
    const cache = versioned ? 'public, max-age=31536000, immutable'
      : name.endsWith('.json') ? 'public, max-age=300, must-revalidate'
      : /\.(html|js|css)$/.test(name) ? 'no-cache' : 'private, max-age=300';
    return new Response(body,{headers:{'content-type':asset.type,'x-content-type-options':'nosniff','cache-control':cache}});
  },
};
