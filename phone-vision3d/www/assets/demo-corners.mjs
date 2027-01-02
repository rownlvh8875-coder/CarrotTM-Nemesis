// The first kilometre retains the familiar structure tour. Subsequent
// kilometres share the same frame and add a city block and a rotary.
export const lapLength=1056;
export const lapType=s=>Math.floor(s/lapLength)%3;
const pi=Math.PI;
const blend=x=>x<=0?0:x>=1?1:(1-Math.cos(pi*x))/2;
const city=[
  [196,244,pi/2],[303,351,-pi/2],
  [425,500,.31],[500,595,-.62],[595,681,.31],
  [681,824,.16],[824,965,-.16],
];
const rotary=[
  [205,266,-pi/3],[266,334,2*pi/3],[334,395,-pi/3],
];
// A short constant-curvature core keeps the tyres tangent to the circle.
function sweep(x,start,end,angle,derivative){
  const t=x-start,d=end-start;
  if(t<=0)return 0;
  if(t>=d)return derivative?0:angle;
  const edge=Math.min(10,d/4), scale=angle/(d-edge);
  if(derivative)return scale*Math.min(1,t/edge,(d-t)/edge);
  return t<edge ? scale*t*t/(2*edge) : d-t<edge ?
    angle-scale*(d-t)*(d-t)/(2*edge) : scale*(t-edge/2);
}
export function demoBend(s,derivative=false){
  const lap=lapType(s);
  if(lap!==1&&lap!==2)return 0;
  const x=s%lapLength, turns=lap===1?city:rotary;
  let result=0;
  for(const turn of turns)result+=sweep(x,turn[0],turn[1],turn[2],derivative);
  return result;
}
// Take the car from the inside lane to the curb between the two junctions.
// Integrating sin(yaw) over this segment moves it exactly two lane widths.
const weave=39;
export function cityShift(x){
  const t=Math.min(1,Math.max(0,(x-244)/weave));
  return -3.5+7*(t-Math.sin(2*pi*t)/(2*pi));
}
export function cityYaw(s,derivative=false){
  const x=s%lapLength;
  if(lapType(s)!==1||x<=244||x>=283)return 0;
  const a=2*pi*(x-244)/weave;
  const v=7/weave*(1-Math.cos(a));
  return derivative ? -14*pi/(weave*weave)*Math.sin(a)/Math.sqrt(1-v*v) : -Math.asin(v);
}
export function demoPace(s){
  const lap=lapType(s);
  if(lap!==1&&lap!==2)return 100/3.6;
  const x=s%lapLength;
  const out=lap===1?361:397;
  const cruise=100/3.6;
  if(lap===2 && x>=397)return 7-2.8*blend((x-397)/60)+(cruise-4.2)*blend((x-578)/240);
  const v=cruise-(cruise-7)*blend((x-3)/172)+(cruise-7)*blend((x-out)/282);
  return lap===1?Math.min(v,cruise-(cruise-18)*blend((x-396)/78)*(1-blend((x-614)/110))):v;
}
export function demoBlink(s){
  if(lapType(s)!==1)return 0;
  const x=s%lapLength;
  return x>=161&&x<=245 ? 1 : x>=268&&x<=352 ? 2 : 0;
}

const maneuvers=[
  [],
  [[190,250,"left","좌회전"],[297,357,"right","우회전"]],
  [[205,395,"round","회전교차로"]]
];
export function demoTurn(s){
  const x=s%lapLength;
  for(const [start,end,arrow,name] of maneuvers[lapType(s)]??[]){
    if(x>=end)continue;
    const m=start-x;
    const text=m>0 ? name+" "+Math.max(10,Math.round(m/10)*10)+" m" :
      name+(arrow==="round"?" 통과 중":" 중");
    return {arrow,text,toward:"",near:m<=60};
  }
  return null;
}

// The crosswalk is on the outgoing arm of the demo city block, ten
// metres past the stop. Keep this clock local to the synthetic source.
export class DemoCrossing{
  reset(){this.at=null;this.elapsed=0;this.waiting=false;}
  constructor(){this.reset();}
  limit(s,dt){
    const x=s%lapLength;
    if(lapType(s)!==1||x<252||x>358){
      if(this.at!==null)this.reset();
      return Infinity;
    }
    if(this.at===null)this.at=s-x+283;
    const brake=1.65, gap=Math.max(0,this.at-s);
    // Discrete stopping distance for steps of dt, using the new speed.
    if(this.elapsed>0 || gap<=.25*brake*dt*dt)this.elapsed+=dt;
    this.waiting=this.elapsed>0 && this.elapsed<10;
    if(this.elapsed>=10)return Infinity;
    const halfStep=brake*dt*.5;
    return this.waiting?0:Math.sqrt(2*brake*gap+halfStep*halfStep)-halfStep;
  }
  pathEnd(s){
    return this.at===null||this.elapsed>=10?Infinity:Math.max(0,this.at-s)+5;
  }
  pedestrian(){
    if(!this.waiting)return null;
    const t=this.elapsed;
    return {id:12,kind:"person",along:0,side:1.5,
      yl:1.95*t-2.75,opacity:.8*Math.min(1,t*2,(10-t)*2)};
  }
}
