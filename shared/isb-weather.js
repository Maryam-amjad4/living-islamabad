export const provider="https://api.open-meteo.com/v1/forecast?latitude=33.704&longitude=73.047&current=temperature_2m,cloud_cover,precipitation,snowfall,wind_speed_10m,wind_direction_10m,weather_code&wind_speed_unit=ms&timeformat=unixtime";
export function normalize(data){
  const {current:c}=data;
  const {time,interval,temperature_2m:tempC,cloud_cover:cover,precipitation:p,snowfall:s,
    wind_speed_10m:windMps,wind_direction_10m:windDir,weather_code:code}=c;
  if(![time,interval,tempC,cover,p,s,windMps,windDir,code].every(Number.isFinite)
    || interval<=0 || interval>3600 || tempC < -60 || tempC>65 || cover<0 || cover>100 ||
    p<0 || s<0 || windMps<0 || windMps>120 || windDir<0 || windDir>360 ||
    time*1000<Date.now()-5400000 || time*1000>Date.now()+900000) throw Error();
  const wx=code>=95?'thunder':s>0?'snow':p>0?'rain':code===45||code===48?'fog':cover>75?'overcast':cover>25?'partly cloudy':'clear';
  return {t:time*1000,tempC,cloud:cover/100,windMps,windDir,wx,precipMmH:p*3600/interval,snowMmH:s*10*3600/interval};
}

// Second source, used by the edge function only: its terms ask for an identified, caching client.
export const fallbackProvider="https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=33.704&lon=73.047&altitude=540";
/** The next hours of a MET Norway forecast. Each hour keeps its own valid time, so a cached forecast never looks newer than it is. */
export function forecastHours(data,now=Date.now()){
  const {meta,timeseries}=data.properties,issued=Date.parse(meta.updated_at);
  if(meta.units.air_temperature!=='celsius'||meta.units.wind_speed!=='m/s'||meta.units.precipitation_amount!=='mm'
    ||!(issued<=now+900000&&issued>now-86400000)) throw Error();
  const hours=[];
  for(const row of timeseries.slice(0,24)){
    const t=Date.parse(row.time),d=row.data.instant.details,next=row.data.next_1_hours;
    if(!next||t<now-3600000||t>now+21600000) continue;
    const {air_temperature:tempC,cloud_area_fraction:cover,wind_speed:windMps,wind_from_direction:windDir}=d;
    const p=next.details.precipitation_amount,symbol=String(next.summary.symbol_code);
    if(![t,tempC,cover,windMps,windDir,p].every(Number.isFinite)||tempC < -60||tempC>65||cover<0||cover>100||
      windMps<0||windMps>120||windDir<0||windDir>360||p<0) continue;
    const snow=/snow|sleet/.test(symbol)&&p>0;
    const wx=/thunder/.test(symbol)?'thunder':snow?'snow':p>0?'rain':/fog/.test(symbol)?'fog':cover>75?'overcast':cover>25?'partly cloudy':'clear';
    // About 7 mm of snow lies for each mm of water, the ratio Open-Meteo uses.
    hours.push({t,issued,tempC,cloud:cover/100,windMps,windDir,wx,precipMmH:p,snowMmH:snow?p*7:0});
  }
  if(!hours.length) throw Error();
  return hours;
}
/** The forecast hour in progress, or undefined when the cached forecast has run out. */
export function hourAt(hours,now=Date.now()){
  return hours.filter(h=>h.t<=now&&now-h.t<3600000).pop();
}
