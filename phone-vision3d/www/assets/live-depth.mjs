
// A jump spanning a street should not drag an entire block across the car.
// Hold back map rendering until the new cluster agrees with its own motion.
export function relocation(previous,target,now,speed){
  if(previous && previous.source===target.source){
    const elapsed=(now-previous.since)/1000;
    const metres=Math.hypot(target.x-previous.x,target.y-previous.y)*target.scale;
    if(elapsed>=0 && elapsed<=1 && metres<=5+elapsed*Math.max(previous.speed,speed)*1.4){
      return elapsed>=.32 ? null : previous;
    }
  }
  return {x:target.x,y:target.y,since:now,source:target.source,speed};
}

// Use the existing lane hold deadline. No change to lane count or geometry.
export function lineOpacity(memory,index,until,now,dt){
  const held=Number.isFinite(until);
  const remaining=held?Math.max(0,Math.min(1,(until-now)/330)):1;
  const target=remaining*remaining*(3-2*remaining);
  const prior=memory[index]??1;
  const next=held || !(dt>0 && dt<.1) ? target : Math.min(1,prior+dt*6);
  memory[index]=next;
  return next;
}

// Project each registered ground-level side arm to the edge of the
// measured carriageway. Keep the original node for guidance and distance.
export function skewMouth(m,arms,half,sin,cos){
  if(!(half>=2 && half<=15 && m[1]>=3 && m[1]<=18))return m;
  for(const arm of arms){
    const side=arm[0]*cos-arm[1]*sin,forward=arm[0]*sin+arm[1]*cos;
    if(!(Math.abs(side)>=.64 && Math.abs(forward)<=.78))continue;
    const k=side<0?4:5;
    const shift=Math.max(-6,Math.min(6,half*forward/Math.abs(side)));
    const centre=m[0]+shift;
    const low=Math.min(centre-m[1],m[k]?.[0]??Infinity);
    const high=Math.max(centre+m[1],m[k]?.[1]??-Infinity);
    m[k]=[low,high];
  }
  return m;
}

// A car emerging from occlusion can occupy the same range cell but travel
// at a different speed. A brief slot change by itself is not a new car.
export function splitReturn(before,after,relink,returned,dt,dx,dy){
  if(!(before.radar && after.radar && !after.lost && dt>0 && dt<=.7))return false;
  const dv=Math.abs(after.vx-before.vx);
  if(relink && dv>6+8*dt)return true;
  return !!(returned || before.lost || before.estimateOnly) && dt>=.08 &&
    dv>3.8+7*dt && (dy>.4 || dx>.85);
}

// Linear interpolation of the height shader over a long rectangle can
// float above a crest. Bound the span between vertices to about 2 metres.
export function gradeSlices(metres){
  return Number.isFinite(metres)?Math.max(1,Math.min(12,Math.ceil(metres/2))):1;
}
