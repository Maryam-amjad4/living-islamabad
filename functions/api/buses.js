// The weekly timetable, built and checked by .github/workflows/islamabad-timetable.yml. One fixed address, no parameters.
const SOURCE='https://github.com/Maryam-amjad4/living-islamabad/releases/download/islamabad-timetable/islamabad-buses.json';
const LIMIT=5000000;
export async function onRequestGet({request,waitUntil}) {
  const cache=caches.default,key=new Request(new URL('/api/buses',request.url));
  const hit=await cache.match(key);
  if(hit) return hit;
  let response;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8500);
  try {
    const r=await fetch(SOURCE,{signal:controller.signal,headers:{'User-Agent':'LivingIslamabad/1.0 (https://living-islamabad.pages.dev/)'}});
    if(!r.ok||Number(r.headers.get('content-length'))>LIMIT) throw Error();
    const body=await r.arrayBuffer();
    if(body.byteLength>LIMIT||new Uint8Array(body)[0]!==123) throw Error();
    response=new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=21600'}});
  } catch {
    // The page keeps the timetable it was built with.
    response=Response.json({unavailable:true},{headers:{'Cache-Control':'public, max-age=1800'}});
  } finally {clearTimeout(timer);}
  waitUntil(cache.put(key,response.clone()));
  return response;
}
