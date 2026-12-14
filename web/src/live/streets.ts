import * as T from 'three';

type Edge={x:number;z:number;end:Node;angle:number;length:number;offset:number;road:string};
type Node={x:number;z:number;out:Edge[]};
export function streets(rows:[string,number,number[][]][]) {
  const nodes=new Map<string,Node>(),starts:Edge[]=[];
  function node([x,z]:number[]) {
    const key=x+','+z;
    if(!nodes.has(key))nodes.set(key,{x,z,out:[]});
    return nodes.get(key)!;
  }
  function link(a:Node,b:Node,name:string,offset:number) {
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if(length<0.1)return;
    const e={x:a.x,z:a.z,end:b,length,angle:Math.atan2(dx,-dz),offset,road:name};
    a.out.push(e);
    if(length>38 && name && offset)starts.push(e);
  }
  for(const [name,offset,pts] of rows){
    const ns=pts.map(node);
    for(let i=1;i<ns.length;i++){
      link(ns[i-1],ns[i],name,offset);
      if(offset)link(ns[i],ns[i-1],name,offset);
    }
  }
  starts.sort((a,b)=>b.length-a.length);
  if(!starts.length)throw Error('No suitable roads');
  let nearby=starts.slice(0,30);
  function startNear(x:number,z:number){
    const score=(e:Edge)=>Math.hypot(e.x-x,e.z-z)-Math.min(120,e.length);
    nearby=starts.slice().sort((a,b)=>score(a)-score(b)).slice(0,30);
    startIndex=0;reset();
  }
  let edge=starts[0],along=0,yaw=edge.angle,speed=0,turn=0,startIndex=0;
  const delta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
  function reset(next=false){
    if(next)startIndex=(startIndex+1)%nearby.length;
    edge=nearby[startIndex];along=0;yaw=edge.angle;speed=0;turn=0;
  }
  function move(dt:number,auto:boolean,gas:number,steer:number){
    if(steer)turn=steer;
    const remaining=edge.length-along;
    const bends=edge.end.out.every(e=>Math.abs(delta(e.angle-edge.angle))>.58);
    const cruise=remaining<22 && (turn||bends)?5:12;
    speed=T.MathUtils.clamp(speed+dt*(auto?T.MathUtils.clamp((cruise-speed)*2,-6,4):gas>0?5:gas<0?-10:-1.7),0,20);
    along+=speed*dt;
    while(along>=edge.length){
      const exits=edge.end.out.filter(e=>e.end.x!==edge.x||e.end.z!==edge.z);
      const angle=(e:Edge)=>delta(e.angle-edge.angle);
      const choices=turn?exits.filter(e=>angle(e)*turn>0.35):[];
      const target=choices.length?turn*Math.PI/2:0;
      const pick=(choices.length?choices:exits).sort((a,b)=>Math.abs(angle(a)-target)-Math.abs(angle(b)-target))[0]??edge.end.out[0];
      if(!pick){reset(true);break;}
      if(choices.length)turn=0;
      if(Math.abs(angle(pick))>0.6)speed=Math.min(speed,5);
      along-=edge.length;edge=pick;
    }
    yaw+=delta(edge.angle-yaw)*(1-Math.exp(-dt*9));
    const x=edge.x+Math.sin(edge.angle)*along-Math.cos(yaw)*edge.offset;
    const z=edge.z-Math.cos(edge.angle)*along-Math.sin(yaw)*edge.offset;
    return {x,z,yaw,speed,turn,road:edge.road||'Local road'};
  }
  return {move,reset,startNear};
}
