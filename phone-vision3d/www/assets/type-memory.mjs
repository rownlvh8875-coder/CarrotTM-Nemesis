// A vehicle does not change its kind. Every clear view of the same tracked
// vehicle adds to one running score, and the name stays while the track does.
const kinds = ["bus","car","suv","truck","van"];
const half = 6000;        // ms after which a view counts half
const enough = 1.6;       // views needed before a first name
const lead = .12, turn = .16;  // margin to take a name, and to change it
const second = .2;      // say of the older classifiers
const keep = 12000;       // ms a name lasts on a track without a new clear view
// Two-wheelers: ordinary vehicles stay below .01 on this score, riders above .05.
const cycleHalf = 3000, cycleViews = 2.5, cycleOn = .06, cycleOff = .025;

const say = .8;          // most the measured size can add
// Roof above the camera's horizon line, in metres: usual value and spread.
const roofs = {bus:[2.7,.9], car:[.11,.075], suv:[.34,.085], truck:[1.3,.6], van:[.66,.13]};

/** With the radar's distance a picture shows real metres. A roof tells a saloon from an SUV or a van. */
export function sizeScores(box, xf, width, height) {
  if (!(xf>=2 && xf<=14) || box.y<=height*.01) return null;
  const scale = width*.77/(xf+1.5), roof = (height*.445-box.y)/scale, wide = (box.r-box.x)/scale;
  if (!(wide>=1.45 && wide<=3.4 && roof>=-.25)) return null;
  const fit = kinds.map(kind => {
    const [usual,spread] = roofs[kind], off = (roof-usual)/spread;
    return Math.exp(-off*off/2)/spread;
  });
  // A small box-shaped city car is as tall as an SUV but clearly narrower.
  if (wide<1.83 && roof>.37 && roof<.54) { fit[1] += fit[2]; fit[2] *= .2; }
  const sum = fit.reduce((a,b) => a+b,0);
  if (!(sum>.05)) return null;
  // A nodding car shifts the horizon line, which matters more far away.
  const trust = say*Math.min(1,7/xf);
  return fit.map(v => v/sum*trust);
}

export class TypeMemory {
  constructor() { this.cars = new Map(); this.riders = new Map(); }
  clear() { this.cars.clear(); this.riders.clear(); }
  forget(id) { this.cars.delete(id); this.riders.delete(id); }

  /** How much of a bicycle or motorcycle the picture shows where the radar holds this target. */
  rider(id, cycle, at) {
    if (!(cycle>=0 && cycle<=1)) return;
    let e = this.riders.get(id);
    if (!e || at-e.at>2500) e={sum:0,n:0,at,on:false,hits:0};
    if (at<=e.at && e.n) return;
    const fade = Math.pow(.5,(at-e.at)/cycleHalf);
    e.hits = ((e.hits<<1) | Number(cycle>=.04)) & 7;
    e.sum = e.sum*fade+Math.min(.4,cycle);
    e.n = e.n*fade+1;
    e.at = at;
    const mean = e.sum/e.n;
    e.on = e.on ? mean>=cycleOff : e.n>=cycleViews && mean>=cycleOn && (e.hits & (e.hits-1))!==0;
    this.riders.set(id,e);
  }
  riding(id, now) {
    const e = this.riders.get(id);
    return Boolean(e?.on && now>=e.at && now-e.at<=2500);
  }

  /** The radar saw it but the camera found no vehicle there: a rider, a post, or a hidden car. */
  miss(id, at) {
    const e = this.cars.get(id) || {sum:[0,0,0,0,0],n:0,at,name:null,hits:0,misses:0};
    e.misses = Math.min(12,e.misses+1);
    e.hits = Math.max(0,e.hits-.25);
    this.cars.set(id,e);
  }

  /** One view: the five scores of the picture classifier. */
  add(id, box, width, at, size=null) {
    const look = box.look;
    if (look?.length!==5 || !look.every(Number.isFinite) || !(box.score>=.5) ||
        box.x<=width*.011 || box.r>=width*.989) return;
    const e = this.cars.get(id) || {sum:[0,0,0,0,0],n:0,at,name:null,hits:0,misses:0};
    if (at<=e.at && e.n) return;
    const fade = Math.pow(.5,(at-e.at)/half), weight = Math.min(1,(box.r-box.x)/width/.16);
    const old = box.generic ? -1 : kinds.indexOf(box.type);
    e.sum = e.sum.map((v,i) => v*fade+(look[i]+(i===old ? second : 0)+(size?.[i] ?? 0))*weight);
    e.hits = Math.min(12,e.hits+1);
    e.misses = Math.max(0,e.misses-.5);
    e.n = e.n*fade+weight;
    e.at = at;
    const order = [0,1,2,3,4].sort((a,b) => e.sum[b]-e.sum[a]), best = kinds[order[0]];
    const now = kinds.indexOf(e.name);
    if (e.n>=enough && best!==e.name) {
      const margin = (e.sum[order[0]]-e.sum[now<0 ? order[1] : now])/e.n;
      if (margin>=(now<0 ? lead : turn)) e.name = best;
    }
    this.cars.set(id,e);
  }

  value(id, now) {
    const e = this.cars.get(id);
    return e?.name && e.hits>=e.misses && now>=e.at && now-e.at<=keep ? e.name : null;
  }
}
