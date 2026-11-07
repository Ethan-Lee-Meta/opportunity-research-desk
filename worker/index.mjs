export default {
  async fetch(request, env) {
    const research = await handleResearch(request, env);
    if (research) return research;
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
    const pathname = new URL(request.url).pathname;
    const name = pathname === '/' ? '/index.html' : pathname;
    const asset = Object.hasOwn(assets,name) ? assets[name] : null;
    if (!asset) return new Response('未找到页面',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
    const body = request.method === 'HEAD' ? null : asset.binary ? Uint8Array.from(atob(asset.data), char=>char.charCodeAt(0)) : asset.data;
    const cache = /\.(html|js|css|json)$/.test(name) ? 'no-cache' : 'private, max-age=300';
    return new Response(body,{headers:{'content-type':asset.type,'x-content-type-options':'nosniff','cache-control':cache}});
  },
};
