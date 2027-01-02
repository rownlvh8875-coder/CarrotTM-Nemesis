import {skewMouth} from "./live-depth.mjs";
import { headLight, roadHaze } from "./backdrop.mjs";
import { goreEdges } from "./ramp-gore.mjs";

// Streets beside the own road: asphalt, lane lines and rounded corners. Lines follow the lanes and
// the direction registered in the map. Without them a street stays plain asphalt.
const cornerOf = way => way.minor ? 4 : 8;
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

/** 0: plain. 1–10: that many lanes, both ways. 101–110: one way. */
export function laneCode(way) {
  if (!way) return 0;
  const lanes = way.lanes ?? (way.link && way.direction ? 1 : 0);
  if (!lanes || way.minor && !way.lanes) return 0;
  return way.direction ? 100 + lanes : lanes;
}

/** Notes on every way where another street meets it on the ground: place, half its width, corner, arms. */
export function streetJoints(net) {
  for (const way of net.ways) way.joints = [];
  for (const [key, list] of net.nodes) {
    if (list.length < 2 || net.arms(key) < 3) continue;
    const street = list.filter(({ way }) => way.level === 0 && !way.deck && !way.link);
    if (street.length < 2 || list.some(({ way }) => way.level !== 0 || way.deck)) continue;
    for (const { way, index } of street) {
      const a = unit(way.points[Math.max(0, index - 1)], way.points[Math.min(way.points.length - 1, index + 1)]);
      // Each side has its own corner: a wide street can go on as a narrow one.
      let half = 0, corner = 0, left = null, right = null;
      const arms = [];
      for (const other of street) {
        if (other.way === way) continue;
        for (const step of net.exits(other.way, other.index, false)) {
          const b = unit(other.way.points[other.index], other.way.points[other.index + step]);
          // The same street going on under another number is no junction.
          const across = a[0] * b[1] - a[1] * b[0];
          if (Math.abs(across) < .64) continue;
          // The round shape fits a right angle only; a street at a slant just joins.
          const here = { half: other.way.width / 2 / Math.abs(across), corner: Math.abs(across) > .95 ? Math.min(cornerOf(way), cornerOf(other.way)) : 0 };
          if (across > 0) { if (!left || here.half > left.half) left = here; }
          else if (!right || here.half > right.half) right = here;
          half = Math.max(half, here.half);
          corner = Math.max(corner, here.corner);
          arms.push(b);
        }
      }
      if (arms.length) way.joints.push({ point: way.points[index], half, corner, arms, left, right });
    }
  }
  for (const way of net.ways) for (const joint of [...way.joints]) carryOn(net, way, joint);
  for (const list of net.nodes.values()) {
    const known = list.filter(({ way }) => way.level >= 0 && !way.vague);
    const ramps = known.filter(({ way }) => way.link), roads = ramps.length ? known.filter(({ way }) => !way.link) : [];
    for (const { way: road } of roads) for (const ramp of ramps) {
      // On the ground, or both on the same bridge: one surface.
      if (road.level !== ramp.way.level || road.deck !== ramp.way.deck) continue;
      const mouth = rampMouth(road, ramp.way, ramp.index);
      if (mouth) road.joints.push(mouth);
    }
  }
}

// A street is often cut into two ways in the middle of a corner: the next one goes on with it.
function carryOn(net, way, joint, depth = 0) {
  const reach = joint.half + joint.corner + 5, last = way.points.length - 1;
  for (const end of [0, last]) {
    const p = way.points[end], before = way.points[end ? end - 1 : 1];
    if (p === joint.point || Math.hypot(p[0] - joint.point[0], p[1] - joint.point[1]) * way.scale >= reach) continue;
    const u = unit(before, p);
    for (const { way: next, index } of net.nodes.get(way.keys[end]) ?? []) {
      if (next === way || next.level !== 0 || next.deck || next.link || index !== 0 && index !== next.points.length - 1) continue;
      const v = unit(next.points[index], next.points[index ? index - 1 : 1]);
      if (u[0] * v[0] + u[1] * v[1] < .77 || next.joints.some(j => j.point[0] === joint.point[0] && j.point[1] === joint.point[1])) continue;
      const turned = (end === 0) !== (index !== 0), more = turned ? { ...joint, left: joint.right, right: joint.left } : joint;
      next.joints.push(more);
      if (depth < 3) carryOn(net, next, more, depth + 1);
    }
  }
}

function besides(way, x, y) {
  let best = null;
  for (let i = 1; i < way.points.length; i++) {
    const [ax, ay] = way.points[i - 1], dx = way.points[i][0] - ax, dy = way.points[i][1] - ay, l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), ox = x - ax - t * dx, oy = y - ay - t * dy;
    const away = Math.hypot(ox, oy);
    if (!best || away < best.away) best = { away, out: [ox / (away || 1), oy / (away || 1)], at: [ax + t * dx, ay + t * dy], end: t === 0 && i === 1 || t === 1 && i === way.points.length - 1 };
  }
  return best;
}

/** From where to where a ramp and the road beside it are one surface, and on which side. */
function rampMouth(road, ramp, index) {
  const scale = road.scale, step = index === 0 ? 1 : -1;
  if (index !== 0 && index !== ramp.points.length - 1) return null;
  let from = null, to = null, out = null, gone = 0, apart = false;
  const samples = [];
  for (let i = index; ramp.points[i + step] && gone < 220; i += step) {
    const a = ramp.points[i], b = ramp.points[i + step], length = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale, n = Math.max(1, Math.ceil(length / 3));
    for (let k = 1; k <= n; k++) {
      const point = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], hit = besides(road, ...point);
      if (!hit) return null;
      const off = hit.away * scale;
      samples.push({ ...hit, point, away: off });
      if (off - ramp.width / 2 > road.width / 2 + .4) apart = true;
      if (!apart && off + ramp.width / 2 > road.width / 2) { from ??= hit.at; to = hit.at; out = hit.out; }
    }
    gone += length;
    if (apart && (!from || samples.at(-1).away > road.width / 2 + ramp.width / 2 + 5)) break;
  }
  if (!apart || !from) return null;
  const gore = goreEdges(samples, road.width / 2, ramp.width / 2, scale);
  // The kerb stays away along the painted wedge too.
  return { from, to: gore ? gore.at(-1)[0] : to, out, gore, ramp };
}

/** How much wider a street gets this far from the middle of a junction, in metres. */
export function cornerWidth(distance, { half, corner }) {
  const d = distance - half;
  if (d >= corner) return 0;
  if (d <= 0) return corner;
  return corner - Math.sqrt(corner ** 2 - (corner - d) ** 2);
}

/** The path with more points near junctions, so that a corner is round. Keeps every old point. */
export function finePath(path, joints, scale) {
  if (!joints.length) return path;
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]), cuts = new Set();
    for (const { point, left, right } of joints) for (const { half, corner } of [left, right].filter(Boolean)) {
      const t = ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1])) / (length || 1);
      for (const side of [-1, 1]) for (const d of [0, .01, ...[.03, .1, .2, .34, .52, .75, 1].map(v => v * corner), corner + 4, corner + 4.6]) {
        const at = t + side * (half + d) / scale;
        if (at > .05 / scale && at < length - .05 / scale) cuts.add(at);
      }
    }
    for (const at of [...cuts].sort((x, y) => x - y)) out.push([a[0] + (b[0] - a[0]) * at / length, a[1] + (b[1] - a[1]) * at / length]);
    out.push(b);
  }
  return out;
}

/** At one point of a street: extra width in metres to the right and left, where its kerb is open, how clearly its lines show. */
export function atJoints(x, y, joints, scale) {
  const extra = [0, 0], open = [false, false], steep = [1, 1];
  let lines = 1;
  for (const joint of joints) {
    const away = Math.hypot(x - joint.point[0], y - joint.point[1]) * scale;
    [joint.right, joint.left].forEach((here, side) => {
      if (!here) return;
      const wider = cornerWidth(away, here);
      open[side] ||= away < here.half + .01;
      if (wider <= extra[side]) return;
      extra[side] = wider;
      // The kerb keeps its width around the corner.
      const c = here.corner, rest = c - (away - here.half);
      steep[side] = Math.min(4, c / Math.max(.01, Math.sqrt(Math.max(0, c * c - rest * rest))));
    });
    lines = Math.min(lines, Math.max(0, Math.min(1, (away - joint.half - joint.corner - 4) / .6)));
  }
  return { extra, open, steep, lines };
}

/** Where the kerb of the own road is open, for the road ahead: [metres ahead, half the gap, left, right]. */
export function streetMouths(ways, pose, origin, project=false) {
  const sin = Math.sin(pose.course), cos = Math.cos(pose.course), out = [];
  for (const way of ways) for (const { point, half, corner, arms, from, to, out: side } of way.joints ?? []) {
    if (from) {
      const ends = [from, to].map(p => ((p[0] + origin[0] - pose.x) * sin + (p[1] + origin[1] - pose.y) * cos) * pose.scale);
      const near = Math.hypot(from[0] + origin[0] - pose.x, from[1] + origin[1] - pose.y) * pose.scale;
      if (Math.max(...ends) < -30 || Math.min(...ends) > 160 || near > 260) continue;
      const right = side[0] * cos - side[1] * sin;
      out.push([(ends[0] + ends[1]) / 2, Math.abs(ends[1] - ends[0]) / 2 + 1, right < 0, right > 0]);
      continue;
    }
    const dx = (point[0] + origin[0] - pose.x) * pose.scale, dy = (point[1] + origin[1] - pose.y) * pose.scale;
    const ahead = dx * sin + dy * cos;
    if (ahead < -30 || ahead > 160 || Math.abs(dx * cos - dy * sin) > 25) continue;
    let left=false,right=false;
    for(const arm of arms){
      const lateral=arm[0]*cos-arm[1]*sin;
      if(lateral<-.3)left=true;
      if(lateral>.3)right=true;
      if(left&&right)break;
    }
    const mouth=[ahead,half+corner,left,right];
    if(project && way.measured && !way.vague && way.level===0)
      skewMouth(mouth,arms,way.width/2,sin,cos);
    out.push(mouth);
  }
  return out;
}

/** How far the kerb is open this far ahead, 0 to 1. `side`: 0 left, 1 right. */
export function mouthAt(mouths, ahead, side) {
  let open = 0;
  for (const mouth of mouths ?? []) if (mouth[2 + side]) open = Math.max(open, Math.min(1, (mouth[1] - Math.abs(ahead - mouth[0])) / 1.5));
  return open;
}

/** Asphalt with lines, or paving, painted by the `lay` attribute: across, along, half width, code. */
export function addStreetLook(material, { night, wet, wetSky, ground }, { lines = true, paving = false } = {}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.streetNight = night;
    Object.assign(shader.uniforms, { ownLamp: ground.ownLamp, groundHaze: ground.groundHaze });
    shader.uniforms.streetWet = wet;
    shader.uniforms.streetSky = wetSky;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute vec4 lay;\nattribute float clear;\nvarying vec4 vLay;\nvarying float vClear, vFar;\nvarying vec2 vSpot;\nvoid main() {\n\tvLay = lay; vClear = clear;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n\tvFar = -mvPosition.z;\n\tvec4 spot = modelMatrix * vec4(position, 1.0);\n\tvSpot = vec2(-spot.z, spot.x);");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `varying vec4 vLay;
varying float vClear, vFar;
varying vec2 vSpot;
uniform vec3 groundHaze;${headLight}
uniform float streetNight, streetWet;
uniform vec3 streetSky;
float stripe(float off, float wide) {
	// A line thinner than a pixel gets fainter instead of flickering.
	float px = max(fwidth(off), .0001);
	return (1.0 - smoothstep(wide - px * .5, wide + px * .5, abs(off))) * min(1.0, wide * 2.0 / px);
}
void main() {`).replace("#include <fog_fragment>", roadHaze).replace("#include <color_fragment>", `#include <color_fragment>
	diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - .28 * streetWet), streetSky, streetWet * (.03 + .3 * smoothstep(4.0, 60.0, vFar)));
	${paving ? `if (vLay.w < -.5) {
		float px = max(fwidth(vLay.x), fwidth(vLay.y)), near = 1.0 - smoothstep(.05, .22, px);
		vec2 tile = abs(fract(vLay.yx / vec2(1.2, .6)) - .5) * vec2(1.2, .6);
		float joint = max(smoothstep(.58 - px, .6, tile.x), smoothstep(.28 - px, .3, tile.y));
		float tone = fract(sin(dot(floor(vLay.yx / vec2(1.2, .6)), vec2(12.9898, 78.233))) * 43758.5453);
		diffuseColor.rgb *= 1.0 + near * (.1 * (tone - .5) - .16 * joint);
		// The kerb stone at both sides.
		float stoneInset=vLay.z-abs(vLay.x);
        float stoneEdge=1.-smoothstep(.19,.24,stoneInset);
        float stoneJoint=1.-smoothstep(.008,.024+px,abs(fract(vLay.y+.5)-.5));
        float stoneGroove=1.-smoothstep(.014,.04+px,abs(stoneInset-.245));
        diffuseColor.rgb *= 1.+.19*stoneEdge-near*(.29*stoneJoint*stoneEdge+.23*stoneGroove);
	}` : `diffuseColor.rgb *= 1.0 + .3 * smoothstep(12.0, 76.0, vFar);
	float speck = fract(sin(dot(floor(vLay.xy * 5.0), vec2(12.9898, 78.233))) * 43758.5453) - .5;
	diffuseColor.rgb *= 1.0 + .09 * speck * (1.0 - smoothstep(.06, .2, max(fwidth(vLay.x), fwidth(vLay.y))));
	${lines ? `float code = floor(vLay.w + .5);
	if (code > .5 && vClear > .01) {
		bool oneWay = code > 100.0;
		float count = oneWay ? code - 100.0 : code, half0 = vLay.z * .91 - .3, lane = 2.0 * half0 / count;
		float white = stripe(abs(vLay.x) - half0, .075), yellow = 0.0;
		float place = (vLay.x + half0) / lane, nearest = floor(place + .5);
		bool inside = nearest > .5 && nearest < count - .5, known = oneWay || mod(count, 2.0) < .5;
		bool middle = !oneWay && abs(nearest - count * .5) < .25;
		float dash = smoothstep(0.0, .15, 1.5 - abs(mod(vLay.y, 8.0) - 1.5));
		dash = mix(dash, .375, smoothstep(.8, 4.0, fwidth(vLay.y)));
		if (known && middle) yellow = max(stripe(vLay.x - .14, .06), stripe(vLay.x + .14, .06));
		else if (known && inside) white = max(white, stripe((place - nearest) * lane, .07) * dash);
		// Faint tyre polish on a mapped branch follows its actual width.
        // Fade before the marking becomes subpixel and across open joints.
        float tyreDistance = abs(abs(fract(place)-.5)*lane-.79);
        float closeDetail = 1.-smoothstep(.055,.26,fwidth(vLay.x));
        float polish = (1.-smoothstep(.045,.31,tyreDistance))*closeDetail*vClear;
        if (known && lane>2.6 && lane<4.6 && place>=0. && place<count)
            diffuseColor.rgb *= 1.-polish*(.049+.045*streetWet);
        float shown = vClear * (1.0 - .55 * streetNight);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .91, .92), white * shown);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .50, .06), yellow * shown);
	}` : ""}`}
	diffuseColor.rgb = headLight(diffuseColor.rgb, vSpot);`);
  };
  // The looks differ in their code, not in any setting: they must not share one program.
  material.customProgramCacheKey = () => `street-${lines}-${paving}`;
}
