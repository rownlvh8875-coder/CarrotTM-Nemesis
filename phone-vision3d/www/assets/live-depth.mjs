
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
