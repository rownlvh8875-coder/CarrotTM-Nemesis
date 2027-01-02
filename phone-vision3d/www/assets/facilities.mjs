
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
    box(x,.25,2,0,.3,[.55,.56,.58]);
    box(x,.17,.74,.3,1.1,[.82,.47,.06]);
    box(x,.16,.73,1.1,2.1,[.06,.17,.23]);
    box(x,.12,.25,2.1,5.25,[.6,.64,.68]);
  }
  box(0,r+.22,2.9,5.2,5.64,[.035,.27,.45]);
  box(0,r+.25,2.94,5.64,5.74,[.74,.78,.81]);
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
