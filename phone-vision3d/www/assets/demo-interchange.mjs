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
