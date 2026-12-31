// The display owns these labels. They never create, remove or move a radar target.
export const names = Object.freeze({
  car: "승용", suv: "SUV", van: "승합 추정", truck: "화물",
  heavy: "대형 화물 추정", bus: "버스", bike: "오토바이",
});

// Keep the radar range and its geometric match. A partial low-light
// crop can support presence without casting a default sedan vote.
export function uncertainNightCar(box,light) {
  if (!(light<45 && box.id===2 && box.type==="car")) return false;
  if (box.generic && box.score<.64) {
    const aspect=(box.r-box.x)/(box.b-box.y);
    if (aspect>2 || aspect<.75) return true;
  }
  const rear=box.rear;
  return !!(rear?.lamp && (rear.scores[2]>=.38 ||
    (box.score<.55 && !box.appearance)));
}

export function iou(a, b) {
  const shared = Math.max(0, Math.min(a.r,b.r) - Math.max(a.x,b.x)) *
    Math.max(0, Math.min(a.b,b.b) - Math.max(a.y,b.y));
  return shared / Math.max(1e-8, (a.r-a.x)*(a.b-a.y) + (b.r-b.x)*(b.b-b.y) - shared);
}

// YOLOX COCO ids and PaddleClas vehicle_attribute output indices 10..18.
// Reject bonnet reflections and uncertain crops instead of forcing a class.
export function classify(box, width, height) {
  const {id, score, x, y, r, b, attrs = []} = box;
  const w = (r-x)/width, h = (b-y)/height;
  if (!(score >= .42 && x >= 0 && y >= 0 && r <= width && b <= height &&
    y < .67*height && b > .36*height && b < .96*height && w > .04 && h > .046)) return null;
  if (id === 3) return score >= .48 ? "bike" : null;
  const p = Math.max(0, ...attrs), kind = attrs.indexOf(p);
  if (id === 5) return (score >= .65 || (kind === 6 && p >= .60)) ? "bus" : null;
  if (id === 7) {
    if (kind === 6 && p > .75) return null;
    if (kind === 2 && p > .65 && h < .58) return null;
    return score >= .67 || ([5,7].includes(kind) && p >= .78) ? "truck" : null;
  }
  if (id !== 2 || score < .55) return null;
  if (kind === 7 && p >= .89 && h > .36 && score < .76) return "truck";
  if (kind === 6 && p >= .85 || kind === 7 && p >= .8 || kind === 5 && p >= .80) return null;
  const clear = w >= .115 && x > width*.008 && r < width*.992 && h >= .13;
  if (clear && (kind === 2 || kind === 4) && p >= .95) return "van";
  if (clear && kind === 1 && p >= .82) return "suv";
  if ([1,2,4].includes(kind) && p >= .55) return null;
  return "car";
}

export function targetsAtFrame(cars) {
  return cars.filter(c => !c.marker && !c.rangeOnly && !c.fadingEstimate && c.opacity >= .35 &&
    c.xf >= 2 && c.xf <= 48 && Math.abs(c.yl) <= 8 && Number.isFinite(c.xf+c.yl))
    .map(({id,xf,yl}) => ({id,xf,yl}));
}

// Approximate narrow road-camera projection, calibrated on recorded 526 x 330 frames.
// A wide crop, clipped lorry or missing range cannot establish vehicle size.
function projectionCost(box,cx,cy,scale,width,height) {
  const dx=Math.abs((box.x+box.r)/2-cx)/(width*.017+Math.min((box.r-box.x)*.38,scale*.84));
  const dy=Math.abs(box.b-cy)/(height*.046+.42*scale);
  return dx*dx+dy*dy;
}

// Only skip the two crop networks if even the largest supported body and
// the loose re-association gate cannot match any current radar projection.
// Do not use the mutual-nearest filter here. Ambiguous boxes need review.
export function needsCrop(box,targets,width,height) {
  if (!Array.isArray(targets) || box.id===3) return true;
  return targets.some(car=>{
    const scale=width*.77/(car.xf+1.5);
    const cx=width*.51-car.yl*scale;
    if (!(cx>=0 && cx<=width && scale>0)) return false;
    const w=(box.r-box.x)/scale, h=(box.b-box.y)/scale;
    return w>=1.02 && w<=5.2 && h>=.66 && h<=5.1 &&
      projectionCost(box,cx,height*.445+1.40*scale,scale,width,height)<=1.85;
  });
}

export function associate(cars, boxes, width, height, allowPresence = false, maxCost = 1.28) {
  const ratio = width / height;
  if (!(ratio >= 1.48 && ratio <= 1.82 && width > 0)) return [];
  const focal = width*.77;
  const candidates = [];
  for (const car of cars) {
    const scale = focal/(car.xf + 1.5);
    const cx = width*.51 - car.yl*scale;
    const cy = height*.445 + 1.40*scale;
    if (cx < 0 || cx > width) continue;
    for (const box of boxes) {
      const typed = !!names[box.type];
      if (!typed && !(allowPresence && [2,3,5,7].includes(box.id) && box.score>=.30)) continue;
      const w = box.r-box.x, h = box.b-box.y;
      const mw = w/scale, mh = h/scale;
      const large = box.type === 'truck' || box.type === 'bus' || (!typed && [5,7].includes(box.id));
      const bike = box.type === 'bike' || (!typed && box.id===3);
      if (mw < (bike ? .35 : 1.02) || mw > (large ? 5.2 : bike ? 2.3 : 3.25) ||
          mh < .66 || mh > (large ? 5.1 : 2.85)) continue;
      const cost = projectionCost(box,cx,cy,scale,width,height) + (typed ? 0 : box.score<.42 ? .45 : .12);
      if (!(cost <= maxCost)) continue;
      const full = box.x > width*.01 && box.r < width*.99 && box.y > height*.01 && box.b < height*.92;
      const heavy = full && box.type === "truck" && car.xf <= 30 &&
        mw >= 2.18 && mw <= 3.35 && mh >= 3.05 && mh <= 4.45 && box.score >= .72;
      candidates.push({id:car.id, box, cost, type:heavy ? "heavy" : typed ? box.type : null});
    }
  }
  // Mutual nearest neighbour with a margin. A shared/ambiguous box is no evidence.
  return candidates.filter(a => !candidates.some(b => a !== b &&
    (a.id === b.id || a.box === b.box) && b.cost <= a.cost+.18));
}

export class TypeHistory {
  constructor() { this.records = new Map(); this.at = -Infinity; }
  clear() { this.records.clear(); this.at = -Infinity; }
  observe(matches, at, now) {
    if (!Number.isFinite(at) || at <= this.at || now < at || now-at > 700) return;
    this.at = at;
    for (const [id,e] of this.records) if (at-e.last > 900) this.records.delete(id);
    for (const {id,type} of matches) {
      if (!names[type]) continue;
      const entry = this.records.get(id) || {votes:0, seen:-Infinity};
      if (entry.last === at) continue;
      if (entry.candidate !== type) { entry.votes = 0; entry.candidate = type; }
      entry.votes++;
      entry.last = at;
      // For two similar silhouettes permit one contrary SUV/van vote in
      // five fresh, independent frames. Require the most recent pair to
      // agree and never let a single opposing vote switch the mesh.
      const similar = type === "suv" || type === "van";
      entry.recent = similar ? (entry.recent || []).filter(v=>at-v.at<=1800).slice(-4) : [];
      if (similar) entry.recent.push({at,type});
      const consensus = similar && entry.votes>=2 &&
        entry.recent.filter(v=>v.type===type).length>=4;
      const required = ["heavy","van","suv"].includes(type) ? 4 : 3;
      if (consensus || (entry.votes >= required && (!entry.value || entry.value === type || entry.votes >= 4))) {
        entry.value = type;
        entry.seen = at;
      }
      this.records.set(id,entry);
    }
  }
  forget(id) { this.records.delete(id); }
  confirmBody(id,type,at) {
    if (at!==this.at || !["car","van","suv"].includes(type)) return;
    const entry=this.records.get(id) || {votes:0};
    // Switching an established body needs a second independent consensus.
    if (entry.value && entry.value!==type && at-entry.seen<=1000 &&
        !(entry.proposal===type && at-entry.proposedAt>=140 && at-entry.proposedAt<=700)) {
      entry.proposal=type;
      entry.proposedAt=at;
      return;
    }
    // Older, contradictory single-frame votes must not instantly
    // overturn a newly confirmed body on the following observation.
    if (entry.candidate!==type) {
      entry.candidate=type;
      entry.votes=0;
      entry.recent=[];
    }
    entry.value=type;
    entry.seen=entry.last=at;
    entry.proposal=null;
    this.records.set(id,entry);
  }
  // Votes gathered over several seconds keep a lorry or bus through
  // missed frames. A size-confirmed heavy lorry is not downgraded.
  hold(id,type,at) {
    if (at!==this.at || !["truck","bus"].includes(type)) return;
    const entry=this.records.get(id) || {votes:0};
    if (entry.value!=="heavy" || at-entry.seen>1000) entry.value=type;
    entry.seen=entry.last=at;
    if (!["truck","bus","heavy"].includes(entry.candidate)) {
      entry.candidate=type;
      entry.votes=0;
    }
    entry.recent=[];
    entry.proposal=null;
    this.records.set(id,entry);
  }
  value(id, now) {
    const entry = this.records.get(id);
    return entry && now >= entry.seen && now-entry.seen <= 1000 ? entry.value : null;
  }
}
