// People and riders seen by the road camera. Display only: a faint figure at
// an estimated place, never a distance, a warning or an input to the car.
import {detectionLevels} from "./detector-layout.mjs";
import {iou} from "./vehicle-types.mjs";

const cameraHeight = 1.4, farthest = 40;

/** Detector output to people and riders, in picture pixels. */
export function collectUsers(raw, w, h, rows, light=255) {
  // In a dark car park the detector keeps seeing people in reflections and gaps.
  const least = light < 30 ? .66 : .35;
  const scale = w/416, found = {0:[],1:[],2:[]};
  for (const {step,columns,lines,offset} of detectionLevels(rows)) {
    let i = offset*85;
    for (let gy=0; gy<lines; gy++) for (let gx=0; gx<columns; gx++,i+=85) {
      if (!(raw[i+4] >= .30)) continue;
      let id = 0;
      for (let k=1; k<80; k++) if (raw[i+5+k] > raw[i+5+id]) id = k;
      const score = raw[i+4]*raw[i+5+id];
      // 0 person, 1 bicycle, 3 motorcycle, 2/5/7 larger vehicles.
      const group = id===0 ? 0 : id===1 || id===3 ? 1 : id===2 || id===5 || id===7 ? 2 : -1;
      if (group < 0 || score < .35) continue;
      const s = step*scale, cx = (gx+raw[i])*s, cy = (gy+raw[i+1])*s;
      const hw = Math.exp(raw[i+2])*s/2, hh = Math.exp(raw[i+3])*s/2;
      found[group].push({...(id===3 && score>=Math.max(.55,least)?{motor:true}:{}),score,x:Math.max(0,cx-hw),y:Math.max(0,cy-hh),r:Math.min(w,cx+hw),b:Math.min(h,cy+hh)});
    }
  }
  const [people,bikes,vehicles] = [0,1,2].map(group => {
    const keep = [];
    for (const box of found[group].sort((a,b) => b.score-a.score))
      if (keep.length < 16 && !keep.some(other => iou(other,box) > .45)) keep.push(box);
    return keep;
  });
  const out = [], ridden = new Set();
  for (const p of people) {
    const area = (p.r-p.x)*(p.b-p.y);
    const covered = v => Math.max(0,Math.min(p.r,v.r)-Math.max(p.x,v.x))*Math.max(0,Math.min(p.b,v.b)-Math.max(p.y,v.y));
    // Someone sitting in a vehicle: inside its outline, with no feet on the road.
    if (vehicles.some(v => covered(v) > area*.7 && p.b < v.b-(v.b-v.y)*.08)) continue;
    const middle = (p.x+p.r)/2;
    const bike = bikes.find(v => !ridden.has(v) && middle > v.x-(v.r-v.x)*.15 && middle < v.r+(v.r-v.x)*.15 &&
      p.b > v.y && p.b < v.b+(v.b-v.y)*.25 && p.y < v.y);
    if (bike) ridden.add(bike);
    if (Math.max(p.score,bike?.score || 0) < least) continue;
    out.push(bike ? {kind:"bike",...(bike.motor?{motor:true}:{}),score:Math.max(p.score,bike.score),
      x:Math.min(p.x,bike.x),y:Math.min(p.y,bike.y),r:Math.max(p.r,bike.r),b:Math.max(p.b,bike.b)} : {kind:"person",...p});
  }
  return out;
}

/** The same projection as the radar match uses, read backwards from the foot of the box. */
export function placeUser(box, w, h, horizon=0) {
  const drop = box.b-h*(.445+horizon);
  if (!(drop > 0) || box.b > h*.97 || box.x < 1 || box.r > w-1) return null;
  const scale = drop/cameraHeight, xf = .77*w/scale-1.5;
  const yl = (w*.51-(box.x+box.r)/2)/scale, tall = (box.b-box.y)/scale;
  // A foot hidden behind a car or a bent road gives an impossible height.
  if (xf < 2 || xf > farthest || Math.abs(yl) > 10 || tall < .95 || tall > 2.4) return null;
  return {xf,yl};
}

/** Cars at a distance known from the radar show how far the camera is tilted. */
export class HorizonTrim {
  constructor() { this.clear(); }
  clear() { this.samples = []; this.value = 0; this.lastPair = -Infinity; }
  recent(at) {
    if(!Number.isFinite(at) || at<this.lastPair || at-this.lastPair>1200) this.clear();
    if(this.samples.length<5) return 0;
    let support=0;
    for(const v of this.samples) if(Math.abs(v-this.value)<.012) support++;
    if(support<this.samples.length*.7) return 0;
    return Math.max(-.03,Math.min(.03,this.value));
  }
  observe(pairs, w, h, at) {
    if(Number.isFinite(at)) this.recent(at);
    for (const {xf,box} of pairs) {
      if (!(xf >= 8 && xf <= 40)) continue;
      const off = (box.b-1.4*.77*w/(xf+1.5))/h-.445;
      if (!(Math.abs(off) < .046)) continue;
      if(Number.isFinite(at)) this.lastPair=at;
      this.samples.push(off);
      if (this.samples.length > 21) this.samples.shift();
    }
    if (this.samples.length >= 5) this.value = this.samples.slice().sort((a,b) => a-b)[this.samples.length>>1];
  }
}

export class RoadUsers {
  constructor() { this.count = 0; this.clear(); }
  clear() { this.tracks = []; this.last = -Infinity;
    this.times ??= new Float64Array(512);
    this.rates ??= new Float64Array(512);
    this.head=0; this.used=0; }

  // Gyro is positive to the right; the camera's left axis moves the
  // opposite way. Integrate over capture times, not worker completion.
  delta(from,to) {
    if (!(to>from && to-from<=500)) return NaN;
    let end=to, angle=0;
    for(let i=1;i<=this.used;i++){
      const index=(this.head-i)&511;
      const at=this.times[index], rate=this.rates[index];
      if(at>end) continue;
      if(end-at>100 || !(Math.abs(rate)<=.18)) return NaN;
      angle+=rate*(end-Math.max(at,from))*.001;
      if(at<=from) return angle;
      end=at;
    }
    return NaN;
  }

  observe(boxes, w, h, at, now, speed, horizon=0) {
    if (!(at > this.last) || !(now-at >= 0 && now-at <= 700)) return;
    if (at-this.last > 1200) this.tracks = [];
    this.last = at;
    const seen = boxes.map(box => ({box,place:placeUser(box,w,h,horizon)})).filter(s => s.place);
    const pairs = [];
    for (const track of this.tracks) {
      // The second sighting decides: standing by the road, or moving along with the car.
      for (const v of track.hits === 1 && speed > 4 ? [0,speed] : [track.v]) for (const s of seen) {
        const x = track.xf+(v-speed)*(at-track.at)/1000;
        const dx = Math.abs(s.place.xf-x)/Math.max(2.5,x*.2), dy = Math.abs(s.place.yl-track.yl)/1.5;
        if (track.kind === s.box.kind || track.hits < 3) if (dx < 1 && dy < 1) pairs.push({track,s,v,
          cost:dx+dy+(v && track.hits === 1 ? .4 : 0)});
      }
    }
    const taken = new Set();
    for (const {track,s,v} of pairs.sort((a,b) => a.cost-b.cost)) {
      if (taken.has(track) || taken.has(s)) continue;
      taken.add(track).add(s);
      const dt = (at-track.at)/1000, x = track.xf+(v-speed)*dt, off = s.place.xf-x;
      const yaw=this.delta(track.at,at);
      const drift=yaw*(track.xf+s.place.xf)*.5;
      const step=(s.place.yl-track.rawY-drift)/dt;
      const valid=dt>=.08 && at-track.at<=450 && now-at<=450 && Math.abs(off)<1.6 &&
        speed>=.3 && speed<=12 && Math.abs(step)>=.55 && Math.abs(step)<=3.5;
      track.streak=valid ? (step*track.step>0 ? track.streak+1 : 1) : 0;
      track.step=valid ? (track.streak>1 ? track.step*.5+step*.5 : step) : 0;
      track.rawY=s.place.yl;
      if(Number.isFinite(drift) && Math.abs(drift)<1.4) track.yl+=drift;
      track.xf = x+off*.45;
      track.yl += (s.place.yl-track.yl)*.5;
      track.v = Math.max(-9,Math.min(25,v+off*.12/Math.max(.1,dt)));
      track.kind = s.box.kind;
      const recent=at-track.seen<600;
      track.motorVotes=s.box.motor ? (recent?track.motorVotes:0)+1 : 0;
      track.motor=track.motorVotes>=3 || (recent && track.motor && track.lastMotor && !s.box.motor);
      track.lastMotor=!!s.box.motor;
      track.at = track.seen = at;
      track.hits++;
    }
    // Until it is confirmed, one miss starts the count again.
    this.tracks = this.tracks.filter(t => taken.has(t) || (t.shown && at-t.seen < 1200));
    for (const s of seen) if (!taken.has(s) && s.box.score >= .45 && this.tracks.length < 12)
      this.tracks.push({id:++this.count,kind:s.box.kind,motorVotes:s.box.motor?1:0,...s.place,rawY:s.place.yl,v:0,at,seen:at,hits:1,shown:false,opacity:0,drawn:now});
  }

  /** Where they are now. Between pictures the own car's movement carries them on. */
  sample(now, speed, cars, yaw=NaN) {
    // Keep the same 1.3 seconds without allocating and shifting on every frame.
    if(!this.used || now>this.times[(this.head-1)&511]){
      this.times[this.head]=now;
      this.rates[this.head]=yaw;
      this.head=(this.head+1)&511;
      this.used=Math.min(512,this.used+1);
    }
    while(this.used && now-this.times[(this.head-this.used)&511]>1300)this.used--;
    const out = [];
    for (const t of this.tracks) {
      if (t.hits >= 3) t.shown = true;
      const age = now-t.seen, dt = Math.max(0,Math.min(100,now-t.drawn))/1000;
      t.drawn = now;
      const goal = t.shown && age < 700 ? .8 : 0;
      t.opacity += Math.max(-dt/.35,Math.min(dt/.12,goal-t.opacity));
      const x = t.xf+(t.v-speed)*(now-t.at)/1000;
      // The correction of a new picture is spread out instead of jumping.
      t.x = t.x === undefined || Math.abs(x-t.x) > 6 ? x : t.x-(speed-t.v)*dt+(x-t.x+(speed-t.v)*dt)*Math.min(1,dt*7);
      const before = t.y ?? t.yl;
      t.y = t.y === undefined ? t.yl : t.y+(t.yl-t.y)*Math.min(1,dt*7);
      // While moving require three successive, consistent lateral measurements.
      const calm = Math.min(1,dt/.8);
      t.pace = (t.pace ?? 0)+(t.v-(t.pace ?? 0))*calm;
      t.side = Math.abs(speed) < .3 ? (t.side ?? 0)+((dt > 0 ? (t.y-before)/dt : 0)-(t.side ?? 0))*calm :
        t.streak>=3 && age<=450 && speed<=12 && Math.abs(yaw)<=.18 ? t.step : 0;
      const clear = t.hits >= 5, least = t.moving ? .5 : .8;
      const along = clear && Math.abs(t.pace) > least ? t.pace : 0, side = clear && Math.abs(t.side) > least ? t.side : 0;
      t.moving = along !== 0 || side !== 0;
      if (age >= 1150 || t.opacity < .02 || t.x < .5) continue;
      // Separate entry/release bounds stop one noisy car edge from
      // repeatedly revealing a person. Do not prolong a stale observation.
      const margin=t.covered?.18:0;
      t.covered=cars.some(c=>c.opacity>(t.covered?.15:.2) &&
        Math.abs(c.xf-t.x)<2.5+t.x*.1+margin && Math.abs(c.yl-t.y)<1.2+margin);
      if(t.covered){t.reveal=0;continue;}
      t.reveal=Math.min(1,(t.reveal??1)+dt/.13);
      // Nobody walks this fast: a rider whose vehicle was not recognised.
      const riding = t.kind === "bike" ||
        (t.hits>=5 && t.v>Math.max(4,speed*.5)*(t.riding?.86:1));
      t.riding=riding;
      out.push({id:t.id,...(riding && t.motor?{motor:true}:{}),kind:riding ? "bike" : "person",xf:t.x,yl:t.y,opacity:t.opacity*t.reveal,along:age<700?along:0,side:age<700?side:0});
    }
    return out;
  }
}
