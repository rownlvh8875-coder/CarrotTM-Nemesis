// The painted wedge between a road and the ramp that leaves or joins it. Its place follows from the
// mapped middle lines and widths; the paint itself is the usual one and not surveyed.
const limits = { step: 3, long: 75, wide: 5, least: 1.4, shortest: 9 };

/**
 * From the tip to where road and ramp are well apart: [edge of the road, edge of the ramp, metres
 * from the tip, gap in metres]. `samples` go along the ramp: middle of the ramp, nearest place on
 * the road, direction outwards, distance in metres, `end` where the road itself has ended.
 */
export function goreEdges(samples, roadHalf, rampHalf, scale) {
  const out = [];
  let before = null, run = 0;
  for (const { point, at, out: side, away, end } of samples) {
    if (end) { if (out.length) break; before = null; continue; }
    const gap = away - roadHalf - rampHalf;
    const edges = (p, q, u) => [[p[0] + u[0] * roadHalf / scale, p[1] + u[1] * roadHalf / scale],
      [q[0] - u[0] * rampHalf / scale, q[1] - u[1] * rampHalf / scale]];
    if (gap > 0 && before) {
      if (!out.length) {
        const t = -before.gap / (gap - before.gap), mix = (a, b) => a.map((v, i) => v + (b[i] - v) * t);
        const tip = mix(before.at, at).map((v, i) => v + side[i] * roadHalf / scale);
        out.push([tip, tip, 0, 0]);
        before.point = mix(before.point, point);
      }
      const length = Math.hypot(point[0] - before.point[0], point[1] - before.point[1]) * scale;
      if (!(length > .001)) continue;
      const prior = out.at(-1), pair = edges(at, point, side);
      // Interpolate the very last station. Extending a full sample past
      // the width limit leaves a spur on a sharply diverging exit.
      if (!goreAligned(prior,pair)) break;
      const f = Math.min(1, (limits.long-run)/length,
        gap>limits.wide ? (limits.wide-prior[3])/(gap-prior[3]) : 1);
      if (f<1) {
        const edge = k => prior[k].map((v,i)=>v+(pair[k][i]-v)*f);
        out.push([edge(0),edge(1),run+f*length,prior[3]+(gap-prior[3])*f]);
        break;
      }
      run += length;
      out.push([...pair,run,gap]);
      if (gap >= limits.wide || run >= limits.long) break;
    } else if (out.length) break;
    before = { point, at, gap };
    if (gap > 0 && !out.length) return null;
  }
  const last = out.at(-1);
  return last && last[2] >= limits.shortest && last[3] >= limits.least ? out : null;
}

/** A place in the wedge: metres from the tip, and 0 at the road to 1 at the ramp. */
function place(edges, run, share) {
  const s = Math.max(0, Math.min(edges.at(-1)[2], run));
  let i = 1;
  while (i < edges.length - 1 && edges[i][2] < s) i++;
  const a = edges[i - 1], b = edges[i], t = (s - a[2]) / (b[2] - a[2] || 1);
  const at = k => [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t];
  const p = at(0), q = at(1);
  return { point: [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share], gap: a[3] + (b[3] - a[3]) * t };
}

// If a nearest-road projection jumps to another arm of an interchange,
// never stretch the paint backwards or across the mapped carriageway.
export function goreAligned([a,b],[c,d]) {
  const ux=c[0]-a[0],uy=c[1]-a[1],vx=d[0]-b[0],vy=d[1]-b[1];
  const l=Math.hypot(ux,uy),r=Math.hypot(vx,vy);
  if (!(l>1e-5 && r>1e-5 && ux*vx+uy*vy>.12*l*r && l<4*r && r<4*l)) return false;
  const x=b[0]-a[0],y=b[1]-a[1],p=d[0]-c[0],q=d[1]-c[1];
  if (Math.hypot(x,y)<1e-6) return true;
  return x*p+y*q>0 && (ux*y-uy*x)*(vx*q-vy*p)>0;
}

function shape(engine, quads, center, height, extra) {
  const position = [], index = [];
  for (const quad of quads) {
    const n = position.length / 3;
    for (const p of quad) position.push(p[0] - center[0], height, -(p[1] - center[1]));
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const geometry = new engine.Geometry(), count = position.length / 3;
  geometry.setAttribute("position", new engine.Attribute(new Float32Array(position), 3));
  for (const [name, size, value] of extra) geometry.setAttribute(name, new engine.Attribute(new Float32Array(count * size).fill(value), size));
  geometry.setIndex(index);
  return geometry;
}

/** The asphalt of the wedge, a little under the road and the ramp beside it. */
export function goreGeometry(engine, { edges, center }) {
  const quads = edges.slice(1).map((b, i) => [edges[i][0], edges[i][1], b[0], b[1]]);
  return shape(engine, quads, center, -.016, [["color", 3, 1], ["lay", 4, 0], ["clear", 1, 0]]);
}

/** Arrows that point to the tip, and a line along both sides. */
export function hatchGeometry(engine, { edges, center }) {
  const quads = [], end = edges.at(-1)[2], at = (s, f) => place(edges, s, f).point;
  for (let i = 1; i < edges.length; i++) for (const side of [0, 1]) {
    const from = edges[i - 1], to = edges[i], line = e => Math.min(.5, (.12+.04*Math.min(1,e[3]/1.3)) / Math.max(.01, e[3]));
    const inner = e => side ? 1 - line(e) : line(e);
    quads.push([at(from[2], side), at(from[2], inner(from)), at(to[2], side), at(to[2], inner(to))]);
  }
  for (let s = 5; s < end - .8; s += 2.8) {
    const { gap } = place(edges, s, .5);
    if (gap < .6) continue;
    // Narrow chevrons taper into the painted nose rather than forming a solid bar.
    const back = Math.min(1.6, gap * .5), wide = Math.min(.75,gap*.42);
    // Leave a strip of asphalt between the chevrons and both border lines.
    const inset=Math.min(.45,Math.max(.24/gap,.21/Math.max(.01,place(edges,s+wide,.5).gap)));
    for (const side of [inset,1-inset]) quads.push([at(s, side), at(s + wide, side), at(s - back, .5), at(s - back + wide, .5)]);
  }
  return shape(engine, quads, center, -.004, []);
}
