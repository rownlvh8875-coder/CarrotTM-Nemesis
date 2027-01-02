// Which mapped road is under the car, and which ones pass above or below it.
// Map heights are only an order (OSM layer), so a road is drawn overhead only
// when the car's own road is known. In doubt nothing is raised.
import { isMotorRoad, passageTags } from "./passage-tags.js";
import { roadWidth } from "./surface-roads.mjs";

export const deckHeight = 5.6;
const reachAhead = 600;
const catchRadius = 14;
const doubt = 8;
const minor = new Set(["service", "living_street", "residential", "unclassified"]);
const tagOf = p => key => p?.[key] ?? p?.tags?.[key];

export function roadLabel(values) {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const text = value.split(";").map(part => part.trim()).filter(Boolean).slice(0, 2).join(" · ");
    if (text && text.length <= 40 && !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(text)) return text;
  }
  return "";
}

// A bridge without a layer is over water or a road, but by how much is unknown.
export function elevatedRoad(p) {
  const get = tagOf(p), bridge = get("bridge");
  if (!isMotorRoad(get("highway")) || !bridge || bridge === "no" || passageTags(p) || get("area") === "yes") return null;
  if (["proposed", "construction", "abandoned"].includes(bridge)) return null;
  const layer = get("layer") == null ? 0 : Number(get("layer"));
  if (!Number.isInteger(layer) || layer < 0 || layer > 5) return null;
  return { layer, name: roadLabel([get("bridge:name:ko"), get("bridge:name"), get("name:ko"), get("name")]) };
}

// A traffic light registered in the map: that there is one, never its colour.
export function signalPoint(p) {
  const get = tagOf(p);
  return get("highway") === "traffic_signals" || get("highway") === "crossing" &&
    (get("crossing") === "traffic_signals" || get("crossing:signals") === "yes");
}

const arrows = new Set(["left", "through", "right", "slight_left", "slight_right", "sharp_left", "sharp_right", "reverse"]);
// Arrows painted on the lanes, left to right. Null unless every lane is understood.
export function laneArrows(value) {
  if (typeof value !== "string" || value.length > 160) return null;
  const lanes = value.split("|").map(lane => lane.split(";").map(v => v.trim()).filter(v => v && v !== "none"));
  if (lanes.length > 7 || lanes.some(lane => lane.some(v => !arrows.has(v) && !v.startsWith("merge_to_")))) return null;
  const result = lanes.map(lane => [...new Set(lane.filter(v => arrows.has(v)).map(v => v.replace(/^(slight|sharp)_/, "")))]);
  return result.some(lane => lane.length) ? result : null;
}

// Everything the guide needs from one mapped way. Null: not a road for cars.
export function roadWay(p) {
  const get = tagOf(p), kind = get("highway");
  if (!isMotorRoad(kind) || get("area") === "yes") return null;
  if (["parking_aisle", "driveway", "drive-through"].includes(get("service"))) return null;
  const deck = elevatedRoad(p), covered = passageTags(p);
  const under = !!covered && covered.kind !== "cutting";
  const layer = Number(get("layer") ?? 0) || 0;
  const oneway = String(get("oneway") ?? ""), lanes = Number(get("lanes"));
  return {
    kind, link: kind.endsWith("_link"), minor: minor.has(kind), deck: !!deck,
    level: under ? Math.min(-1, layer) : deck ? deck.layer : layer,
    // A bridge without a layer: the car can be on it, nothing can be said about its height.
    vague: !!deck && deck.layer === 0,
    structure: under ? covered.kind : deck ? "bridge" : null,
    name: deck?.name ?? (under ? covered.name : ""), width: roadWidth(p), measured: get("lanes") != null || get("width") != null,
    lanes: Number.isInteger(lanes) && lanes >= 1 && lanes <= 10 ? lanes : null,
    direction: oneway === "-1" ? -1 : ["yes", "1", "true"].includes(oneway) || kind === "motorway" ? 1 : 0,
    busLanes: busLayout(p),
    arrows: { "1": laneArrows(get("turn:lanes:forward") ?? (oneway && oneway !== "no" ? get("turn:lanes") : null)),
      "-1": laneArrows(get("turn:lanes:backward")) },
    routeRef: roadLabel([get("ref")]), targetRef:roadLabel([get("destination:ref")]),
    destination: roadLabel([get("destination:ko"), get("destination")]),
  };
}

export class RoadNet {
  constructor() { this.ways = []; this.structures = []; this.nodes = new Map(); this.signs = new Map(); this.signals = []; }
  add(way, points, keys) {
    if (this.ways.length >= 6000 || points.length < 2) return null;
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    Object.assign(way, { points, keys, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    this.ways.push(way);
    if (way.structure && !way.vague) this.structures.push(way);
    keys.forEach((key, index) => {
      const list = this.nodes.get(key);
      if (list) list.push({ way, index }); else this.nodes.set(key, [{ way, index }]);
    });
    return way;
  }
  // Travel directions leaving a node along a way: +1, -1.
  exits(way, index, legal = true) {
    const out = [];
    if (index < way.points.length - 1 && (!legal || way.direction >= 0)) out.push(1);
    if (index > 0 && (!legal || way.direction <= 0)) out.push(-1);
    return out;
  }
  heading(way, index, step) {
    const a = way.points[index], b = way.points[index + step];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  arms(key) {
    let count = 0;
    for (const { way, index } of this.nodes.get(key) ?? []) count += this.exits(way, index, false).length;
    return count;
  }
}

const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Measure both arms the same distance from the node, so a curved
// main road does not turn a right-hand slip road into a left exit.
function reach(way,i,step,metres,scale){
  const start=way.points[i];
  let a=start, length=0;
  for(let count=0;count<16;count++){
    const b=way.points[i+=step];
    if(!b) break;
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)*scale;
    if(d>0 && length+d>=metres){
      const t=(metres-length)/d;
      return [a[0]+dx*t-start[0],a[1]+dy*t-start[1],metres];
    }
    length+=d;
    a=b;
  }
  return [a[0]-start[0],a[1]-start[1],length];
}

function linkSide(way,index,step,branch,i,dir,scale){
  let a=reach(way,index,step,18,scale), b=reach(branch,i,dir,18,scale);
  const length=Math.min(a[2],b[2]);
  if(length<1)return null;
  if(a[2]>length)a=reach(way,index,step,length,scale);
  if(b[2]>length)b=reach(branch,i,dir,length,scale);
  const offset=(a[1]*b[0]-a[0]*b[1])*scale*scale/length;
  return Math.abs(offset)<.35 ? null : offset>0 ? "오른쪽" : "왼쪽";
}

function crossingSignal(net,here,point,scale){
  return net.signals.some(([x,y,key])=>{
    const metres=Math.hypot(x-point[0],y-point[1])*scale;
    if(metres>=32)return false;
    const connected=net.nodes.get(key);
    if(!connected)return metres<=14;
    return connected.some(({way,index})=>way.level===0 && !way.deck && !way.link &&
      here.some(arm=>arm.way===way && Math.abs(arm.index-index)<=6));
  });
}

function nearest(way, x, y) {
  let best = null;
  for (let i = 1; i < way.points.length; i++) {
    const [ax, ay] = way.points[i - 1], [bx, by] = way.points[i], dx = bx - ax, dy = by - ay;
    const length2 = dx * dx + dy * dy;
    if (!length2) continue;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2));
    const away = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (!best || away < best.away) best = { away, index: i - 1, t, heading: Math.atan2(dx, dy) };
  }
  return best;
}

export class RoadGuide {
  constructor() { this.reset(); }
  reset() { this.net = null; this.way = null; this.state = null; this.trail = []; this.modes = new Map(); }

  match(net, x, y, course, scale) {
    const reach = (catchRadius + 6) / scale, found = [];
    for (const way of net.ways) {
      const b = way.box;
      if (x < b[0] - reach || x > b[2] + reach || y < b[1] - reach || y > b[3] + reach) continue;
      const hit = nearest(way, x, y);
      if (!hit) continue;
      let away = Math.max(0, hit.away * scale - way.width / 2);
      if (away > catchRadius) continue;
      let step = 0, bend = Infinity;
      for (const s of way.direction ? [way.direction] : [1, -1]) {
        const angle = Math.abs(turn(course, hit.heading + (s < 0 ? Math.PI : 0)));
        if (angle < bend) { bend = angle; step = s; }
      }
      // The incoming segment wins distance ties at a vertex. Check the
      // outgoing tangent before rejecting a curved road at a level crossing.
      if (bend > .45) {
        const joint = hit.index + (step > 0 ? 1 : 0);
        const p = way.points[joint], next = way.points[joint + step];
        if (!next || bend > .8 || (next[0] === p[0] && next[1] === p[1])) continue;
        const gap = Math.hypot(p[0]-x,p[1]-y) * scale;
        if (gap > 9) continue;
        const heading = net.heading(way,joint,step);
        if (Math.abs(turn(hit.heading + (step < 0 ? Math.PI : 0),heading)) > .8) continue;
        bend = Math.abs(turn(course,heading));
        if (bend > .45) continue;
        away = Math.max(0,gap - way.width / 2);
        hit.index += step;
        hit.t = step > 0 ? 0 : 1;
        hit.away = gap / scale;
        hit.heading = step > 0 ? heading : turn(Math.PI,heading);
      }
      const known = way === this.way || this.state?.route.has(way);
      found.push({ way, step, hit, score: away + bend * 12 + (way.minor ? 3 : 0) - (known ? 3 : 0), raw: away + bend * 12 });
    }
    return found.sort((a, b) => a.score - b.score);
  }

  // Follow the road straight on. Stop where the map leaves the choice open.
  follow(net, start, x, y, scale) {
    const line = [[x, y]], route = new Map([[start.way, 0]]), events = [];
    let { way, step } = start, index = start.hit.index + (step > 0 ? 1 : 0), distance = 0, at = [x, y];
    let bridge = way.deck ? { name: way.name, entry: 0, end: null } : null;
    if (bridge) events.push({ type: "bridge", ...bridge, distance: 0, ref: bridge });
    for (let hop = 0; hop < 400 && distance < reachAhead; hop++) {
      const point = way.points[index];
      // Start the countdown on the matched centreline. A lateral GPS
      // offset is not extra travel towards a sign, junction or ramp.
      const back = way.points[index - step];
      if (hop===0 && Number.isFinite(start.hit.t)) {
        const remaining = step>0 ? 1-start.hit.t : start.hit.t;
        distance = remaining*Math.hypot(point[0]-back[0],point[1]-back[1])*scale;
      } else distance += Math.hypot(point[0]-at[0],point[1]-at[1])*scale;
      line.push(point);
      if(net.tolls?.has(way.keys[index]) && surfaceNode(net,way.keys[index]))
        events.push({type:"toll",distance,point});
      const sign=net.signs?.get(way.keys[index]);
      if(sign && way.level===0 && !way.deck && !way.vague && net.arms(way.keys[index])<=2 &&
          net.nodes.get(way.keys[index])?.every(node=>node.way.level===0 && !node.way.deck && !node.way.vague)){
        const panel=signReading(sign,step,way.direction);
        if(panel)events.push({type:"panel",distance,point,panel});
      }
      const heading = Math.atan2(point[0] - back[0], point[1] - back[1]);
      at = point;
      const here = net.nodes.get(way.keys[index]) ?? [];
      const last = step > 0 ? index === way.points.length - 1 : index === 0;
      const next = [];
      for (const { way: other, index: i } of here) {
        if (other === way) continue;
        for (const s of net.exits(other, i)) {
          const angle = turn(heading, net.heading(other, i, s));
          if (Math.abs(angle) < 1.05) next.push({ way: other, index: i, step: s, angle });
        }
        // The far end of a one-way link that joins this road.
        if (other.link && !way.link && other.direction && !net.exits(other, i).length) {
          const from=linkSide(way,index,-step,other,i,-other.direction,scale);
          if (from && /^(motorway|trunk)_link$/.test(other.kind))
            events.push({ type:"merge", distance, side:from==="오른쪽" ? "왼쪽" : "오른쪽" });
        }
      }
      let chosen = null;
      if (last) {
        const cost = n => Math.abs(n.angle) + (n.way.link !== way.link ? .3 : 0) + (n.way.minor && !way.minor ? .4 : 0);
        next.sort((a, b) => cost(a) - cost(b));
        chosen = next[0];
        if (chosen && (Math.abs(chosen.angle) > .7 || next[1] && cost(next[1]) - cost(chosen) < .12)) chosen = null;
      }
      for (const n of next) if (n !== chosen && n.way.link && !way.link && (last || n.way.direction)) {
        if(last && (!chosen || chosen.way.link)) continue;
        const side=last ? linkSide(chosen.way,chosen.index,chosen.step,n.way,n.index,n.step,scale)
                        : linkSide(way,index,step,n.way,n.index,n.step,scale);
        if (!side) continue;
        events.push({ type: "exit", distance, side, point, refText:n.way.targetRef, destination: n.way.destination,
          major: /^(motorway|trunk)_link$/.test(n.way.kind) || !!n.way.destination });
      }
      const crossing = here.some(({ way: o }) => o.level===way.level && !o.deck && o !== way && o !== chosen?.way && !o.link && !o.minor);
      if (crossing && !way.link && way.level === 0 && net.arms(way.keys[index]) >= 3 &&
          !events.some(e => e.type === "junction" && distance - e.distance < 45)) events.push({ type: "junction", distance,
          signal: crossingSignal(net,here,point,scale) });
      if (!last) { index += step; continue; }
      if (!chosen) break;
      if (bridge && !chosen.way.deck) { bridge.end = distance; bridge = null; }
      else if (!bridge && chosen.way.deck) {
        bridge = { name: chosen.way.name, entry: distance, end: null };
        events.push({ type: "bridge", name: bridge.name, distance, ref: bridge });
      }
      ({ way, step } = chosen);
      index = chosen.index + step;
      if (route.has(way)) break;
      route.set(way, distance);
    }
    return { line, route, events, length: distance };
  }

  update(net, x, y, course, scale) {
    if (net !== this.net) { this.net = net; this.way = null; this.trail = []; this.state = null; }
    this.modes.clear();
    const found = net ? this.match(net, x, y, course, scale) : [];
    let best = found[0], passed = null;
    // The last vertex belongs to both ways. Once the projection reaches
    // the end, release the prior level only for one continuous road.
    if (found.length>1) for(const candidate of found) {
      const {way,hit,step}=candidate;
      const end=step===1 ? hit.index===way.points.length-2 && hit.t===1 : hit.index===0 && hit.t===0;
      if(end){
        const key=step===1?way.keys.at(-1):way.keys[0];
        const joins=net.nodes.get(key);
        const other=joins?.length===2 && joins.find(node=>node.way!==way);
        if(other && other.way.level!==way.level && !way.vague && !other.way.vague &&
           way.level>=0 && other.way.level>=0){
          const next=found.find(c=>c.way===other.way && c.raw<=candidate.raw+1.5 &&
            (c.step===1 ? other.index===0 && c.hit.index===0 :
             other.index===c.way.points.length-1 && c.hit.index===other.index-1));
          if(next && (candidate===best || next===best) && Math.abs(turn(hit.heading+(step<0?Math.PI:0),
              next.hit.heading+(next.step<0?Math.PI:0)))<.35){
            passed=candidate;
            best=next;
            break;
          }
        }
      }
    }
    if (!best) { this.way = null; this.state = null; this.trail.length = 0; return null; }
    const ahead = this.follow(net, best, x, y, scale);
    // Another road at another height, just as near and in the same direction.
    // Do not re-enable a deck after only one scan at the edge of a stacked road.
    const uncertain = best.way.vague || found.some(other => other !== best && other !== passed && other.way.level !== best.way.level &&
      !ahead.route.has(other.way) && other.raw < best.raw + doubt);
    const unsure = uncertain || (this.state?.uncertain === true &&
      this.state.way === best.way && Math.hypot(x-this.state.x,y-this.state.y)*scale<25);
    if (this.way !== best.way) {
      // A match correction at an overpass is not a ramp. Only carry the
      // previous road at ego height if the network connects the two ways.
      if (this.way) {
        const joined = this.state.route.has(best.way) ||
          best.way.keys.some(key => net.nodes.get(key).some(node => node.way === this.way));
        if (joined) this.trail = [this.way, ...this.trail.filter(w => w !== best.way)].slice(0, 4);
        else this.trail.length = 0;
      }
      this.way = best.way;
    }
    this.state = { bus: best.way.busLanes?.[best.step], arrows: best.way.arrows[best.step], way: best.way, level: best.way.level, course, uncertain, unsure, ...ahead, x, y, scale };
    return this.state;
  }

  own(way) { return !!this.state && (this.state.route.has(way) || this.trail.includes(way)); }

  // "flat": at the car's own height, "over": above it, null: not shown.
  mode(way) {
    if (!way) return "flat";
    if (this.modes.has(way)) return this.modes.get(way);
    const result = this.decide(way);
    this.modes.set(way, result);
    return result;
  }

  decide(way) {
    const s = this.state;
    // Which of two stacked roads is mine is open: draw neither from the map.
    if (s?.unsure && way.deck && !way.vague) return null;
    if (this.own(way)) return "flat";
    if (!s) return way.level === 0 && !way.deck ? "flat" : null;
    if (s.unsure || s.level < 0) return way.level === 0 && !way.deck ? "flat" : null;
    if (way.vague) return null;
    if (way.level === s.level) return "flat";
    if (way.level < s.level) return null;
    // A ramp on the bridge ahead is one surface with it. Any other ramp that leaves this road rises by an unknown amount.
    const beside = [way.keys[0], way.keys.at(-1)].flatMap(key => this.net.nodes.get(key)).filter(({ way: other }) => other !== way && this.own(other));
    if (beside.length) return beside.every(({ way: other }) => way.deck && other.deck && other.level === way.level) ? "flat" : null;
    // Above and along this road: the same picture as the road itself.
    const line = s.line;
    for (let i = 1; i < way.points.length; i++) {
      const a = way.points[i - 1], b = way.points[i], h = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) * s.scale;
      for (let j = 1, far = 0; j < line.length && far < 260; j++) {
        const c = line[j - 1], d = line[j];
        far += Math.hypot(d[0] - c[0], d[1] - c[1]) * s.scale;
        if (Math.abs(Math.sin(turn(h, Math.atan2(d[0] - c[0], d[1] - c[1])))) > .42) continue;
        for (let k = 0, n = Math.max(1, Math.ceil(length / 12)); k <= n; k++) {
          const hit = nearest({ points: [c, d] }, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n);
          if (hit && hit.away * s.scale < (way.width + s.way.width) / 2 + 6) return null;
        }
      }
    }
    return "over";
  }

  // One short line about the road ahead. Null when the road is not certain.
  notice(speed = 0) {
    const s = this.state;
    if (!s || s.unsure || s.level < 0) return null;
    const metres = d => (d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.max(10, Math.round(d / 10) * 10) + " m");
    const reach = Math.min(reachAhead, Math.max(150, speed * 18));
    // The nearest one comes first.
    const limit = { toll: reach, exit: reach, merge: Math.min(300, reach), junction: Math.min(200, reach) };
    const next = s.events.filter(e => e.distance > 12 && e.distance <= (limit[e.type] ?? 0) && (e.type !== "exit" || e.major))
      .sort((a, b) => a.distance - b.distance)[0];
    if(next?.type==="toll")return {type:"toll",text:"요금소 "+metres(next.distance)};
    const [exit, merge, junction] = ["exit", "merge", "junction"].map(type => next?.type === type && next);
    if (exit) return { type: "exit", text: `${exit.side} 진출로 ${metres(exit.distance)}` + (exit.destination ? ` · ${exit.destination} 방면` : "") };
    if (merge) return { type: "merge", text: `${merge.side} 합류 ${metres(merge.distance)}` };
    if (junction) return { type: "junction", text: `${junction.signal ? "신호 " : ""}교차로 ${metres(junction.distance)}` };
    const on = s.events.find(e => e.type === "bridge" && e.distance <= 12);
    if (on?.name) return { type: "bridge", text: on.name + (on.ref.end > 20 ? ` · 끝까지 ${metres(on.ref.end)}` : "") };
    return null;
  }
}

// The mapped bridge, and up to 45 m of the road joined to each end, coming down.
import {surfaceNode,rampRun,stackProfile} from "./facilities.mjs";
export function deckPath(net, way, scale) {
  let points = way.points.map(p => [p[0], p[1], 1, 1]);
  for (const end of [0, way.points.length - 1]) {
    const inward = end ? -1 : 1, heading = net.heading(way, end, inward) + Math.PI;
    const joined = net.nodes.get(way.keys[end]).filter(({ way: w }) => w !== way);
    if (joined.some(({ way: w }) => w.level !== 0 || w.deck)) continue;
    const next = joined.flatMap(({ way: w, index }) => net.exits(w, index, false).map(step => ({ w, index, step })))
      .filter(n => Math.abs(turn(heading, net.heading(n.w, n.index, n.step))) < .6);
    if (next.length !== 1) continue;
    const start=next[0].w.link ? rampRun(net,next[0],scale) : next[0];
    const { w, step } = start, tail = [];
    let { index } = start, run = 0, at = way.points[end];
    // Follow just the unique arm up to the next junction. A short approach
    // must not leave the last cross-section suspended in the air.
    const reach = w.link || way.link ? 75 : 45;
    let lengthAhead=0;
    for (let i=index; w.points[i+step] && lengthAhead<reach; i+=step) {
      const a=w.points[i], b=w.points[i+step];
      lengthAhead += Math.hypot(b[0]-a[0],b[1]-a[1])*scale;
      if (net.arms(w.keys[i+step])>2) break;
    }
    const span=Math.min(reach,lengthAhead);
    if (span<5) continue;
    const ratio = w.measured && way.measured ? Math.max(.45,Math.min(1.5,w.width/way.width)) : 1;
    while (run < span-1e-6 && w.points[index + step]) {
      const to = w.points[index += step], length = Math.hypot(to[0] - at[0], to[1] - at[1]) * scale;
      if (!length) continue;
      const parts = Math.max(2, Math.ceil(length / 5));
      for (let k = 1; k <= parts && run < span-1e-6; k++) {
        const along = Math.min(k / parts, (span - run) / length + (k - 1) / parts);
        run = Math.min(span, run + length / parts);
        const f = Math.max(0, 1 - run / span), level=f*f*(3-2*f);
        tail.push([at[0] + (to[0] - at[0]) * along, at[1] + (to[1] - at[1]) * along, level, level+(1-level)*ratio]);
      }
      at = to;
    }
    points = end ? points.concat(tail) : tail.reverse().concat(points);
  }
  return stackProfile(net,way,points,scale);
}

export function deckSections(points, scale) {
  const sections = [];
  let section = [points[0]], length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], span = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale;
    const parts = Math.max(1, Math.ceil(span / 60));
    for (let k = 1; k <= parts; k++) {
      const end = a.map((v, j) => v + (b[j] - v) * k / parts);
      section.push(end);
      length += span / parts;
      if (length >= 110) { sections.push(section); section = [end]; length = 0; }
    }
  }
  if (section.length > 1) sections.push(section);
  return sections;
}

// A chunk boundary is not a turn. Use the same neighbour points and
// distance along the way for the last and first section at a seam.
export function connectedDeck(points,scale){
  const chunks=deckSections(points,scale);
  let metres=0;
  return chunks.map((path,i)=>{
    const part={path,prior:chunks[i-1]?.at(-2),next:chunks[i+1]?.[1],station:metres};
    for(let k=1;k<path.length;k++) metres+=Math.hypot(path[k][0]-path[k-1][0],path[k][1]-path[k-1][1])*scale;
    return part;
  });
}

// Lane widths are not a measure of the physical concrete curb.
export function railInset(halfWidth) {
  return Math.min(.14,.32/Math.max(1,halfWidth));
}

// Slab, underside, tapered parapets and explicitly mapped supports.
const beamProfile=[-1,-1,-1,-1,1,1,1,1,.74,.68,.47,.41,-.41,-.47,-.68,-.74];
export function deckGeometry(engine, item) {
  const path = item.rings[0], half = item.width / 2, rise = deckHeight * Math.min(3, item.raise);
  const vertices = [], colors = [], indices = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[i-1] ?? item.prior ?? path[i], b = path[i+1] ?? item.next ?? path[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
    const p = path[i], top = p[2] * (rise + .9 - (p[4]??0)*deckHeight), low = Math.max(0,top-.9);
    const lip = .8*Math.min(1, p[2]*6);
    const radius = half*(p[3] ?? 1);
    const inner = 1-railInset(radius*(item.way?.scale || 1));
    // Recess the underside into the original slab. Preserve its lowest
    // edge, ramp landing, cap height and all mapped pier attachments.
    const soffit = low + (top-low)*.46;
    for (const [side, y, tint] of [[-1, soffit, .57], [-1, top + lip, .92], [-inner, top + lip, 1.65], [-inner, top, .69],
      [inner, top, .69], [inner, top + lip, 1.65], [1, top + lip, .92], [1, soffit, .57],
      [.74,soffit,.21],[.68,low,.64],[.47,low,.55],[.41,soffit,.16],
      [-.41,soffit,.16],[-.47,low,.55],[-.68,low,.64],[-.74,soffit,.21]]) {
      vertices.push(p[0] + nx * radius * side - item.center[0], y, -(p[1] + ny * radius * side - item.center[1]));
      colors.push(tint, tint, tint);
    }
    if (i) for (let k = 0; k < 16; k++) {
      const q = (i - 1) * 16 + k, r = (i - 1) * 16 + (k + 1) % 16;
      indices.push(q, r, q + 16, r, r + 16, q + 16);
    }
  }
  // Only build bases and bearing caps on explicitly mapped supports.
  const profile = [[0,.87,.50],[.28,.87,.76],[.42,.74,.96],
    [rise-1.04,.74,1],[rise-.22,1.46,.58],[rise+.42,1.46,.38]];
  if (item.raise === 1 && !path.some(p=>p[4]>0)) for (const [x,y] of item.piers ?? []) {
    const base=vertices.length/3;
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4;
      for(const [h,width,shade] of profile){
        const radius=width/item.way.scale;
        vertices.push(x-item.center[0]+radius*Math.cos(a),h,item.center[1]-y+radius*Math.sin(a));
        // Dark underside of the cap and indirect light on the shaft.
        const occlusion=h>=rise-.22?.79:h>=rise-1.04?.88:1;
        const light=(.74+.22*Math.cos(a-.55)+.036*Math.cos(2*a))*shade*occlusion;
        colors.push(light,light,light);
      }
      const p=base+k*profile.length,q=base+(k+1)%8*profile.length;
      for(let i=0;i<profile.length-1;i++) indices.push(p+i,q+i,p+i+1,q+i,q+i+1,p+i+1);
    }
  }
  // Interpolate across the underside, leaving mapped piers outside the pattern.
  const section = new Float32Array(vertices.length/3);
  // Metres along the deck follow its bends. The other component masks
  // the underside (1), travelled surface (0) and surveyed supports (-1).
  const detail = new Float32Array(section.length*2);
  let station=item.station??0;
  for (let j=0;j<path.length;j++) {
    section.set(beamProfile,16*j);
    if(j) station+=Math.hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1])*(item.way?.scale || 1);
    for(let k=0;k<16;k++){
      const i=2*(16*j+k);
      detail[i]=station;
      detail[i+1]=k===0 || k>=7 ? 1 : 0;
    }
  }
  section.fill(1,path.length*16);
  const geometry = new engine.Geometry();
  for(let i=path.length*16;i<section.length;i++){
    detail[2*i]=vertices[3*i+1];
    detail[2*i+1]=-1;
  }
  geometry.setAttribute("deckDetail",new engine.Attribute(detail,2));
  geometry.setAttribute("beamSide",new engine.Attribute(section,1));
  geometry.setAttribute("position", new engine.Attribute(new Float32Array(vertices), 3));
  geometry.setAttribute("color", new engine.Attribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  return geometry;
}

// Places where at least three streets meet on the ground, to cover the kerb lines inside.
export function junctionPatches(net) {
  const patches = [];
  for (const [key, list] of net.nodes) {
    if (list.length < 2 && net.arms(key) < 3) continue;
    const street = list.filter(({ way }) => way.level === 0 && !way.deck);
    if (street.length !== list.length || net.arms(key) < 3) continue;
    // The widest street covers itself: the disc only has to reach across the next one.
    const width = street.map(({ way }) => way.width).sort((a, b) => b - a)[Math.min(1, street.length - 1)];
    const { way, index } = street[0];
    patches.push({ way, point: way.points[index], radius: Math.min(16, width * .455) });
  }
  return patches;
}

// A crossing marked as one point on a street: the street gives direction and extent.
export function crossingAcross(net, key, scale) {
  const list = net.nodes.get(key) ?? [];
  if (!list.length || list.length > 2 || !(scale > 0)) return null;
  const { way, index } = list[0];
  // A street may be split at a crossing. Only stitch matching surface segments
  // with two opposed arms, never a branch or a split between levels.
  if (list.length === 2) {
    if (list.some(({way:w,index:i}) => w.deck || w.level !== 0 || w.link ||
        w.kind !== way.kind || Math.abs(w.width-way.width) > .1 ||
        (i !== 0 && i !== w.points.length-1))) return null;
    const [px,py] = way.points[index];
    const arms = list.map(({way:w,index:i}) => {
      const [x,y] = w.points[i === 0 ? 1 : i-1];
      const len = Math.hypot(x-px,y-py);
      return [(x-px)/len,(y-py)/len];
    });
    const [[a,b],[c,d]] = arms;
    if (!(a*c+b*d < -.94)) return null;
    const radius = way.width / (2*scale*Math.hypot(a-c,b-d));
    const dx = (b-d)*radius, dy = (c-a)*radius;
    return [[px-dx,py-dy],[px+dx,py+dy]];
  }
  // As wide as the street is drawn, also where the map gives no number of lanes.
  if (way.level !== 0 || way.deck) return null;
  const a = way.points[Math.max(0, index - 1)], b = way.points[Math.min(way.points.length - 1, index + 1)];
  const [px,py]=way.points[index];
  let dx=b[0]-a[0],dy=b[1]-a[1];
  if(index>0 && index+1<way.points.length){
    // Use unit tangents so a long survey segment cannot skew the paint.
    const inX=px-a[0],inY=py-a[1],outX=b[0]-px,outY=b[1]-py;
    const u=Math.hypot(inX,inY),v=Math.hypot(outX,outY);
    if(!(u>0 && v>0 && inX*outX+inY*outY>.94*u*v))return null;
    dx=inX/u+outX/v; dy=inY/u+outY/v;
  }
  const length=Math.hypot(dx,dy);
  if(!(length>0))return null;
  const x=-dy/length*way.width/2/scale,y=dx/length*way.width/2/scale;
  return [[px - x, py - y], [px + x, py + y]];
}

// The map identifies the span; only measured road edges carry a low parapet.
export function ownSpan(state) {
  if (!state || state.unsure || !state.way?.deck || state.way.vague || state.level <= 0) return 0;
  const bridge = state.events.find(event => event.type === "bridge" && event.distance === 0);
  return Math.max(0,Math.min(120,bridge?.ref?.end ?? state.length ?? 0));
}
export function parapet(span,x,reliability) {
  const edge = Math.min(1,Math.max(0,(reliability-.5)*2));
  const end = Math.min(1,Math.max(0,(span-x)/7));
  return span>0 ? edge*end : 0;
}

// Do not generate regularly spaced supports. A mapped pier must fall inside
// one known full-height span, away from the taper and stacked alternatives.
export function assignPiers(items, points) {
  const decks=items.filter(d=>d.kind==="deck" && d.way.level>0);
  for(const [x,y] of points) {
    let owner;
    for(const d of decks) {
      if (Math.hypot(x-d.center[0],y-d.center[1])>d.radius+d.width/2) continue;
      const path=d.rings[0], hit=nearest({points:path},x,y);
      if (!hit || hit.away>d.width/2 || Math.min(path[hit.index][2],path[hit.index+1][2])<.999) continue;
      if (owner && owner.way!==d.way) {owner=null;break;}
      owner=d;
    }
    if(owner) (owner.piers ??= []).push([x,y]);
  }
}


// Use the matched corridor first. Distances for nearby roads are lateral
// context only, never a countdown to an entrance on the driver's road.
export function structureNotice(guide,speed) {
  const s=guide?.state;
  if (!s || s.unsure || s.level<0 || !s.route || !Number.isFinite(s.course)) return null;
  const kinds={bridge:"교량",tunnel:"터널",underpass:"지하차도"};
  const label=w=>roadLabel([w.name]) || kinds[w.structure];
  const metres=d=>Math.max(10,Math.round(d/10)*10)+" m";
  const reach=Math.max(180,Math.min(500,(speed||0)*18));
  for (const [way,d] of s.route) {
    if (d>reach) break;
    if (!way.structure || way.vague || d<12) continue;
    return {type:"structure",text:label(way)+" · 전방 "+metres(d)};
  }
  if (s.way.deck) {
    const active=s.events?.find(e=>e.type==="bridge" && e.distance===0);
    return active?.ref.end>20 ? {type:"bridge",text:"교량 · 끝까지 "+metres(active.ref.end)} : null;
  }
  if (!guide.net) return null;
  const sin=Math.sin(s.course),cos=Math.cos(s.course), radius=135/s.scale;
  let side=null,closest=135, over=null, ahead=180;
  let budget=2400;
  for (const w of guide.net.structures ?? guide.net.ways) {
    if (!w.structure || w.vague || guide.own(w)) continue;
    const [x,y,X,Y]=w.box;
    if(x>s.x+radius||X<s.x-radius||y>s.y+radius||Y<s.y-radius)continue;
    if((budget-=w.points.length)<0) break;
    const hit=nearest(w,s.x,s.y);
    if(!hit)continue;
    const a=w.points[hit.index],b=w.points[hit.index+1];
    const dx=(a[0]+hit.t*(b[0]-a[0])-s.x)*s.scale;
    const dy=(a[1]+hit.t*(b[1]-a[1])-s.y)*s.scale;
    const f=dx*sin+dy*cos,r=dx*cos-dy*sin,dist=hit.away*s.scale;
    if(w.deck && w.level>s.level && f>0 && f<160 && guide.mode(w)==="over"){
      let run=0;
      for(let j=1;j<s.line.length && run<ahead && budget>0;j++){
        const c=s.line[j-1], d=s.line[j], u=d[0]-c[0],v=d[1]-c[1],len=Math.hypot(u,v)*s.scale;
        for(let k=1;k<w.points.length && --budget>0;k++){
          const p=w.points[k-1], q=w.points[k], h=q[0]-p[0],g=q[1]-p[1],det=u*g-v*h;
          if(Math.abs(det)<1e-6)continue;
          const i=((p[0]-c[0])*g-(p[1]-c[1])*h)/det;
          const t=((p[0]-c[0])*v-(p[1]-c[1])*u)/det;
          const at=run+i*len;
          if(i>=0&&i<=1&&t>=0&&t<=1&&at>=15&&at<ahead) {
            ahead=at;
            over={type:"over",text:(roadLabel([w.name])||"고가도로")+" 아래 통과 · "+metres(at)};
          }
        }
        run+=len;
      }
    }
    if(f>=-5 && dist<closest && Math.abs(r)>Math.max(20,.65*dist) && w.name){
      closest=dist;
      side={type:"nearby",text:"주변 · "+(r>0?"오른쪽 ":"왼쪽 ")+label(w)};
    }
  }
  return over||side;
}


// A sign must be linked to the traversed way with a usable direction.
export function signReading(p,step,oneWay) {
  if(p["maxspeed:conditional"] || p["access:conditional"])return null;
  const direction=step===1?"forward":"backward";
  const tag=p["traffic_sign:"+direction] || ((p.direction===direction || !p.direction && oneWay===step) ? p.traffic_sign : null);
  if(typeof tag!=="string")return null;
  const speed=/^(?:maxspeed|KR:224)(?:\[([1-9]\d{0,2})\])?$/.exec(tag);
  if(speed){
    const v=Number(speed[1]??p.maxspeed);
    if(!(v>=10 && v<=130 && v%5===0) || p.maxspeed!=null && Number(p.maxspeed)!==v)return null;
    return {kind:"speed",text:String(v)};
  }
  const text=new Map([["KR:133","어린이 보호"],["KR:135","공사 주의"],["KR:132","횡단보도"],["KR:125","신호기 주의"],["signal_ahead","신호기 주의"],["KR:130","낙석 주의"]]).get(tag);
  return text?{kind:"warning",text}:null;
}

// Only explicit bus designation. No operating hours inferred from tags.
export function busLayout(p) {
  const get=tagOf(p), one=String(get("oneway"));
  if (get("bus:lanes:conditional") || get("bus:lanes:forward:conditional") ||
      get("bus:lanes:backward:conditional")) return null;
  const parse=(side,explicit)=>{
    const text=get("bus:lanes:"+side) ?? (explicit ? get("bus:lanes") : null);
    if(typeof text!=="string" || text.length>128)return null;
    const list=text.split("|").map(v=>v.trim());
    const count=Number(get("lanes:"+side) ?? (explicit ? get("lanes") : undefined));
    if(!list.includes("designated") || list.length>7 || count!==list.length ||
       list.some(v=>!["","yes","no","designated"].includes(v))) return null;
    return list.map(v=>v==="designated");
  };
  const forward=parse("forward",["yes","1","true"].includes(one)),back=parse("backward",one==="-1");
  return forward || back ? {1:forward,"-1":back} : null;
}
