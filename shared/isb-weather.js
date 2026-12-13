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
