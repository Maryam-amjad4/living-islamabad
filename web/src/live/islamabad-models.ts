import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {landmarkMaterial,type Finish} from './landmark-material.ts';
import {toX,toZ} from '../../../shared/geo.ts';
import type {Engine} from '../engine/engine.ts';

export const sites=[
  {name:'Faisal Mosque',lat:33.72971,lon:73.03715,az:326,dist:760,story:'Four slender minarets frame a folded white roof. Look north to see the foothills rise behind it.'},
  {name:'Centaurus',lat:33.70753,lon:73.05000,az:52,dist:970,story:'Three curved towers mark the Blue Area. Follow the long avenues out into the city grid.'},
  {name:'Pakistan Monument',lat:33.69345,lon:73.06831,az:8,dist:410,story:'On the Shakarparian ridge, four large petals and three smaller ones open toward the capital.'},
  {name:'F-9 Park',lat:33.7028,lon:73.0217,az:115,dist:4100,story:'Fatima Jinnah Park occupies an entire sector. Trace its green edges between the surrounding avenues.'},
  {name:'B-17 · Multi Gardens',lat:33.686377,lon:72.831271,az:27,dist:2900,story:'At the western approach, follow the curve of the streets around the blocks of Multi Gardens.'},
  {name:'Rawal Lake',lat:33.701,lon:73.128,az:323,dist:6800,story:'Look across the reservoir towards the foothills. The built-up grid gives way to a winding shoreline.'},
  {name:'The capital grid',lat:33.704,lon:73.047,az:10,dist:13500,story:'Look for repeating sectors and diagonal avenues. The hills along the northern edge give Islamabad its bearings.'}
].map(p=>({...p,x:toX(p.lon),z:toZ(p.lat)}));

// What each colour is made of. Keys are the colours the sculptures below are drawn in.
export const finishes:Record<string,Finish>={
  // Faisal Mosque
  '#f0efe2':{shine:.05,rough:.42,panel:[3.2,3.2],vary:.05,flood:.40},
  '#bea984':{shine:.04,rough:.8,panel:[2.4,1.2],vary:.12,flood:.16},
  '#c9a04e':{shine:.5,rough:.3,metal:1,flood:.5},
  '#1d4a52':{shine:.09,rough:.06,panel:[2.5,2.5],vary:.1,rooms:'hall'},
  // Centaurus
  '#b2aa94':{shine:.04,rough:.7,panel:[6,3],vary:.08,flood:.12},
  '#2a383f':{shine:.12,rough:.05,panel:[2.5,3.5],vary:.16,rooms:'some'},
  '#cbbda7':{shine:.05,rough:.5,flood:.10},
  '#a29580':{shine:.3,rough:.35,metal:.6,flood:.08},
  // Pakistan Monument: polished granite petals on a stone terrace
  '#b99072':{shine:.04,rough:.75,panel:[3,1.5],vary:.1,flood:.25},
  '#e1bc93':{shine:.06,rough:.4,panel:[3,3],vary:.09,flood:.25},
  '#374858':{shine:.1,rough:.08},
  '#a85f43':{shine:.06,rough:.26,panel:[2.2,2.2],vary:.07,flood:.8},
  '#d99a5c':{shine:.06,rough:.26,panel:[2.2,2.2],vary:.07,flood:.7},
  // the car you drive: clear-coated paint, glass, rubber, lamps
  '#169786':{shine:.07,rough:.08},'#30c4aa':{shine:.07,rough:.08},'#20384b':{shine:.1,rough:.04},'#111b23':{shine:.03,rough:.9},
  '#cbf7ff':{shine:.1,rough:.1,lamp:2.6},'#e14a31':{shine:.1,rough:.1,lamp:1.6},
  '#ffd58b':{shine:.05,rough:.4,lamp:2.2}
};
// Batch by site and finish so balconies and windows do not each cost a draw call.
function sculpt(){
  const parts=new Map<string,T.BufferGeometry[]>();
  function add(g:T.BufferGeometry,c:string,x:number,y:number,z:number,angle=0){
    const a=g.index?g.toNonIndexed():g;
    a.deleteAttribute('uv');a.clearGroups();a.rotateY(angle);a.translate(x,y,z);
    if(!parts.has(c))parts.set(c,[]);
    parts.get(c)!.push(a);
  }
  function box(c:string,w:number,h:number,d:number,x=0,y=0,z=0,a=0){add(new T.BoxGeometry(w,h,d),c,x,y,z,a);}
  // Cut stone and steel have no perfect edges: a small round on the big blocks catches a line of light.
  function block(c:string,w:number,h:number,d:number,r:number,x=0,y=0,z=0){add(new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);}
  function tube(c:string,r:number,b:number,h:number,x=0,y=0,z=0,n=24){add(new T.CylinderGeometry(r,b,h,n),c,x,y,z);}
  function finish(){
    const group=new T.Group();
    for(const [c,all] of parts){
      group.add(new T.Mesh(mergeGeometries(all),landmarkMaterial(c,finishes[c],group.position)));
      all.forEach(g=>g.dispose());
    }
    return group;
  }
  return {add,box,block,tube,finish};
}
function mosque(){
  const {add,box,block,tube,finish}=sculpt(), white='#f0efe2',stone='#bea984',glass='#1d4a52',brass='#c9a04e';
  block(stone,137,12,137,.5,0,-5);block(white,121,2,121,.35,0,2);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const pts=[-37,11,37,0,49,0,0,26,37, 0,26,37,0,49,0,37,11,37];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.computeVertexNormals();add(g,white,0,0,0,a);
    // The glazing fills each gable and stops just under the roof, so nothing pokes through at the corners.
    const pane=new T.ShapeGeometry(new T.Shape([[-33.3,3],[33.3,3],[33.3,14.2],[0,27.7],[-33.3,14.2]].map(([x,y])=>new T.Vector2(x,y))));
    add(pane.translate(0,0,33.4),glass,0,0,0,a);
    for(let j=-30;j<=30;j+=5){
      const h=24.4-Math.abs(j)*.405;
      box(white,.7,h,.7,j*Math.cos(a)+34*Math.sin(a),3+h/2,34*Math.cos(a)-j*Math.sin(a));
    }
    const x=54*(i<2?1:-1),z=54*(i%2?1:-1);
    tube(white,1.45,2.45,70,x,38,z,12);
    for(const y of [47,61,72]){tube(brass,3,2,1.5,x,y,z);tube('#ffd58b',2.9,2.9,.65,x,y+.88,z);}
    tube(white,0,1.9,20,x,83,z,12);
    box(brass,66,.6,.9,34*Math.sin(a),12,34*Math.cos(a),a);
  }
  const g=finish();g.rotation.y=.22;return g;
}
function towers(){
  const {box,block,finish}=sculpt(),glass='#2a383f';
  block('#b2aa94',174,26,71,.6,0,5);
  for(let i=0;i<4;i++)box(glass,175,2.8,72,0,4+i*4);
  for(let t=-1;t<=1;t++){
    const floors=t===0?35:29;
    for(let j=0;j<floors;j++){
      const u=j/floors,x=t*53+6*Math.sin(u*2.9),z=5*Math.sin(u*2.4),y=19+j*3.5;
      box(glass,40,3.5,33,x,y,z);
      box('#cbbda7',42,.56,35,x,y+1.4,z);
      for(let k=-3;k<=3;k++)box('#a29580',.42,3.5,34,x+k*5,y,z);
    }
  }
  const g=finish();g.rotation.y=.49;
  g.scale.set(.74,1,.82);
  for(const part of g.children)part.position.x-=19;return g;
}
function petals(){
  const {add,tube,finish}=sculpt();
  tube('#b99072',36,39,11,0,-5);tube('#e1bc93',29,31,1,0,1);
  tube('#374858',8,8,1,0,2);tube('#ffd58b',6,6,.2,0,2.6);
  for(let j=0;j<7;j++){
    const big=j%2===0,h=big?27:13,angle=(j-3)*.74;
    const g=new T.PlaneGeometry(1,1,16,18),v=g.attributes.position;
    for(let i=0;i<v.count;i++){
      const u=v.getY(i)+.5,s=v.getX(i)*2;
      const w=(big?10:5)*Math.pow(Math.max(0,1-u*u),.75);
      v.setXYZ(i,w*s,1+h*u,18-11*u*u+4*(1-s*s)*(1-u));
    }
    g.computeVertexNormals();add(g,big?'#a85f43':'#d99a5c',0,0,0,angle);
    tube('#ffd58b',.6,.7,1,24*Math.sin(angle),2,24*Math.cos(angle));
  }
  return finish();
}
export function models(en:Engine){
  const buildings=[mosque(),towers(),petals()];
  // These meshes use standard position attributes. The tile depth shader
  // expects packed pos4 and construction years, which the landmarks lack.
  const depth=new T.MeshDepthMaterial({
    side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1.6,polygonOffsetUnits:2
  });
  buildings.forEach((g,i)=>{
    const {x,z}=sites[i];
    g.position.set(x,en.city.height(x,z),z);
    en.scene.add(g);
    g.updateMatrixWorld(true);
    for(const mesh of g.children)mesh.userData.depth=depth;
    en.casters.push(...g.children);
  });
  const {box,block,add,finish}=sculpt();
  block('#169786',1.92,.83,4.44,.22,0,.7);block('#20384b',1.68,.71,2.42,.2,0,1.36,.15);
  block('#30c4aa',1.56,.14,2.1,.06,0,1.7,.15);
  for(const x of [-.82,.82]){
    box('#cbf7ff',.32,.2,.08,x,.82,-2.24);box('#e14a31',.32,.2,.08,x,.82,2.24);
    for(const z of [-1.36,1.36])add(new T.CylinderGeometry(.37,.37,.35,12).rotateZ(Math.PI/2),'#111b23',x,.4,z);
  }
  const car=finish();car.visible=false;en.scene.add(car);
  en.onFrame.push(()=>{
    for(const g of buildings)g.visible=g.position.distanceToSquared(en.rig.cam.position)<22000**2;
  });
  return car;
}
