// Trees beside the road, made here from round clumps of leaves: a broad street tree, a slim ginkgo
// and a pine. A backdrop: they stand where nothing is known, never on a street or in a house.
import { co as Geometry, Xa as Attribute, Vo as Basic } from "./three-runtime.js";

// The population is rewritten from slot zero each frame. Replace pending
// ranges when a batch was outside the frustum, including after a shrink.
function markTrees(attr,count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
}
export function uploadTrees(mesh,count) {
  if (count>0) {
    markTrees(mesh.instanceMatrix,count);
    if(mesh.instanceColor) markTrees(mesh.instanceColor,count);
  }
}

export const kinds = { broad: 0, pine: 1, slim: 2 };
/** Width of the soft shade below each kind, in metres. */
export const shadeWidth = [5.8, 5.2, 4.2];

function random(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let v = Math.imul(t ^ (t >>> 15), t | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

// A ball of 42 points and 80 faces.
const ball = (() => {
  const t = (1 + Math.sqrt(5)) / 2, unit = p => { const l = Math.hypot(...p); return p.map(v => v / l); };
  const points = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  const faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const middle = new Map(), index = [];
  const half = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!middle.has(key)) middle.set(key, points.push(unit(points[a].map((v, i) => v + points[b][i]))) - 1);
    return middle.get(key);
  };
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.slice(i, i + 3), ab = half(a, b), bc = half(b, c), ca = half(c, a);
    index.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
  }
  return { points, index };
})();

// Clumps: x, height, z, radius, flatness. Trunk: height, radius below and above, lean.
const shapes = [
  { trunk: [3.1, .2, .13, .1], clumps: [[0, 4.9, 0, 1.75, .95], [1.35, 4.2, .35, 1.2, .85], [-1.25, 4.35, .6, 1.25, .85], [.2, 4.1, -1.4, 1.2, .85], [-.5, 4.0, 1.45, 1.1, .85], [.75, 5.6, -.5, 1.15, .9], [-.7, 5.75, .15, 1.1, .9], [.1, 6.3, .2, .95, .85]] },
  { trunk: [4.9, .19, .1, .55], clumps: [[.5, 5.6, 0, 1.45, .5], [1.6, 4.7, .5, 1.15, .45], [-.9, 4.5, -.4, 1.2, .45], [.1, 4.1, 1.2, .95, .45], [.5, 6.3, -.2, .95, .5]] },
  { trunk: [2.6, .17, .1, 0], clumps: [[0, 3.4, 0, 1.4, 1], [.55, 4.3, .3, 1.15, 1], [-.5, 4.5, -.3, 1.15, 1], [.1, 5.5, .1, 1.0, 1.1], [-.05, 6.5, 0, .72, 1.25]] },
];

/** One tree: positions, normals, `leaf` (1 on leaves) and `light` (0 deep inside or below, 1 on top). */
export function treeGeometry(kind) {
  const { trunk: [height, below, above, lean], clumps } = shapes[kind], next = random(97 + kind);
  const at = [], normal = [], leaf = [], light = [], index = [];
  const sides = 7;
  for (const [y, r, x] of [[0, below * 1.35, 0], [height * .12, below, 0], [height, above, lean]]) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      at.push(x + Math.cos(a) * r, y, Math.sin(a) * r);
      normal.push(Math.cos(a), 0, Math.sin(a));
      leaf.push(0);
      light.push(.62 + .3 * Math.cos(a - .8) - .3 * y / height);
    }
  }
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < sides; i++) {
    const a = ring * sides + i, b = ring * sides + (i + 1) % sides;
    index.push(a, a + sides, b, b, a + sides, b + sides);
  }
  const bottom = Math.min(...clumps.map(([, y, , r, flat]) => y - r * flat)), top = Math.max(...clumps.map(([, y, , r, flat]) => y + r * flat));
  for (const [x, y, z, r, flat] of clumps) {
    const first = at.length / 3, own = next() * .12 - .06;
    for (const [nx, ny, nz] of ball.points) {
      const bump = r * (.9 + .2 * next()), py = y + ny * bump * flat;
      at.push(x + nx * bump, py, z + nz * bump);
      normal.push(nx, ny, nz);
      leaf.push(1);
      const high = (py - bottom) / (top - bottom);
      light.push(Math.max(0, Math.min(1, .5 + own + .34 * ny + .3 * (high - .5) + .1 * nx)));
    }
    for (const i of ball.index) index.push(first + i);
  }
  const geometry = new Geometry();
  for (const [name, list, size] of [["position", at, 3], ["normal", normal, 3], ["leaf", leaf, 1], ["light", light, 1]])
    geometry.setAttribute(name, new Attribute(new Float32Array(list), size));
  geometry.setAttribute("color", new Attribute(new Float32Array(at.length), 3));
  geometry.setIndex(index);
  return geometry;
}

/** Colours of the theme on the points of a tree. */
export function paintTree(geometry, kind, { Trunk, Leaf, LeafDark, Pine, Ginkgo }, Color) {
  const { leaf, light, color } = geometry.attributes;
  const bright = new Color(kind === kinds.pine ? Pine : kind === kinds.slim ? Ginkgo : Leaf), dark = new Color(LeafDark), bark = new Color(Trunk), c = new Color();
  if (kind === kinds.pine) dark.lerp(bright, .15);
  for (let i = 0; i < leaf.count; i++) {
    const l = light.getX(i);
    if (leaf.getX(i) > .5) c.copy(dark).multiplyScalar(.72 + .28 * Math.min(1, l * 2)).lerp(bright, l).multiplyScalar(.94 + .22 * l * l);
    else c.copy(bark).multiplyScalar(.55 + .6 * l);
    // Soften the lower canopy and tint the lit side, once per theme change.
    if (leaf.getX(i) > .5) {
      const sun = Math.max(0, geometry.attributes.normal.getX(i)*-.5 + geometry.attributes.normal.getY(i)*.8);
      c.r *= .94 + .16 * sun;
      c.g *= .95 + .09 * sun;
      c.b *= 1.06 - .12 * sun;
    }
    color.setXYZ(i, Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
  }
  color.needsUpdate = true;
}

/** Leaves up close: a soft pattern on the clumps and an uneven edge. */
export function treeMaterial() {
  const material = new Basic({ vertexColors: true, fog: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute float leaf;\nvarying float vLeaf;\nvarying vec3 vSpot, vOut, vEye;\nvoid main() {")
      .replace("#include <project_vertex>", `#include <project_vertex>
	vLeaf = leaf;
	vSpot = position;
	vOut = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
	vEye = -mvPosition.xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying float vLeaf;\nvarying vec3 vSpot, vOut, vEye;\nvoid main() {")
      .replace("#include <color_fragment>", `#include <color_fragment>
	if (vLeaf > .5) {
		float clear = 1.0 - smoothstep(.05, .2, max(length(dFdx(vSpot)), length(dFdy(vSpot))));
		vec3 p = vSpot * 5.5;
		float tuft = sin(p.x + 1.7 * sin(p.y * .9 + p.z)) * sin(p.y * 1.3 + 1.5 * sin(p.z * .8 + p.x)) * sin(p.z * 1.1 + 1.6 * sin(p.x * .7 + p.y));
		float fine = sin(p.x * 3.1 + p.z) * sin(p.y * 3.7 + p.x) * sin(p.z * 3.3 + p.y);
		float facing = dot(normalize(vOut), normalize(vEye));
		if (facing < clear * (.22 + .3 * tuft + .12 * fine)) discard;
		float crownLight = smoothstep(-.7,.85,normalize(vOut).y);
        diffuseColor.rgb *= (.83+.28*crownLight)*(1.0 + clear * (.25 * tuft + .14 * fine));
        diffuseColor.rgb *= mix(vec3(.83,.92,1.02),vec3(1.06,1.03,.91),crownLight);
    } else {
        diffuseColor.rgb *= mix(.60,1.,smoothstep(.0,.85,vSpot.y));
	}`);
  };
  return material;
}
