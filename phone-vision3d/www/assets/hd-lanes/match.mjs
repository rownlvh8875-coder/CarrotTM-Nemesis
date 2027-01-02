import { laneMatchConfidence } from '../lane-estimator.js';

// NGII A2 directed lane links and B2 paint. All comparisons use vehicle
// coordinates in metres (+x forward, +y left) against unfiltered modelV2.
const first = 2, step = 2, last = 30, stations = 15;
const radians = Math.PI / 180;
const rotations = Array.from({ length: 33 }, (_, i) => {
  const angle = (i - 16) * 0.25 * radians;
  return { cos: Math.fround(Math.cos(angle)), sin: Math.fround(Math.sin(angle)) };
});

export function knownStyle(type) {
  const colour = Math.floor(type / 100), shape = type % 100;
  return colour >= 1 && colour <= 3 && [11, 12, 21, 22, 23, 24].includes(shape);
}

export function unavailable(status, error = NaN) {
  return { status, error, matched: false, marks: [] };
}

function cameraLine(line) {
  if (!line || !(line.prob >= 0.5 && line.prob <= 1)) return null;
  const { x, y } = line;
  if (!x || !y || x.length !== y.length || x.length < 2 || x.length > 512 || !(x[0] <= first && x.at(-1) >= last)) return null;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i]) || !Number.isFinite(y[i]) || (i && x[i] <= x[i - 1])) return null;
    if (i && x[i] > first && x[i - 1] < last && x[i] - x[i - 1] > 8) return null;
  }
  return line;
}

function at(line, station) {
  let lo = 0, hi = line.x.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (line.x[mid] < station) lo = mid;
    else hi = mid;
  }
  const frac = (station - line.x[lo]) / (line.x[hi] - line.x[lo]);
  return line.y[lo] + frac * (line.y[hi] - line.y[lo]);
}

function beside(left, right) {
  if (!left || !right) return false;
  for (let x = first; x <= last; x += step) {
    const width = at(left, x) - at(right, x);
    if (!(width >= 2.4 && width <= 5)) return false;
  }
  return true;
}

class Local {
  constructor({ lat, lon, heading }) {
    this.lat = lat * 1e7;
    this.lon = lon * 1e7;
    const phi = lat * radians;
    const w = Math.sqrt(1 - 0.00669437999014 * Math.sin(phi) ** 2);
    this.north = radians * 1e-7 * 6335439.32729 / w ** 3;
    this.east = radians * 1e-7 * 6378137 * Math.cos(phi) / w;
    this.cos = Math.cos(heading * radians);
    this.sin = Math.sin(heading * radians);
  }
  nearby(line, radius) {
    return (line.south - this.lat) * this.north <= radius && (this.lat - line.north) * this.north <= radius
      && (line.west - this.lon) * this.east <= radius && (this.lon - line.east) * this.east <= radius;
  }
  sample(line) {
    const px = new Float64Array(line.lat.length), py = new Float64Array(line.lat.length);
    const y = new Float32Array(stations).fill(NaN);
    let direction = 0;
    for (let p = 0; p < px.length; p++) {
      const n = (line.lat[p] - this.lat) * this.north, e = (line.lon[p] - this.lon) * this.east;
      px[p] = n * this.cos + e * this.sin;
      py[p] = n * this.sin - e * this.cos;
      if (!p || px[p - 1] === px[p]) continue;
      const a = Math.max(0, Math.ceil((Math.min(px[p], px[p - 1]) - first) / step));
      const b = Math.min(stations - 1, Math.floor((Math.max(px[p], px[p - 1]) - first) / step));
      const sign = Math.sign(px[p] - px[p - 1]);
      for (let i = a; i <= b; i++) {
        const t = (first + step * i - px[p - 1]) / (px[p] - px[p - 1]);
        const value = Math.fround(py[p - 1] + t * (py[p] - py[p - 1]));
        if (Math.abs(value) > 32) continue;
        if ((direction && direction !== sign) || Math.abs(y[i] - value) > 0.02) return null;
        y[i] = value;
        direction = sign;
      }
    }
    for (let i = 0; i < stations; i++) {
      if (!Number.isFinite(y[i]) || (i && Math.abs(y[i] - y[i - 1]) > step * 0.9)) return null;
    }
    for (let p = 0; p < px.length; p++) {
      if (px[p] <= first || px[p] >= last || Math.abs(py[p]) > 32) continue;
      const f = (px[p] - first) / step, i = Math.floor(f);
      const chord = y[i] + (f - i) * (y[i + 1] - y[i]);
      if (Math.abs(py[p] - chord) > 0.1) return null;
    }
    return { line, direction, y };
  }
}

function attach(lane, mark, side) {
  const sign = side === "left" ? 1 : -1;
  for (let i = 0; i < stations; i++) {
    const separation = (mark.y[i] - lane.center.y[i]) * sign;
    if (separation < 0.6 || separation > 3.5) return;
  }
  if (lane[side]) lane.conflict = true;
  lane[side] = mark;
}

function complete(lane) {
  return lane.left && lane.right && !lane.conflict && lane.left.y.every((v, i) => {
    const width = v - lane.right.y[i];
    return width >= 2.4 && width <= 5;
  });
}

function adjacent(lane, side, lanes) {
  const otherSide = side === "left" ? "right" : "left";
  const neighbor = lane.center.line[side], shared = lane[side];
  if (!neighbor || neighbor !== shared.line[side]) return null;
  return lanes.find(other => other.center.line.id === neighbor && complete(other)
    && other.center.line[otherSide] === lane.center.line.id && other[otherSide] === shared) || null;
}

function edge(lane, side) {
  return lane[side].line[side] === 0 && lane.center.line[side] === 0 && [501, 505].includes(lane[side].line.kind);
}

function laneNumber(lane) {
  const value = lane?.center.line.laneNo;
  return Number.isInteger(value) && value >= 1 && value <= 20 ? value : null;
}

function laneInfo(lane, lanes, road) {
  const number = laneNumber(lane);
  const mark = lane.left.line;
  const colour = Math.trunc(mark.type / 100);
  // B2 color refers to paint. In particular, white Kind 501 is not yellow.
  const yellow = colour === 1 && mark.kind === 501 && edge(lane, "left");
  const blue = colour === 3 && mark.kind === 504 && laneNumber(adjacent(lane, "left", lanes)) === 1;
  const anchor = yellow ? 1 : blue ? 2 : null;
  if (number && anchor && number !== anchor) return null;
  if (!number && !anchor) return null;
  return { current_lane: number ?? anchor, total_lanes: road?.total_lanes ?? null,
    leftBoundary: yellow ? "yellow" : blue ? "blue" : null };
}

// Only use LaneNo to disambiguate lanes from one fully linked carriageway.
// A graph with gaps, branches, bad numbering or an unobserved end is inconclusive.
function carriageway(lane, lanes) {
  if (!laneNumber(lane)) return null;
  let left = lane, right = lane;
  while (laneNumber(left) > 1) {
    const next = adjacent(left, "left", lanes);
    if (laneNumber(next) !== laneNumber(left) - 1) return null;
    left = next;
  }
  if (!edge(left, "left")) return null;
  while (!edge(right, "right")) {
    const next = adjacent(right, "right", lanes);
    if (laneNumber(next) !== laneNumber(right) + 1) return null;
    right = next;
  }
  return { id: left.center.line.id, total_lanes: laneNumber(right) };
}

function chooseAlias(candidates, hint, lanes) {
  if (!(hint?.confidence >= laneMatchConfidence) || !Number.isInteger(hint.current_lane)
      || !Number.isInteger(hint.total_lanes)) return null;
  const checked = candidates.map(({ lane, fit }) => ({ lane, fit, road: carriageway(lane, lanes) }));
  const road = checked[0].road;
  if (!road || road.total_lanes !== hint.total_lanes
      || checked.some(candidate => candidate.road?.id !== road.id || candidate.road.total_lanes !== road.total_lanes)) return null;
  const supported = checked.filter(candidate =>
    laneInfo(candidate.lane, lanes, candidate.road)?.current_lane === hint.current_lane);
  return supported.length === 1 && supported[0].fit.error <= 0.5 ? supported[0] : null;
}

// Compare vertices from both polylines, including camera peaks between survey
// stations. The midrange shift minimizes the largest signed residual for one yaw.
function residuals(camera, marks, { cos, sin }) {
  let low = Infinity, high = -Infinity;
  for (let m = 0; m < 4; m++) {
    const observed = camera[m], mark = marks[m];
    if (!observed || !mark) continue;
    let next = 1, prevX = 0, prevY = 0;
    for (let i = 0; i < stations; i++) {
      const x = first + step * i, y = mark.y[i];
      const rx = cos * x - sin * y, ry = sin * x + cos * y;
      while (next < observed.x.length && observed.x[next] < rx) {
        if (i) {
          const frac = (observed.x[next] - prevX) / (rx - prevX);
          const d = observed.y[next] - (prevY + frac * (ry - prevY));
          low = Math.min(low, d); high = Math.max(high, d);
        }
        next++;
      }
      if (rx < observed.x[0] || next === observed.x.length || observed.x[next] - observed.x[next - 1] > 8) return null;
      const frac = (rx - observed.x[next - 1]) / (observed.x[next] - observed.x[next - 1]);
      const d = observed.y[next - 1] + frac * (observed.y[next] - observed.y[next - 1]) - ry;
      low = Math.min(low, d); high = Math.max(high, d);
      prevX = rx; prevY = ry;
    }
  }
  return { low, high };
}

function solve(camera, marks) {
  let error = Infinity, aliasError = Infinity, shift = 0, rotation;
  for (const angle of rotations) {
    const limits = residuals(camera, marks, angle);
    if (!limits) continue;
    const { low, high } = limits, middle = (low + high) / 2;
    const near = Math.max(-1.8, Math.min(1.8, middle)), wide = Math.max(-4.5, Math.min(4.5, middle));
    const residual = Math.max(high - near, near - low);
    if (residual < error) {
      error = residual; shift = near; rotation = angle;
    }
    aliasError = Math.min(aliasError, Math.max(high - wide, wide - low));
  }
  return { marks, error, aliasError, rotation, shift };
}

function result(fit, lane, lanes, resolvedByLane) {
  const { cos, sin } = fit.rotation;
  const marks = [];
  fit.marks.forEach((profile, cameraLane) => {
    if (!profile) return;
    const x = new Float32Array(stations), y = new Float32Array(stations);
    for (let i = 0; i < stations; i++) {
      const station = first + step * i;
      x[i] = cos * station - sin * profile.y[i];
      y[i] = sin * station + cos * profile.y[i] + fit.shift;
    }
    marks.push({ type: profile.line.type, kind: profile.line.kind, cameraLane, reversed: profile.direction < 0, x, y });
  });
  return { status: "matched", matched: true, error: fit.error, marks,
    laneInfo: laneInfo(lane, lanes, carriageway(lane, lanes)), resolvedByLane };
}

export function fitHdLanes(tile, pose, rawLanes, hint) {
  if (!tile) return unavailable("no_tile");
  if (!pose || !(pose.lat > -90 && pose.lat < 90 && pose.lon >= -180 && pose.lon <= 180
    && pose.heading >= 0 && pose.heading < 360)) return unavailable("no_pose");
  const camera = Array.from({ length: 4 }, (_, i) => cameraLine(rawLanes?.[i]));
  if (!beside(camera[1], camera[2]) || !(at(camera[1], first) > 0.3 && at(camera[2], first) < -0.3)) return unavailable("no_vision");
  if (!beside(camera[0], camera[1])) camera[0] = null;
  if (!beside(camera[2], camera[3])) camera[3] = null;

  const local = new Local(pose);
  const lanes = [];
  for (const line of tile) {
    if (line.type || line.kind || !local.nearby(line, 15)) continue;
    const center = local.sample(line);
    if (!center || center.direction !== 1 || Math.abs(center.y[0]) > 12 || Math.abs(center.y[2] - center.y[0]) > 1.86) continue;
    if (lanes.length === 24) return unavailable("ambiguous");
    lanes.push({ center });
  }
  if (!lanes.length) return unavailable("no_link");
  for (const line of tile) {
    if (!knownStyle(line.type) || line.kind < 501 || line.kind > 506 || !local.nearby(line, 25)) continue;
    let mark;
    for (const lane of lanes) {
      const id = lane.center.line.id;
      if (line.right !== id && line.left !== id) continue;
      mark ??= local.sample(line);
      if (!mark) break;
      if (line.right === id) attach(lane, mark, "left");
      if (line.left === id) attach(lane, mark, "right");
    }
  }
  const center = (at(camera[1], first) + at(camera[2], first)) / 2;
  let hasPair = false, nearest = Infinity, winner, winnerLane, resolvedByLane = false;
  const plausible = [];
  for (const lane of lanes) {
    if (Math.abs(lane.center.y[0] - center) > 6 || !complete(lane)) continue;
    hasPair = true;
    if ((camera[0] && edge(lane, "left")) || (camera[3] && edge(lane, "right"))) continue;
    const marks = [adjacent(lane, "left", lanes)?.left, lane.left, lane.right, adjacent(lane, "right", lanes)?.right];
    const fit = solve(camera, marks);
    nearest = Math.min(nearest, fit.error);
    if (fit.aliasError <= 0.5) plausible.push({ lane, fit });
    if (fit.error <= 0.5) { winner = fit; winnerLane = lane; }
  }
  if (plausible.length > 1) {
    const selected = chooseAlias(plausible, hint, lanes);
    if (!selected) return unavailable("ambiguous");
    winner = selected.fit;
    winnerLane = selected.lane;
    resolvedByLane = true;
  }
  if (!winner) return unavailable(hasPair ? "mismatch" : "no_boundary", Number.isFinite(nearest) ? nearest : NaN);
  if (lanes.some(other => other !== winnerLane && Math.abs(other.center.y[0] - winnerLane.center.y[0]) < 1.2
    && Math.abs(other.center.y[2] - winnerLane.center.y[2]) < 1.2)) return unavailable("ambiguous");
  return result(winner, winnerLane, lanes, resolvedByLane);
}


// Fits are immutable per model frame. Re-evaluate camera evidence on each
// refresh, but preserve HdPaint's identity check for an unchanged subset.
const filteredPaint = new WeakMap();

// At mapped tapers, never let a map-only outer stripe cut across an
// opening. Leave the original camera rendering and estimator untouched.
export function branchPaint(hd, lines, guide, changing, speed=0) {
  const reach=Number.isFinite(speed) ? Math.max(40,Math.min(75,speed*2.5)) : 40;
  if (!hd?.matched) return hd;
  if (changing && hd.resolvedByLane) return null;
  if (!guide || guide.unsure) return hd;
  let left=false,right=false;
  for (const event of guide.events ?? []) {
    if (!['exit','merge'].includes(event.type) || !(event.distance>=0 && event.distance<=reach)) continue;
    if (event.side==="왼쪽") left=true;
    if (event.side==="오른쪽") right=true;
  }
  if(!left && !right) return hd;
  if(!(hd.error<=.35)) return null;
  const keep=mark=>{
    const i=mark.cameraLane;
    if(!(left && i===0 || right && i===3)) return true;
    const line=lines?.[i];
    if (!(line?.prob>=.7 && line.xf?.length>1 && line.yl?.length===line.xf.length)) return false;
    let j=1;
    for(let k=0;k<mark.x.length;k++) {
      const x=mark.x[k];
      while(j<line.xf.length-1 && line.xf[j]<x) j++;
      const a=line.xf[j-1], b=line.xf[j];
      if (!(x>=a && x<=b && b>a && b-a<=8)) return false;
      const y=line.yl[j-1]+(x-a)/(b-a)*(line.yl[j]-line.yl[j-1]);
      if(!(Math.abs(y-mark.y[k])<=.35)) return false;
    }
    return true;
  };
  let omit=0;
  for (const mark of hd.marks) if (!keep(mark)) omit |= 1 << mark.cameraLane;
  if (!omit) return hd;
  const cached=filteredPaint.get(hd);
  if (cached?.omit===omit) return cached.result;
  const marks=hd.marks.filter(mark=>!(omit & (1 << mark.cameraLane)));
  const result=marks.length ? {...hd,marks} : null;
  filteredPaint.set(hd,{omit,result});
  return result;
}
