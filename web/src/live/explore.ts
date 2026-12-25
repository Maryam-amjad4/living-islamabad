import { navigation } from './navigation.ts';
import type { Pose } from '../engine/camera.ts';
import * as T from 'three';
import type { Engine } from '../engine/engine.ts';
import type { Fleet } from './fleet.ts';
import type { Clock } from '../ui/clock.ts';
import { streets } from './streets.ts';
import { models, sites } from './islamabad-models.ts';
import { sunMoon } from '../engine/sky.ts';

export function explore(en:Engine,fleet:Fleet,clock:Clock,opening:Pose){
  const rig=en.rig,cam=rig.cam,car=models(en),rail=document.createElement('div');
  rail.id='journey';
  const root=rail.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  :host{position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:60;color:#f6f5eb;font:14px/1.45 system-ui;pointer-events:auto;width:max-content;max-width:95vw}
  *{box-sizing:border-box} button,select{font:inherit;cursor:pointer;color:inherit;border:1px solid #ffffff22;background:#152933ef;border-radius:12px;min-height:36px;padding:7px 11px;touch-action:manipulation}button:hover,button:focus-visible,select:focus-visible{border-color:#8ce0be;background:#26444e}
  #launch{margin:auto;display:block;background:#b8f1d6;color:#123330;font-weight:650;border-radius:24px;box-shadow:0 4px 22px #001c2844;padding:9px 18px}
  section{border-radius:20px;background:#0d202bf5;padding:15px;width:min(365px,94vw);box-shadow:0 12px 42px #03131b55;border:1px solid #ffffff28;max-height:75dvh;overflow:auto}
  [hidden]{display:none!important}strong{font:23px/1.25 Georgia,serif}header,.row{display:flex;align-items:center;gap:6px}header{justify-content:space-between}.row{margin-top:8px}.row>*{flex:1}small{color:#98dec3;letter-spacing:.12em;font-size:10px;font-weight:bold}p{margin:7px 0;color:#d5e4e6;font-size:13px}select{min-width:0;width:100%}.primary{background:#b8f1d6;color:#0c3532;font-weight:650}.primary:hover{background:#92dec1}
  progress{width:100%;height:4px;accent-color:#b6f5d9}#controls button{touch-action:none;user-select:none}
  :host([data-open]){left:16px;transform:none;top:100px}
  @media(max-width:1200px){section{width:300px;padding:12px}.row{gap:4px}button,select{font-size:13px;padding:7px}}
  @media(max-width:800px){
    :host{top:max(128px,calc(env(safe-area-inset-top) + 122px))}
    :host([data-open]){left:50%;transform:translateX(-50%);top:auto;bottom:max(12px,env(safe-area-inset-bottom))}
    section{width:min(360px,94vw);max-height:42dvh;padding:10px 14px}
    strong{font-size:18px}p{margin:4px 0;font-size:12px}.row{margin-top:4px}
  }
  @media(max-height:570px){:host{left:12px;transform:none;top:68px}section{max-height:75dvh}}
  </style>
  <div hidden id="key" style="color:#fff;background:#152933eb;padding:6px 12px;border-radius:18px;font-size:12px;text-align:center"><span style="color:#ffb849">━━</span> ICT boundary · OpenStreetMap</div>
  <button id="launch">▶　Explore Islamabad</button>
  <section hidden aria-label="City experiences">
    <header><div><small id="tag">ISLAMABAD　/　EXPLORE</small><br><strong id="title">See the city</strong></div><button id="close" aria-label="Exit experience">✕</button></header>
    <p id="story"></p>
    <div id="home">
      <div class="row"><button id="extent">Whole territory</button><button id="west">B-17</button></div>
      <div class="row"><select id="light" aria-label="Tour lighting"><option value="local">Local time</option><option value="day">Daylight</option><option value="gold">Golden hour</option><option value="night">Night</option></select><button class="primary" id="play">Start tour</button></div>
      <div class="row"><button id="drone">Drone</button><button id="heli">Helicopter</button><button id="top">Overhead</button></div>
      <div class="row"><button id="drive">Drive a car</button><button id="ride">Ride a bus</button></div>
      <div class="row"><select id="site" aria-label="Landmark">${sites.map((s,i)=>'<option value="'+i+'">'+s.name+'</option>').join('')}</select><button id="visit">Visit</button></div>
    </div>
    <div id="tour" hidden><progress max="12" value="0"></progress>
      <div class="row"><button id="prev">Previous</button><button id="pause">Pause</button><button id="next">Next</button><button id="rate">1×</button></div>
      <div class="row"><button id="replay">Replay</button><button id="menu">All views</button></div></div>
    <div id="vehicle" hidden><div class="row"><button id="view"></button><button id="auto">Auto</button><button id="switch"></button><button id="back">Exit</button></div>
      <div class="row" id="controls"><button data-k="a" aria-label="Left">◀ A</button><button data-k="w" aria-label="Accelerate">▲ W</button><button data-k="s" aria-label="Brake">▼ S</button><button data-k="d" aria-label="Right">D ▶</button></div>
    </div>
  </section>`;
  document.body.append(rail);
  const get=(id:string)=>root.getElementById(id)!;
  const on=(id:string,fn:()=>void)=>get(id).onclick=fn;
  const panel=root.querySelector('section')!,bar=root.querySelector('progress')!;
  const write=(id:string,v:string)=>{if(get(id).textContent!==v)get(id).textContent=v;};
  let driving:ReturnType<typeof streets>|undefined;
  // The road network is about 2 MB, so it waits for someone who wants to drive.
  let loading=false;
  async function drive(){
    if(loading)return;
    if(!driving){
      loading=true;write('drive','Loading roads…');
      try{const r=await fetch('/city/streets.json');if(!r.ok)throw Error();driving=streets(await r.json());write('drive','Drive a car');}
      catch{write('drive','Roads offline · retry');return;}
      finally{loading=false;}
      if(mode!=='home'||panel.hidden)return;
    }
    board(false);
  }
  let mode='home',index=0,elapsed=0,paused=false,rate=1,auto=true,inside=false,bus='',saved=clock.lightOffset;
  let savedPose={...rig.pose},savedLight=false,lastHud=0;
  const keys=new Set<string>(),rad=Math.PI/180;
  const show=fleet.show;
  fleet.show=t=>!(mode==='bus'&&inside&&t.e.id===bus)&&show(t);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vehicle=()=>mode==='drive'||mode==='bus';
  const nav=navigation(rig,opening);
  function view(next:string){
    nav.visible(next==='home' && !!panel.hidden);
    mode=next;keys.clear();car.visible=false;rig.drift=0;
    get('home').hidden=next!=='home';get('tour').hidden=next!=='tour';get('vehicle').hidden=!vehicle();
    if(savedLight&&next!=='tour'){clock.setLight(saved);savedLight=false;}
    if(!vehicle()&&cam.fov!==20){cam.fov=20;cam.updateProjectionMatrix();}
  }
  function menu(){
    const was=vehicle();
    nav.visible(false);
    rail.setAttribute('data-open','');view('home');get('launch').hidden=true;panel.hidden=false;
    if(was)rig.flyTo({...savedPose},reduce ? .01:1.7);
    write('tag','ISLAMABAD　/　EXPLORE');write('title','See the city');
    write('story','Seven stops from Faisal Mosque to B-17 and Rawal Lake. Drive from the nearest available road.');
  }
  function exit(){menu();rail.removeAttribute("data-open");panel.hidden=true;get('launch').hidden=false;nav.visible(true);}
  on('launch',menu);on('close',exit);on('menu',menu);on('back',menu);
  const oldUser=rig.onUser;
  rig.onUser=()=>{oldUser?.();if(mode==='tour'||vehicle())exit();};
  function lighting(){
    const preset=(get('light') as HTMLSelectElement).value;
    let golden=17;
    const day=new Date(clock.now()+18000000).toISOString().slice(0,10);
    for(let i=0;i<84;i++){
      const t=Date.parse(day+'T14:00:00+05:00')+i*300000;
      if(sunMoon(t).sun.alt<5){golden=14+i/12;break;}
    }
    clock.setLight(preset==='local'?null:preset==='day'?12:preset==='gold'?golden:21);
  }
  function stop(i:number){
    index=(i+sites.length)%sites.length;elapsed=0;bar.value=0;
    const s=sites[index];
    rig.flyTo({x:s.x,z:s.z,dist:s.dist*(cam.aspect<1?1.4:1),az:s.az,tilt:index===sites.length-1?52:index<3?17:24},reduce ? .01:3/rate);
    write('tag','CITY TOUR　/　0'+(index+1)+' OF 0'+sites.length);write('title',s.name);write('story',s.story);
    write('pause',paused?'Resume':'Pause');
  }
  function play(i:number,single=false){
    if(!savedLight){saved=clock.lightOffset;savedLight=true;}
    view('tour');lighting();paused=single;stop(i);
  }
  on('visit',()=>play(Number((get('site') as HTMLSelectElement).value),true));
  on('play',()=>play(0));on('prev',()=>stop(index-1));on('next',()=>stop(index+1));
  on('pause',()=>{if(!paused)rig.snap({...rig.pose});paused=!paused;if(!paused&&elapsed>=12)stop(0);else if(!paused&&elapsed<3)stop(index);write('pause',paused?'Resume':'Pause');});
  on('replay',()=>play(0));on('rate',()=>{rate=rate===1?1.5:rate===1.5?2:1;write('rate',rate+'×');});
  function aerial(dist:number,tilt:number,spin:number){
    const {x,z}=rig.pose;exit();rig.flyTo({x,z,dist,tilt,az:tilt>85?0:rig.pose.az},reduce ? .01:2);
    rig.drift=reduce?0:spin;
  }
  const boundary=new T.Group();
  en.scene.add(boundary);
  // Only the territory view is cropped. Keep the extra streets accessible at street scale.
  const surround=new T.MeshBasicMaterial({color:0x263436,side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true});
  const outline=new T.LineBasicMaterial({color:0xffb849,depthTest:false,transparent:true,opacity:.94,depthWrite:false});
  fetch('/city/ict.json').then(r=>r.json()).then((rings:number[][][])=>{
    const frame=new T.Shape([[-250000,-250000],[250000,-250000],[250000,250000],[-250000,250000]].map(([x,z])=>new T.Vector2(x,z)));
    for(const ring of rings){
      frame.holes.push(new T.Path(ring.map(([x,z])=>new T.Vector2(x,z))));
      const points=ring.map(([x,z])=>new T.Vector3(x,en.city.height(x,z)+8,z));
      const line=new T.Line(new T.BufferGeometry().setFromPoints(points),outline);
      line.renderOrder=65;boundary.add(line);
    }
    const matte=new T.Mesh(new T.ShapeGeometry(frame),surround);
    matte.rotation.x=Math.PI/2;matte.position.y=540;
    matte.renderOrder=64;matte.frustumCulled=false;boundary.add(matte);
  }).catch(()=>write('extent','Overview only'));
  en.onFrame.push(()=>{
    boundary.visible=!vehicle()&&rig.pose.dist>10500;
    surround.opacity=T.MathUtils.smoothstep(rig.pose.dist,25000,75000);
    surround.visible=surround.opacity>0;
    get('key').hidden=!boundary.visible||!boundary.children.length||!panel.hidden;
  });
  on('extent',()=>{
    exit();
    rig.flyTo({x:4600,z:6700,az:0,dist:128000,tilt:87},reduce ? .01:3);
  });
  on('west',()=>play(4,true));
  on('drone',()=>aerial(540,22,0));on('heli',()=>aerial(2600,38,4));on('top',()=>aerial(11500,89,0));
  const buses=()=>[...fleet.tracks.values()].filter(t=>t.kind==='bus'&&t.e.source==='PakBus');
  function choose(){
    const list=buses();
    bus=list[(list.findIndex(t=>t.e.id===bus)+1)%list.length]?.e.id??'';
    return !!bus;
  }
  function labels(){
    const ride=mode==='bus';
    get('controls').hidden=ride;get('auto').hidden=ride;
    write('view',inside?'Chase':ride?'Passenger':'Driver');write('auto',auto?'Manual':'Auto');
    write('switch',ride?'Next bus':'New road');
  }
  function board(ride:boolean){
    if(ride&&!choose()){
      write('story','No scheduled buses in view. Open the bus count and select the noon preview, then try again.');return;
    }
    if(!ride)driving?.startNear(rig.pose.x,rig.pose.z);
    savedPose={...rig.pose};rig.follow=null;rig.snap({...rig.pose});view(ride?'bus':'drive');
    inside=ride;auto=true;labels();lastHud=0;
    write('tag',ride?'BUS　/　TIMETABLE ESTIMATE':'CAR　/　SIMULATION');
  }
  on('drive',()=>void drive());on('ride',()=>board(true));
  on('view',()=>{inside=!inside;labels();});
  on('switch',()=>{if(mode==='drive')driving?.reset(true);else choose();});
  on('auto',()=>{auto=!auto;keys.clear();labels();});
  function press(key:string){keys.add(key);if(key==='w'||key==='s')auto=false;labels();}
  const keyFor=(key:string)=>({ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'} as Record<string,string>)[key]??key.toLowerCase();
  addEventListener('keydown',e=>{
    if(panel.hidden)return;
    if(e.key==='Escape'){exit();return;}
    const k=keyFor(e.key);
    if(mode!=='drive'||!['w','s','a','d'].includes(k)||e.ctrlKey||e.metaKey)return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)press(k);
  },true);
  addEventListener('keyup',e=>keys.delete(keyFor(e.key)));
  addEventListener('blur',()=>keys.clear());
  root.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b=>{
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.k!);};
    b.onlostpointercapture=()=>keys.delete(b.dataset.k!);
  });
  en.beforeView=dt=>{
    if(mode==='tour'&&!paused){
      elapsed+=dt*rate;bar.value=elapsed;
      if(!reduce&&elapsed>3.1){
        const u=Math.min(1,(elapsed-3.1)/8.9);
        rig.goal.az+=dt*rate*5*Math.sin(Math.PI*u);
        rig.goal.dist=sites[index].dist*(cam.aspect<1?1.4:1)*(1-.13*u*u*(3-2*u));
      }
      if(elapsed>=12){
        if(index<sites.length-1)stop(index+1);
        else{paused=true;write('pause','Resume');write('tag','TOUR COMPLETE');}
      }
    }
    if(!vehicle()){
      const zoom=T.MathUtils.smoothstep(rig.pose.dist,65000,120000);
      const near=rig.freeMap?22*(1-T.MathUtils.smoothstep(Math.log(rig.pose.dist),Math.log(32),Math.log(650))):0;
      const fov=20+near+zoom*(Math.max(24,2*Math.atan(.29/cam.aspect)/rad)-20);
      if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix();}
      return;
    }
    const ride=mode==='bus';
    let x=0,z=0,yaw=0,title='',hint='';
    if(ride){
      if(!fleet.tracks.has(bus)&&!choose()){menu();write('story','The scheduled service has ended.');return;}
      const t=fleet.tracks.get(bus)!;
      x=t.x;z=t.z;yaw=t.hd*rad;title=String(t.e.props.route);hint='Scheduled position · '+(inside?'Front passenger':'Following bus');
    }else{
      const d=driving!.move(Math.min(dt,.12),auto,Number(keys.has('w'))-Number(keys.has('s')),Number(keys.has('d'))-Number(keys.has('a')));
      x=d.x;z=d.z;yaw=d.yaw;
      title=Math.round(d.speed*3.6)+' km/h · '+(auto?'Auto':'Manual');
      hint=d.road+' · '+(d.turn?d.turn<0?'Left queued':'Right queued':'W accelerate · S brake · A/D turn at junction');
    }
    const now=performance.now();
    if(now-lastHud>200){write('title',title);write('story',hint);lastHud=now;}
    const h=en.city.height(x,z),dx=Math.sin(yaw),dz=-Math.cos(yaw);
    car.visible=!ride&&!inside;car.position.set(x,h+.28,z);car.rotation.y=-yaw;
    const back=inside?0:ride?26:14,ex=x-back*dx,ez=z-back*dz;
    const y=Math.max(en.city.height(ex,ez),h)+(inside?ride?2.8:1.85:ride?9:5);
    cam.fov=inside?69:53;cam.near=.16;cam.far=18000;
    cam.position.set(ex,y,ez);cam.lookAt(x+dx*22,en.city.height(x+dx*22,z+dz*22)+1.35,z+dz*22);
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
    rig.focus.set(x,h,z);rig.snap({x,z,az:yaw/rad,dist:inside?24:50,tilt:18});
  };
}
