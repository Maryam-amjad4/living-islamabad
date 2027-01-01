import * as T from 'three';
import { COMMON_FRAG, COMMON_VERT, U } from '../engine/env.ts';

/**
 * How a landmark surface answers light. The landmarks use the city's own sun, shadow map, clouds, fog and sky, so they
 * sit in the same picture as the baked tiles; three's stock lights know none of those.
 */
export interface Finish {
  /** reflection looking straight on: 0.04 for stone and glass, more for polished or coated surfaces */ shine: number;
  /** 0 mirror … 1 matt */ rough: number;
  metal?: number;
  /** size in metres of the slabs or panes it is made of */ panel?: [number, number];
  /** tone difference from one slab to the next */ vary?: number;
  /** glowing after dark: its own light, or the rooms behind the glass, all of them or here and there */ lamp?: number; rooms?: 'hall' | 'some';
  /** share of the floodlights it catches after dark */ flood?: number;
}

const FRAG = COMMON_FRAG + /* glsl */ `
varying vec3 vW,vN,vP,vO; uniform vec3 uCol,uMid; uniform vec2 uPanel; uniform float uShine,uRough,uMetal,uVary,uLamp,uRooms,uFlood;
void main(){
  REFLCLIP
  vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N;
  float px=max(length(dFdx(vP)),length(dFdy(vP))); vec3 alb=uCol, emit=vec3(0.); float shine=uShine, rough=uRough, room=0.;
  if(uPanel.x>0.){
    ${'' /* slabs on a floor are laid in x and z; on a wall, along it and up */}
    vec3 a=abs(vO); vec2 q=(a.y>.75?vP.xz:vec2(a.x>a.z?vP.z:vP.x,vP.y))/uPanel; vec2 id=floor(q), f=abs(fract(q)-.5);
    float r=h21(id+floor(a.x+.5)*37.), near=smoothstep(.5,.12,px/min(uPanel.x,uPanel.y));
    alb*=1.+uVary*(r-.5)*near;
    float w=px/min(uPanel.x,uPanel.y); alb*=1.-(rough<.2?.22:.09)*near*smoothstep(.5-w*1.2-.012,.5-.006,max(f.x,f.y));
    ${'' /* no two panes hang quite flat, which is what breaks a reflected sky into squares */}
    if(rough<.2) N=normalize(N+(vec3(r,h21(id+7.),h21(id+19.))-.5)*.035*near);
    if(uRooms>1.5&&a.y<.75){ float fl=h21(vec2(id.y,floor(uMid.x)+3.)); room=mix(.16,step(.84-.34*fl,h21(id+31.))*(.22+.75*h21(id+53.)),near); }
  }
  if(uRooms>.5&&uRooms<1.5) room=.42+.4*smoothstep(24.,3.,vP.y);
  float sn=uSnow*smoothstep(.45,.8,N.y); alb=mix(alb,vec3(.88,.90,.94),sn); shine*=1.-sn;
  float wet=uWet*(1.-sn)*smoothstep(.1,.9,N.y); alb*=1.-.22*wet; shine=max(shine,.045*wet); rough=mix(rough,.12,wet*.8);
  if(uPlain>0.){ alb=mix(alb,N.y>.32?vec3(.80,.78,.73):vec3(.72,.70,.65),uPlain); shine*=1.-uPlain; }
  float metal=uMetal*(1.-sn)*(1.-uPlain), ndv=max(dot(N,V),0.), sh=shadowAt(vW,N)*cloudShadow(vW);
  vec3 c=lit(alb,N,vW,mix(.72,1.,smoothstep(0.,9.,vW.y-uMid.y)))*(1.-.85*metal);
  ${'' /* what it mirrors: the sky, and the ground's colour below the horizon; rough surfaces blur the two together */}
  vec3 R=reflect(-V,N); vec3 up=sky(vec3(R.x,max(R.y,.02),R.z)); up-=uSunCol*pow(max(dot(vec3(R.x,max(R.y,.02),R.z),uSunDir),0.),350.)*1.2*(1.-uCloud*.85);
  vec3 env=mix(uGndCol*1.1,up,smoothstep(-.12-.5*rough,.18+.5*rough,R.y));
  vec3 F=mix(vec3(shine),alb,metal); F+=(max(vec3(1.-rough),F)-F)*pow(1.-ndv,5.)*step(.001,shine);
  c=mix(c,env,clamp(F,0.,1.));
  vec3 H=normalize(V+uSunDir); float e=pow(2.,mix(10.,3.,sqrt(rough))); c+=uSunCol*F*pow(max(dot(N,H),0.),e)*(e+8.)*.035*sh*smoothstep(0.,.05,dot(N,uSunDir))*(1.-uCloud*.8);
  ${'' /* after dark: floodlights stand outside the corners and low, so folds and round shafts keep a lit and a dark side */}
  if(uLamps>.001){
    vec3 out_=vW-uMid; float h=max(out_.y,0.); vec3 L1=normalize(vec3(.75,.50,.55)), L2=normalize(vec3(-.65,.30,-.70));
    vec3 fl=vec3(1.,.84,.62)*(max(dot(N,L1),0.)*.9+.05)+vec3(.72,.82,1.)*max(dot(N,L2),0.)*.34;
    emit+=alb*fl*uFlood*(.45+.55*exp(-h/38.))*uLamps;
    emit+=(uRooms>1.5?mix(vec3(1.,.66,.36),vec3(.95,.92,.88),h21(floor(vP.xy/uPanel)+5.)):vec3(1.,.60,.24))*room*uLamps*(1.-.6*shine)*.8;
    emit+=uCol*uLamp*uLamps;
  }
  c+=emit; if(uXray>.01) c=mix(c,c*.28+vec3(.012,.018,.026),uXray);
  gl_FragColor=vec4(fog(c,vW,cameraPosition),1.);
}`;
const VERT = COMMON_VERT + `varying vec3 vW,vN,vP,vO; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vP=position; vO=normal; vN=mat3(transpose(inverse(modelMatrix)))*normal; gl_Position=projectionMatrix*viewMatrix*w; }`;

/** `mid` is where the landmark stands; the floodlights and the shade at its foot are measured from there. */
export function landmarkMaterial(color: string, f: Finish, mid: T.Vector3) {
  return new T.ShaderMaterial({
    uniforms: {
      ...U, uCol: { value: new T.Color(color) }, uMid: { value: mid }, uPanel: { value: new T.Vector2(...(f.panel ?? [0, 0])) }, uShine: { value: f.shine }, uRough: { value: f.rough }, uMetal: { value: f.metal ?? 0 },
      uVary: { value: f.vary ?? 0 }, uLamp: { value: f.lamp ?? 0 }, uRooms: { value: f.rooms === 'hall' ? 1 : f.rooms === 'some' ? 2 : 0 }, uFlood: { value: f.flood ?? 0 },
    }, vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide,
  });
}
