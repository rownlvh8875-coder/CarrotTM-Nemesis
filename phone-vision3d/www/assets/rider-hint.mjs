// Someone on a motorcycle is often too faint for the detector's ordinary
// threshold. Where the radar already holds a target, the same faint answers
// for "person" and "motorcycle" are telling: on a car they are zero.
import {detectionLevels} from "./detector-layout.mjs";

/** The strongest person or two-wheeler score standing where each radar target stands. */
export function riderHints(raw, width, height, rows, targets, light=255) {
  if (!Array.isArray(targets)) return [];
  const spots = targets.filter(car => car.xf>=2.5 && car.xf<=16 && !car.weak && car.radar!==false).map(car => {
    const scale = width*.77/(car.xf+1.5);
    return {id:car.id, person:0, cycle:0, scale, middle:width*.51-car.yl*scale, foot:height*.445+1.55*scale};
  });
  if (!spots.length) return [];
  for (const {step,columns,lines,offset} of detectionLevels(rows)) {
    const size = step*width/416;
    let i = offset*85;
    for (let gy=0; gy<lines; gy++) for (let gx=0; gx<columns; gx++,i+=85) {
      if (!(raw[i+4]>=.02)) continue;
      const person = raw[i+4]*raw[i+5], cycle = raw[i+4]*Math.max(raw[i+6],raw[i+8]);
      if (!(Math.max(person,cycle)>=.02)) continue;
      const x = (gx+raw[i])*size, wide = Math.exp(raw[i+2])*size, foot = (gy+raw[i+1])*size+Math.exp(raw[i+3])*size/2;
      for (const s of spots) if (Math.abs(x-s.middle)<=.6*s.scale &&
          Math.abs(foot-s.foot)<=.6*s.scale && wide>=.3*s.scale && wide<=1.5*s.scale) {
        s.person = Math.max(s.person,person);
        s.cycle = Math.max(s.cycle,cycle);
      }
    }
  }
  // Tail lamps in the dark look faintly like a motorcycle; a real one is far clearer.
  const dark = light<45 ? .25 : 0;
  return spots.map(({id,person,cycle}) => ({id,person,cycle:Math.max(0,cycle-dark)}));
}

// Resolve anonymous worker slots against this job, never the latest traffic list.
export function trackHints(cars, hints) {
  const result=[];
  for (const hint of hints || []) {
    const car=Number.isInteger(hint.id) && cars[hint.id];
    if (car && !car.weak && car.radar!==false) result.push({...hint,id:car.id});
  }
  return result;
}
