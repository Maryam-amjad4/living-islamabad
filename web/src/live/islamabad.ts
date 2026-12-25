import {normalize,provider} from '../../../shared/isb-weather.js';
import type { Live } from './store.ts';
import type { Fleet } from './fleet.ts';
import type { Clock } from '../ui/clock.ts';
import type { Entity } from '../../../shared/model.ts';
import { sunMoon } from '../engine/sky.ts';
import { validBook, daysLeft, expiry, type Book, type Path } from './timetable.ts';

const local=(t:number)=>new Date(t+18000000).toISOString();
const time=(t:number)=>local(t).slice(11,16);
const dayMs=86400000;
function position(path:Path,m:number) {
  let lo=0,hi=path.length-1;
  while(hi-lo>1){const i=(lo+hi)>>1;if(path[i][0]<=m)lo=i;else hi=i;}
  const [a,y,x]=path[lo],[b,v,u]=path[hi],k=Math.min(1,Math.max(0,(m-a)/(b-a)));
  return {lat:y+(v-y)*k,lon:x+(u-x)*k,heading:(360+Math.atan2((u-x)*0.832,v-y)*180/Math.PI)%360};
}
export function startIslamabad(live:Live,fleet:Fleet,clock:Clock) {
  let book:Book|undefined, unavailable=false, previewAt=0, lastDay='', solar='', active=0;
  const tracked=new Set<string>();
  const dialog=document.createElement('dialog');
  dialog.style.cssText='background:#101e29;color:#f1f6f9;border:1px solid #78909c;border-radius:18px;padding:22px;width:min(350px,80vw);font:15px/1.55 system-ui;pointer-events:auto';
  dialog.innerHTML=`<form method="dialog"><button style="float:right" aria-label="Close">✕</button></form>
    <strong style="font-size:20px">Islamabad today</strong><p></p><p></p><p></p>
    <button type="button" id="isb-preview"></button>
    <div style="margin-top:16px;font-size:12px">Weather models by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> and <a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a> · CC BY 4.0<br>
    <a href="https://pakbus.app/data" target="_blank" rel="noopener">Pakistan Bus Routes contributors</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · ODbL</div>`;
  dialog.querySelectorAll('button').forEach(b=>b.style.cssText+=';cursor:pointer;background:#bcf4dd;color:#102332;padding:8px 13px;border:0;border-radius:9px;font:inherit');
  dialog.querySelectorAll('a').forEach(a=>a.style.color='#bcf4dd');
  document.body.append(dialog);
  const [sun,conditions,service]=Array.from(dialog.querySelectorAll('p'));
  const preview=dialog.querySelector<HTMLButtonElement>('#isb-preview')!;
  const status=document.querySelector<HTMLButtonElement>('.status')!;
  status.title='Weather, local light and bus schedules';
  status.addEventListener('click',e=>{ e.stopImmediatePropagation();dialog.showModal(); },true);
  let savedLight:number|null=null;
  function dropAll(){
    for(const id of tracked){live.entities.delete(id);fleet.drop(id);}
    tracked.clear();
  }
  preview.onclick=()=>{
    if(previewAt){previewAt=0;clock.setLight(savedLight);}
    else {savedLight=clock.lightOffset;previewAt=Date.now();clock.setLight(12);}
    dropAll();tick();dialog.close();
  };
  async function timetable(url:string){
    const r=await fetch(url);
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!validBook(data))throw Error();
    if(!book||data.end>book.end){dropAll();book=data;}
  }
  // The build carries a timetable. A newer one is published weekly, and is asked for once the built one has three weeks or less to run.
  void (async()=>{
    await timetable('/city/islamabad-buses.json').catch(()=>{});
    if(!book||daysLeft(local(Date.now()).slice(0,10),book.end)<=21)await timetable('/api/buses').catch(()=>{});
    unavailable=!book;tick();
  })();
  let due=0;
  async function refresh(){
    if(document.hidden || Date.now()<due)return;
    due=Date.now()+900000;
    try {
      const read=async(url:string)=>{
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),12000);
        try {
          const r=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
          if(!r.ok)throw Error();
          return await r.json();
        } finally {clearTimeout(timer);}
      };
      const snapshot=await read('/api/weather').catch(()=>null);
      const w=snapshot?.t ? snapshot : normalize(await read(provider));
      if(![w.t,w.tempC,w.windMps,w.cloud,w.precipMmH].every(Number.isFinite)||Math.abs(Date.now()-w.t)>5400000)throw Error();
      live.env.set('weather',{key:'weather',value:w,t:w.t,basis:'estimated',source:w.source??'Open-Meteo'});
      live.onEnv.forEach(fn=>fn('weather'));
    } catch {due=Date.now()+900000;}
  }
  function tick(){
    if(document.hidden)return;
    void refresh();
    const now=Date.now(),day=local(now).slice(0,10),midnight=Date.parse(day+'T00:00:00+05:00');
    if(lastDay!==day){
      lastDay=day;
      const crossings:string[]=[];
      let up=false;
      for(let i=0;i<1440;i+=2){
        const t=midnight+i*60000,light=sunMoon(t).sun.alt>=-0.833;
        if(up!==light)crossings.push(time(t));
        up=light;
      }
      solar='Sunrise ≈ '+crossings[0]+' · Sunset ≈ '+crossings[1]+' PKT';
    }
    if(previewAt && now-previewAt>=600000){previewAt=0;clock.setLight(savedLight);dropAll();}
    const when=previewAt?midnight+43200000+now-previewAt:now;
    const stale=new Set(tracked);
    active=0;
    if(book && clock.isLive){
      const b=book.bounds;
      for(const offset of [0,1]){
        const date=local(when-offset*dayMs).slice(0,10);
        const sec=(when-midnight+offset*dayMs)/1000;
        book.trips.forEach(([route,line,calendar,segments],i)=>{
          if(sec<segments[0][0]||sec>segments[segments.length-1][5]||!book!.days[calendar]?.includes(date))return;
          const leg=segments.find(s=>s[0]<=sec&&sec<=s[5]);
          if(!leg)return;
          const [,depart,from,arrive,to]=leg;
          const p=position(book!.paths[line],from+(to-from)*Math.max(0,Math.min(1,(sec-depart)/(arrive-depart))));
          if(p.lat<b.south||p.lat>b.north||p.lon<b.west||p.lon>b.east)return;
          const id='pakbus:'+date+':'+i;
          const entity:Entity={...p,id,source:'PakBus',kind:'bus',basis:'scheduled',t:now,
            label:route+(previewAt?' · noon preview':' · scheduled'),speed:sec>=depart&&sec<arrive?(to-from)/(arrive-depart):0,
            props:{route,color:'#20cfad',status:'Timetable estimate · no GPS'}};
          live.entities.set(id,entity);fleet.set(entity,1000);tracked.add(id);stale.delete(id);active++;
        });
      }
    }
    for(const id of stale){tracked.delete(id);live.entities.delete(id);fleet.drop(id);}
    if(now-(live.env.get('weather')?.t??now)>5400000)live.env.delete('weather');
    const w=live.get('weather');
    const label=!book?(unavailable?'Schedule unavailable':'Loading timetable'):day>book.end?expiry(day,book.end):active+' scheduled bus'+(active===1?'':'es');
    status.textContent=(previewAt?'Noon preview · ':w?'Model '+time(w.t)+' · ':'Weather offline · ')+label;
    sun.textContent=solar+(previewAt?' · Preview '+time(when):clock.lightOffset!=null?' · Custom light':' · Local light');
    conditions.textContent=w?w.tempC+' °C · '+w.wx+' · '+Math.round(w.cloud*100)+'% cloud · '+Math.round(w.windMps*3.6)+' km/h wind. '+(w.source??'Open-Meteo')+(w.issued?' forecast for '+time(w.t)+', issued '+time(w.issued):' model time '+time(w.t))+' PKT.':'Weather unavailable. Lighting still follows the city clock.';
    service.textContent=label+'. Positions are timetable estimates, not GPS.'+(book?' Schedule through '+book.end+'.'+(day<=book.end&&expiry(day,book.end)?' '+expiry(day,book.end)+'.':''):'')+(previewAt?' Preview uses current weather.':'');
    preview.disabled=!book||day>book.end||!clock.isLive;
    preview.textContent=previewAt?'Return to current time':'Preview noon buses & light';
  }
  tick();setInterval(tick,1000);document.addEventListener('visibilitychange',tick);
}
