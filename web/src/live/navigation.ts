import type { CameraRig, Pose } from '../engine/camera.ts';

/** Normal map controls. Vehicle and guided views keep their own input. */
export function navigation(rig:CameraRig,opening:Pose){
  const host=document.createElement('nav');
  host.id='map-navigation';
  host.setAttribute('aria-label','Map camera');
  document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
    :host{position:fixed;right:16px;top:50%;transform:translateY(-50%);z-index:12;color:#fcfaf3;font:13px/1.5 system-ui}
    :host([hidden]),[hidden]{display:none!important}
    .pad,aside{background:#101e25eb;border:1px solid #ffffff26;box-shadow:0 5px 20px #00111833;border-radius:16px}
    .pad{display:grid;grid-template-columns:repeat(2,38px);gap:2px;padding:4px}
    button{border:0;border-radius:11px;height:38px;background:#ffffff09;color:inherit;font:21px system-ui;touch-action:none;user-select:none;cursor:pointer}
    button:hover,button:active,button:focus-visible{background:#b8f1d6;color:#123330}
    button:focus-visible{outline:2px solid white}
    aside{position:absolute;right:calc(100% + 8px);top:50%;transform:translateY(-50%);width:min(244px,calc(100vw - 152px));padding:14px;max-height:65dvh;overflow:auto}
    b{color:#b8f1d6}p{margin:5px 0}
    @media(max-width:650px){:host{right:8px}.pad{grid-template-columns:repeat(2,34px)}button{height:36px}}
    @media(max-width:650px) and (min-height:540px){
      :host{right:10px;top:max(202px,calc(env(safe-area-inset-top) + 196px));transform:none}
      .pad{grid-template-columns:repeat(4,36px)}
      aside{right:0;top:calc(100% + 6px);transform:none;width:min(250px,calc(100vw - 52px));max-height:calc(100dvh - 356px)}
    }
    @media(max-height:410px){:host{top:57%}button{height:30px}}
  </style>
  <div class="pad"></div>
  <aside hidden id="guide">
    <b>Move around Islamabad</b>
    <p>W A S D or arrows · Move</p>
    <p>Q / E · Turn left / right</p>
    <p>F / R · Lower / raise angle</p>
    <p>+ / − · Zoom in / out</p>
    <p>Shift · Faster movement</p>
    <p>Home · Reset camera</p>
    <p>Drag to move. Right-drag to turn and tilt. Scroll or pinch to zoom. Twist or slide two fingers to adjust the view.</p>
  </aside>`;
  const css=document.createElement('style');
  css.textContent='body:has(.drawer:not([hidden]),.panel:not([hidden]),dialog[open]) #map-navigation,body.bare #map-navigation,body.ambient #map-navigation{display:none}';
  document.head.append(css);
  const guide=root.querySelector('aside')!;
  const held=new Map<string,string>();
  const aliases:Record<string,string>={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d','=':'+',_:'-',pageup:'+',pagedown:'-'};
  const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
  let frame=0,last=0,fast=false;
  function move(keys:Set<string>,dt:number){
    if(!rig.freeMap)return;
    rig.takeControl();
    const g=rig.goal,axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b));
    const forward=axis('w','s'),side=axis('d','a'),angle=g.az*Math.PI/180;
    const step=g.dist*dt*(fast?1.35:.46)/Math.max(1,Math.hypot(forward,side));
    g.x+=(Math.sin(angle)*forward+Math.cos(angle)*side)*step;
    g.z+=(-Math.cos(angle)*forward+Math.sin(angle)*side)*step;
    g.az+=axis('e','q')*65*dt;
    g.tilt=clamp(g.tilt+axis('r','f')*40*dt,4,89);
    g.dist=clamp(g.dist*Math.exp(axis('-','+')*dt*1.75),32,130000);
  }
  function tick(now:number){
    frame=0;
    if(!held.size||!rig.freeMap)return;
    if(now>last){move(new Set(held.values()),Math.min(.075,(now-last)/1000));last=now;}
    frame=requestAnimationFrame(tick);
  }
  function press(id:string,k:string){
    if(held.has(id))return;
    held.set(id,k);
    move(new Set([k]),.085);
    if(!frame){last=performance.now()+85;frame=requestAnimationFrame(tick);}
  }
  function clear(){held.clear();fast=false;cancelAnimationFrame(frame);frame=0;}
  function home(){
    clear();rig.takeControl();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)rig.snap({...opening});
    else rig.flyTo({...opening},1.15);
  }
  for(const [k,label,title] of [
    ['+','+','Zoom in (+)'],['-','−','Zoom out (−)'],['q','↶','Rotate left (Q)'],['e','↷','Rotate right (E)'],
    ['f','Low','Lower camera angle (F)'],['r','High','Raise camera angle (R)'],['home','⌂','Reset camera (Home)'],['help','?','Camera controls']
  ]){
    const b=document.createElement('button');
    b.type='button';b.dataset.key=k;b.title=title;b.setAttribute('aria-label',title);b.textContent=label;
    if(k==='f'||k==='r'){b.style.fontSize='12px';}
    if(k==='home')b.onclick=home;
    else if(k==='help'){
      b.setAttribute('aria-controls','guide');b.setAttribute('aria-expanded','false');
      b.onclick=()=>{guide.hidden=!guide.hidden;b.setAttribute('aria-expanded',String(!guide.hidden));};
    }else{
      b.onpointerdown=e=>{if(e.button!==0)return;b.setPointerCapture(e.pointerId);press('p'+e.pointerId,k);};
      b.onlostpointercapture=b.onpointercancel=b.onpointerup=(e:PointerEvent)=>{held.delete('p'+e.pointerId);};
      b.onclick=e=>{if(e.detail===0)move(new Set([k]),.085);};
    }
    root.querySelector('.pad')!.append(b);
  }
  function dismiss(){guide.hidden=true;root.querySelector('[data-key="help"]')!.setAttribute('aria-expanded','false');}
  addEventListener('keydown',e=>{
    if(!rig.freeMap||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if((e.composedPath()[0] as HTMLElement)?.closest?.('input,textarea,select,[contenteditable],dialog,[role="slider"]')||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){dismiss();return;}
    fast=e.shiftKey;
    const raw=e.key.toLowerCase(),k=aliases[raw]??raw;
    if(!['w','a','s','d','q','e','r','f','+','-','home'].includes(k))return;
    e.preventDefault();
    if(e.repeat)return;
    if(k==='home')home();else press(e.code||raw,k);
  });
  addEventListener('keyup',e=>{fast=e.shiftKey;held.delete(e.code||e.key.toLowerCase());});
  addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  rig.freeMap=true;
  return {visible(on:boolean){clear();dismiss();host.hidden=!on;rig.freeMap=on;}};
}
