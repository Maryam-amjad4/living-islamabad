import {normalize,provider} from '../../shared/isb-weather.js';
export async function onRequestGet({request,waitUntil}) {
  const key=new Request(new URL('/api/weather',request.url));
  const cache=caches.default;
  const hit=await cache.match(key);
  if(hit) return hit;
  let response;
  try {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8500);
    const r=await fetch(provider,{signal:controller.signal,redirect:'error',headers:{'Accept':'application/json','User-Agent':'LivingIslamabad/1.0 (https://living-islamabad.pages.dev/)'}}).finally(()=>clearTimeout(timer));
    if(!r.ok) throw Error();
    response=Response.json(normalize(await r.json()),
      {headers:{'Cache-Control':'public, max-age=900'}});
  } catch {
    response=Response.json({unavailable:true},{headers:{'Cache-Control':'public, max-age=300'}});
  }
  waitUntil(cache.put(key,response.clone()));
  return response;
}
