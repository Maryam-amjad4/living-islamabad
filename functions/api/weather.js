// One fixed public forecast per edge cache. No user coordinates or credentials.
const url = 'https://api.open-meteo.com/v1/forecast?latitude=33.704&longitude=73.047&current=temperature_2m,cloud_cover,precipitation,snowfall,wind_speed_10m,wind_direction_10m,weather_code&wind_speed_unit=ms&timeformat=unixtime';
export async function onRequestGet({request,waitUntil}) {
  const key=new Request(new URL('/api/weather',request.url));
  const cache=caches.default;
  const hit=await cache.match(key);
  if(hit) return hit;
  let response;
  try {
    const r=await fetch(url,{signal:AbortSignal.timeout(8500),redirect:'error'});
    if(!r.ok) throw Error();
    const {current:c}=await r.json();
    const {time,interval,temperature_2m:tempC,cloud_cover:cover,precipitation:p,snowfall:s,
      wind_speed_10m:windMps,wind_direction_10m:windDir,weather_code:code}=c;
    if(![time,interval,tempC,cover,p,s,windMps,windDir,code].every(Number.isFinite)
      || interval<=0 || interval>3600 || tempC < -60 || tempC>65 || cover<0 || cover>100 ||
      p<0 || s<0 || windMps<0 || windMps>120 || windDir<0 || windDir>360 ||
      time*1000<Date.now()-5400000 || time*1000>Date.now()+900000) throw Error();
    const wx=code>=95?'thunder':s>0?'snow':p>0?'rain':code===45||code===48?'fog':cover>75?'overcast':cover>25?'partly cloudy':'clear';
    response=Response.json({t:time*1000,tempC,cloud:cover/100,windMps,windDir,wx,
      precipMmH:p*3600/interval,snowMmH:s*10*3600/interval},
      {headers:{'Cache-Control':'public, max-age=900'}});
  } catch {
    response=Response.json({unavailable:true},{headers:{'Cache-Control':'public, max-age=300'}});
  }
  waitUntil(cache.put(key,response.clone()));
  return response;
}
