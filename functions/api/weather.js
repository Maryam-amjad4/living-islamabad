import {fallbackProvider,forecastHours,hourAt,normalize,provider} from '../../shared/isb-weather.js';
const agent='LivingIslamabad/1.0 (https://living-islamabad.pages.dev/)';
const LIMIT=1000000;
async function read(url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6000);
  try {
    // Cloudflare throws on redirect:'error'. With 'manual' a redirect comes back as a 3xx, which is refused below.
    const r=await fetch(url,{signal:controller.signal,redirect:'manual',headers:{'Accept':'application/json','User-Agent':agent}});
    if(!r.ok) throw Object.assign(Error('Status '+r.status),{status:r.status});
    if(Number(r.headers.get('content-length'))>LIMIT) throw Error('Too large');
    const text=await r.text();
    if(text.length>LIMIT) throw Error('Too large');
    return JSON.parse(text);
  } finally {clearTimeout(timer);}
}
export async function onRequestGet({request,waitUntil}) {
  const at=path=>new Request(new URL(path,request.url));
  const cache=caches.default,key=at('/api/weather');
  const hit=await cache.match(key);
  if(hit) return hit;
  const keep=(k,data,seconds)=>{
    const response=Response.json(data,{headers:{'Cache-Control':'public, max-age='+seconds}});
    waitUntil(cache.put(k,response.clone()));
    return response;
  };
  // Open-Meteo counts requests by address, and Cloudflare's addresses are shared. Once refused, leave it alone for an hour.
  const pause=at('/api/weather/open-meteo-pause');
  if(!await cache.match(pause)) {
    try { return keep(key,{...normalize(await read(provider)),source:'Open-Meteo'},900); }
    catch(e) { keep(pause,{},e.status===429?3600:900); }
  }
  // MET Norway asks callers outside the Nordic region to keep a forecast for at least three hours.
  const stored=at('/api/weather/met-hours');
  try {
    const cached=await cache.match(stored);
    let hours;
    if(cached) hours=await cached.json();
    else {
      hours=await read(fallbackProvider).then(forecastHours).catch(()=>[]);
      keep(stored,hours,hours.length?10800:1800);
    }
    const w=hourAt(hours);
    if(w) return keep(key,{...w,source:'MET Norway'},900);
  } catch {}
  return keep(key,{unavailable:true},300);
}
