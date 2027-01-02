// Fictional station offsets along the continuous simulation. Positive y is left.
const blend=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
export function rampOffset(s) {
  // Right edge of the 3-lane road is -5.85. The slip lane stays alongside
  // before the taper. Upstream the ramp peels away from the river bank.
  const bend=Math.max(0,(907-s)/53);
  return -7.75-25*bend*bend+4.25*blend((s-918)/42);
}
export function approachLane(){
  const path=[];
  for(let s=854;s<=960;s+=2)path.push([s-960,rampOffset(s)]);
  return path;
}

// Plan an open slot using relative motion of actual simulation actors.
// Latch the choice once per approach, never chase a new slot mid-manoeuvre.
export function slot(agents,ego){
  for(const gap of [32,48,18,64]){
    const seconds=Math.max(0,(960-ego.s%1056-gap)/Math.max(8,ego.v));
    if(agents.every(a=>a.d> -1.7 ||
      Math.abs(a.s-ego.s-gap+(a.v-ego.v)*seconds)>14))return gap;
  }
  return null;
}
const plans=new WeakMap();
export function mergeCar(sim,cars){
  const x=sim.ego.s%1056,base=sim.ego.s-x;
  if(x<760||x>=1040){plans.delete(sim);return;}
  let state=plans.get(sim);
  if(!state||state.base!==base){
    state={base,gap:slot(sim.agents,sim.ego),held:false,skip:false};
    plans.set(sim,state);
  }
  if(state.gap===null||state.skip)return;
  const cruise=sim.ego.v;
  // A slightly slower approach picks up speed beside the through lane.
  const extra=Math.max(0,920-state.gap-x);
  let s=x+state.gap+.001*extra*extra;
  if(s<854)return;
  const conflict=sim.agents.some(a=>a.d< -1.7 && Math.abs(a.s-base-s)<11);
  if(!state.held&&s>878&&s<918&&conflict)state.held=s;
  if(state.held){
    // Stop in the parallel lane and let the platoon go by.
    const remaining=918-state.held;
    s=918-remaining*Math.exp(-(s-state.held)/remaining);
  }
  let alpha=blend((s-854)/13)*blend((1040-x)/31);
  if(!state.held&&s>918&&conflict){
    // A late cut-in cancels a scripted car; never show overlapping bodies.
    state.skip=true;return;
  }
  const p=sim.toEgo(base+s,rampOffset(s)),q=sim.toEgo(base+s+4.6,rampOffset(s+4.6));
  if(alpha<.01||p.xf<=-14||cars.length>=16)return;
  const v=cruise*(1-.002*extra)*(state.held?Math.max(0,(918-s)/(918-state.held)):1);
  cars.push({id:"slip",sensorId:"slip",vehicleType:"car",xf:p.xf,yl:p.yl,
    streetYaw:Math.atan2(q.yl-p.yl,q.xf-p.xf),streetSteer:0,braking:state.held,
    opacity:alpha,vAbs:v,vRel:v-cruise,wheelSpeed:v,vyl:0,lead:0,leadBlend:0,bodyBlend:0});
}

// The exit starts with an auxiliary lane and a second branch. Both
// ribbons, the paint and the map use the same right-hand approach.
export const branchCentre=x=>-8.95-.0048*Math.max(0,x-590)**2;
export function exitLane(){
  return [[0,0],...Array.from({length:24},(_,i)=>{
    const d=12+4*i;
    return [d,branchCentre(590+d)];
  })];
}
const yellow={r:.98,g:.58,b:.03},mint={r:.04,g:.65,b:.31},pink={r:.97,g:.16,b:.42};
const concrete={r:.32,g:.34,b:.37},shade={r:.16,g:.17,b:.19};
export function highwayFrame(mesh,sim,count,cars,road){
  const x=sim?.ego.s%1056;
  mesh.mesh.visible=x>=300&&x<=700 || x>=760&&x<=983;
  if(!mesh.mesh.visible)return;
  const base=sim.ego.s-x,first=2*Math.floor(x/2)-24;
  const grey=road.surfaceColor,white=road.laneColor;
  for(let j=0;j<count;j++){
    const s=first+2*j,p=sim.toEgo(base+s,0);
    const sn=Math.sin(p.th),cs=Math.cos(p.th);
    const fade=blend((168-s+x)/40)*blend((s-x+24)/10);
    const vertex=(k,y,h,col,a)=>mesh.writeVert(k,p.xf-y*sn,p.yl+y*cs,h,col,a*fade);
    const strip=(i,y,w,h,col,a,h2=h)=>{
      const k=(i*count+j)*2;
      vertex(k,y+w,h,col,a);vertex(k+1,y-w,h2,col,a);
    };
    const coast=blend((s-450)/19)*blend((670-s)/20);
    strip(0,10,4.1,.01,grey,coast);
    strip(1,6.2,.05,.78,shade,coast,0);
    strip(2,6.42,.18,.78,concrete,coast);
    strip(3,6.65,.05,0,shade,coast,.78);
    strip(4,7.03,.07,.026,yellow,coast);
    strip(5,10.4,.072,.026,white,coast*(s%10<6?1:0));
    strip(6,13.82,.08,.026,white,coast);
    const growth=blend((s-484)/54), branch=branchCentre(s);
    const alpha=growth*blend((656-s)/22);
    const centre=-5.6+(branch+5.6)*growth;
    strip(7,centre,3.45*growth,.009,grey,alpha);
    strip(8,centre-3.22*growth,.079,.026,white,alpha);
    strip(9,centre,.078,.027,white,alpha*(s%10<6?1:0));
    strip(10,centre+1.58,.195,.03,mint,alpha*growth);
    strip(11,centre-1.58,.195,.03,pink,alpha*growth);
    const open=s>=905&&s<=958||s>=522&&s<=590;
    strip(13,-5.28,.095,.03,white,open&&s%10<6?1:0);
    strip(12,centre+3.22,.075,.026,white,alpha*blend((s-589)/11));
  }
  mesh.commit();
  if(road.lines?.col){
    for(const lane of [3,5])for(let j=0;j<count;j++){
      const station=x-road.lines.pos[6*(lane*count+j)+2];
      if(station>=904&&station<=959||station>=521&&station<=591){
        const k=8*(lane*count+j);
        road.lines.col[k+3]=road.lines.col[k+7]=0;
      }
    }
  }
  // Each oncoming car travels in station space, independent of ego speed.
  for(let i=0;i<7&&cars.length<16;i++){
    const s=666-((sim.time*(i%2?23:26)+i*31)%218);
    const d=s-x,alpha=blend((s-466)/18)*blend((655-s)/20)*blend((d+16)/12)*blend((137-d)/32);
    if(!(alpha>.01))continue;
    const side=i%2?8.72:12.12;
    const p=sim.toEgo(base+s,side),q=sim.toEgo(base+s-4.6,side);
    const speed=i%2?23:26;
    cars.push({id:'coast'+i,sensorId:'coast'+i,vehicleType:'car',xf:p.xf,yl:p.yl,
      streetYaw:Math.atan2(q.yl-p.yl,q.xf-p.xf),streetSteer:0,oncoming:true,
      vAbs:-speed,vRel:-speed-sim.ego.v,wheelSpeed:speed,vyl:0,opacity:alpha,lead:0,leadBlend:0,bodyBlend:0});
  }
}

export function onMotorway(station,left){
  const s=station%1056;
  if(station%3168>303&&station%3168<448&&left< -10&&left> -68)return true;
  return s>=441&&s<=675 && (left>0?left<16:left>branchCentre(s)-5);
}

// Ascend beside the outside of the deck. The final strip tapers into its edge.
export function loopRamp(){
  const path=[[-90,-20,.004],[-30,-20,.004],[-10,-20,.004],[0,-20,.004],[22,-20,.004]];
  for(let k=1;k<=36;k++){
    const a=k*Math.PI/24;
    path.push([22+21*Math.sin(a),-41+21*Math.cos(a),.004+.996*blend(k/36)]);
  }
  path.push([2,-33,1,.72],[3,-23,1,.04]);
  return path;
}
export function upperTraffic(sim,layer,cars,height){
  const station=sim.ego.s%3168;
  if(station<255||station>395||!layer?.placed?.visible||!layer.pose)return cars;
  const item=[...layer.meshes.keys()].find(o=>o.kind==='deck'&&!o.demoLoop&&o.raise===1&&o.way?.keys?.[0]==='west'+(Math.floor(sim.ego.s/3168)*3168+400));
  if(!item)return cars;
  const {x,y,course}=layer.pose,cs=Math.sin(course),sn=Math.cos(course);
  const [a,b,c,d]=item.way.points;
  const result=cars.slice();
  for(let i=0;i<6&&result.length<16;i++){
    const dir=i%2?1:-1;
    const at=dir*((sim.time*13+i*21)%126-63);
    const p=at< -30?a:at<30?b:c, q=at< -30?b:at<30?c:d;
    const t=(at-(p===a?-90:p===b?-30:30))/60;
    const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);
    const east=p[0]-x+dx*t+dir*dy*1.65/len;
    const north=p[1]-y+dy*t-dir*dx*1.65/len;
    const xf=cs*east+sn*north,yl=cs*north-sn*east;
    const opacity=blend((xf-16)/19)*blend((128-xf)/32)*blend((63-Math.abs(at))/12);
    if(!(opacity>.015))continue;
    result.push({id:'upper'+i,vehicleType:'car',xf,yl,deckY:height+.9,opacity,
      streetYaw:Math.atan2(dir*(cs*dy-sn*dx),dir*(cs*dx+sn*dy)),streetSteer:0,
      wheelSpeed:13,vAbs:13,vyl:0,vRel:0,lead:0,leadBlend:0,bodyBlend:0});
  }
  return result;
}
