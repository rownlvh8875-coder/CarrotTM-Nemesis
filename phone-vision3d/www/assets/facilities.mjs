
// Only attach roadside facilities to a known, single-level road node.
export function surfaceNode(net,key){
  const refs=net.nodes.get(key);
  return refs?.length && refs.every(({way})=>way.level===0 && !way.deck && !way.vague) && net.arms(key)<=2;
}

export function boothSite(net,key){
  if(!surfaceNode(net,key))return null;
  const {way,index}=net.nodes.get(key)[0],p=way.points;
  const a=p[index-1]??p[index],b=p[index+1]??p[index];
  const dx=b[0]-a[0],dy=b[1]-a[1];
  if(Math.hypot(dx,dy)*way.scale<1)return null;
  return {point:p[index],angle:Math.atan2(dx,dy),span:way.measured?Math.min(32,Math.max(4,way.width)):4.2};
}

export function boothShape(quad,item,scale){
  const c=Math.cos(item.angle)/scale,s=Math.sin(item.angle)/scale;
  const p=(x,z,h)=>[x*c-z*s,h,-x*s-z*c];
  function box(x,w,l,y,h,color){
    const ring=[[-w,-l],[w,-l],[w,l],[-w,l]];
    const face=v=>ring.map(([u,z])=>p(x+u,z,v));
    const a=face(y),b=face(h);
    quad(...b,color);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(a[i],a[j],b[j],b[i],color.map(v=>v*(i%2?.63:.84)));
    }
  }
  const r=item.span/2;
  for(const sign of [-1,1]){
    const x=sign*r;
    box(x,.36,2.6,0,.3,[.55,.56,.58]);
    box(x,.31,1.12,.3,1.1,[.82,.47,.06]);
    box(x,.29,1.09,1.1,2.1,[.06,.17,.23]);
    box(x,.35,1.17,2.1,2.25,[.59,.65,.68]);
    box(x,.17,.29,2.25,5.25,[.6,.64,.68]);
  }
  box(0,r+.37,3.2,5.0,5.15,[.24,.28,.31]);
  box(0,r+.45,3.32,5.15,5.82,[.035,.27,.45]);
  box(0,r+.5,3.4,5.82,5.98,[.74,.78,.81]);
  // Recessed soffit and two beams inside the roof footprint.
  quad(p(-r,-3,4.99),p(-r,3,4.99),p(r,3,4.99),p(r,-3,4.99),[.17,.21,.24]);
  for(const z of [-2.6,2.6])for(const d of [-1,1]){
    const f=z+.09*d;
    quad(p(-r+.15,f,4.78),p(r-.15,f,4.78),p(r-.15,f,5),p(-r+.15,f,5),[.38,.43,.46]);
  }
  // Fixed fascia on both approaches. No open/closed or lane-type lamps.
  for(const dir of [-1,1]){
    const face=(a,b,y,h,z,color)=>quad(p(dir*a,dir*z,y),p(dir*b,dir*z,y),
      p(dir*b,dir*z,h),p(dir*a,dir*z,h),color);
    face(-r-.35,r+.35,5.2,5.29,3.34,[.38,.66,.76]);
    face(-1,1,4.84,5.84,3.43,[.012,.11,.24]);
    for(const [x,y,w,h] of [[-.74,5.57,.65,.105],[-.47,5,.11,.6],
        [.09,5.57,.6,.105],[.09,5,.11,.66],[.09,5,.6,.11],
        [.58,5,.11,.35],[.39,5.27,.3,.1]])
      face(x,x+w,y,y+h,3.45,[.89,.93,.95]);
    for(const x of [-r,r]){
      face(x-.29,x+.29,.43,.59,1.14,[.19,.22,.26]);
      face(x-.28,x+.28,1.98,2.09,1.14,[.4,.55,.6]);
    }
  }
}

// A survey may split a single ramp at a change of attributes.
export function rampRun(net,first,scale){
  let {w,index,step}=first;
  const visited=new Set([w]),points=[w.points[index]],keys=[w.keys[index]];
  let length=0;
  while(length<75 && points.length<128){
    const next=w.points[index+step];
    if(!next)break;
    length+=Math.hypot(next[0]-points.at(-1)[0],next[1]-points.at(-1)[1])*scale;
    index+=step;
    points.push(next);
    const key=w.keys[index];
    keys.push(key);
    if(net.arms(key)!==2)break;
    if(w.points[index+step])continue;
    const joins=net.nodes.get(key).filter(n=>!visited.has(n.way));
    if(joins.length!==1 || visited.size>=10)break;
    const {way:v,index:i}=joins[0],dir=net.exits(v,i,false)[0];
    if(!v.link || v.structure || v.level!==0 || !dir ||
        (w.direction && v.direction && step*w.direction!==dir*v.direction) ||
        Math.cos(net.heading(w,index-step,step)-net.heading(v,i,dir))<.75)break;
    visited.add(v);w=v;index=i;step=dir;
  }
  return {w:{...first.w,points,keys},index:0,step:1};
}

// Interpolate a one-level change along the surveyed arc, never between
// two roads that only cross in projection.
export function stackProfile(net,way,path,scale){
  if(!way.link || way.level<2 || way.level>3)return path;
  const lower=i=>{
    const key=way.keys.at(i),other=net.nodes.get(key).filter(n=>n.way!==way);
    return net.arms(key)===2 && other.length===1 && other[0].way.deck &&
      other[0].way.level===way.level-1 && !other[0].way.vague;
  };
  const start=lower(0),end=lower(-1);
  if(!start && !end)return path;
  let length=0;
  const samples=[[...path[0],0]];
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],d=Math.hypot(b[0]-a[0],b[1]-a[1])*scale;
    const steps=Math.max(1,Math.min(32,Math.ceil(d/5)));
    for(let k=1;k<=steps;k++)samples.push([...a.map((v,j)=>v+(b[j]-v)*k/steps),length+d*k/steps]);
    length+=d;
  }
  const reach=Math.min(88,length/(start&&end?2:1));
  if(reach<32)return path;
  for(const p of samples){
    const t=Math.min(1,(start&&end?Math.min(p[4],length-p[4]):start?p[4]:length-p[4])/reach);
    p[4]=1-t*t*(3-2*t);
  }
  return samples;
}

export function accessPath(t){
  return t.highway==="service" && ["driveway","parking_aisle"].includes(t.service) &&
    t.area!=="yes" && !t.indoor && !t.covered && !t.tunnel && !t.bridge &&
    Number(t.layer??0)===0 && Number(t.level??0)===0;
}

export function parkingKind(tags){
  if(tags.building || tags.indoor || tags.covered==="yes" || tags.bridge || tags.tunnel ||
     Number(tags.layer??0)!==0 || Number(tags.level??0)!==0 ||
     (tags.parking && tags.parking!=="surface") || tags.location==="underground")return null;
  return tags.amenity==="parking_space"?"stall":tags.amenity==="parking"?"lot":null;
}

export function onAccess(item,x,y,scale){
  if(item.kind!=="access")return false;
  const p=item.rings[0],limit=item.width/2+.6/scale;
  for(let i=1;i<p.length;i++){
    const [a,b]=p[i-1],dx=p[i][0]-a,dy=p[i][1]-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(x-a-dx*t,y-b-dy*t)<limit)return true;
  }
  return false;
}
export function accessView(view,dt,speed,auto,inside){
  if(!auto || !Number.isFinite(speed) || speed<0)return view.access=0;
  const target=inside?Math.min(1,Math.max(0,(6-speed)/3)):0;
  view.access=(view.access||0)+(target-(view.access||0))*(1-Math.exp(-Math.min(.08,dt)*3));
  return view.access;
}

// Require recent, independent picture matches on an existing radar body.
// Never promote a stationary marker or persist an unobserved position.
export function restBody(car,e,now,speed){
  const o=car.observation;
  if(!o?.radar || o.lost || o.roadside || car.lead || car.leadBlend>0 || car.marker ||
      car.oncoming || car.rangeOnly || car.handoff || car.fadingEstimate ||
      !(speed>=0 && speed<5 && car.xf>1 && car.xf<24 && Math.abs(car.yl)>1.8 &&
        Math.abs(car.yl)<8 && Math.abs(car.vAbs)<.23 && Math.abs(o.vy)<.16 &&
        now>=o.last && now-o.last<140 && e?.streak>=3 && now>=e.at && now-e.at<450 &&
        e.at-e.namedAt<500 && ["car","suv","van","heavy"].includes(e.lastNamed)))return;
  const y=car.yl;
  if(!(now-e.restAt<120 && now>=e.restAt && Math.abs(y-e.restY)<.13))e.restY=y;
  e.restY=Math.max(y-.032,Math.min(e.restY,y+.032));
  e.restAt=now;
  car.yl=e.restY;
  car.bodyVy=0;
  car.wheelSpeed=0;
}

export function garageAhead(entrances,x,y,pose){
  if(!entrances?.length)return null;
  const s=Math.sin(pose.course),c=Math.cos(pose.course);
  let near=Infinity;
  for(const [a,b] of entrances){
    const dx=(a-x)*pose.scale,dy=(b-y)*pose.scale;
    const forward=dx*s+dy*c,side=dx*c-dy*s;
    if(forward>=-2 && forward<=32 && Math.abs(side)<3.6)near=Math.min(near,Math.max(0,forward));
  }
  return Number.isFinite(near)?near:null;
}
export function garageSignal(state,now,near,fixed,active){
  if(!active || now<state.last || now-state.last>1200){
    state.armed=state.missing=null;
  }
  state.last=now;
  if(!active)return false;
  if(fixed){
    state.missing=null;
    state.armed=near!=null && near<=12?now:null;
    return false;
  }
  if(state.armed==null || now-state.armed>4000)return false;
  state.missing??=now;
  if(now-state.missing<750)return false;
  state.armed=null;
  return true;
}

export function facilityVisible(kind,speed,distance,low){
  if(kind==="stall")return speed>=0 && speed<=7 && distance<=(low?24:38);
  if(kind==="lot" || kind==="access")return speed>=0 && speed<=12 && distance<=(low?56:80);
  return true;
}
