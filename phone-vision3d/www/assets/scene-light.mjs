// Light on the mapped surroundings: windows on houses and soft shade where things stand on
// the ground. Drawn from the outline and the number of floors only, nothing is loaded.

// Window size as a part of its field, and the width of one field in metres.
const looks = { home: { type: 1, field: 3.6 }, neutral: { type: 1, field: 3.9 }, office: { type: 2, field: 2.6 }, plain: { type: 0, field: 4 } };

/** Fields along a wall of this length: whole ones only, so no window is cut at a corner. */
export function wallFields(facade, metres) {
  const { type, field } = looks[facade] ?? looks.neutral;
  return { type: metres < field * .8 ? 0 : type, count: Math.max(1, Math.round(metres / field)) };
}

export function addWindows(material, night) {
  material.onBeforeCompile = shader => {
    shader.uniforms.windowNight = night;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute vec3 facade;\nvarying vec3 vFacade;\nvoid main() {\n\tvFacade = facade;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying vec3 vFacade;\nuniform float windowNight;\nvoid main() {")
      .replace("#include <color_fragment>", `#include <color_fragment>
	if (vFacade.z > .5) {
		vec2 size = vFacade.z > 1.5 ? vec2(.43, .33) : vec2(.24, .26);
		vec2 blur = max(fwidth(vFacade.xy), vec2(.0001));
		vec2 edge = 1.0 - smoothstep(size - blur * .5, size + blur * .5, abs(fract(vFacade.xy) - .5));
		// Far away single windows would flicker: only their average is left.
		float glass = mix(edge.x * edge.y, 4.0 * size.x * size.y, smoothstep(.25, .7, max(blur.x, blur.y)));
		float lit = step(.8, fract(sin(dot(floor(vFacade.xy), vec2(12.9898, 78.233))) * 43758.5453));
		diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.62, .69, .76), vec3(.55, .6, .68), windowNight), glass);
		totalEmissiveRadiance += vec3(.27, .2, .11) * lit * windowNight * edge.x * edge.y * (1.0 - smoothstep(.25, .7, max(blur.x, blur.y)));
	}`);
  };
}

const reach = 2.6;

// One flat mesh for all: around each house, and under each road overhead.
export function shadeGeometry(engine, items, scale) {
  const vertices = [], colors = [], indices = [];
  const add = (x, north, alpha, y) => { vertices.push(x, y, -north); colors.push(0, 0, 0, alpha); return vertices.length / 3 - 1; };
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (const item of items) {
    if (item.kind === "building") {
      const ring = item.rings[0], n = ring.length;
      let area = 0;
      for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      const out = area > 0 ? 1 : -1, normals = ring.map((a, i) => {
        const b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / l * out, -(b[0] - a[0]) / l * out];
      });
      const inner = [], outer = [], width = Math.min(1, item.height / 6) * reach / scale;
      for (let i = 0; i < n; i++) {
        const p = normals[(i + n - 1) % n], q = normals[i];
        const f = width / Math.max(.6, 1 + p[0] * q[0] + p[1] * q[1]);
        inner.push(add(ring[i][0], ring[i][1], .34, -.004));
        outer.push(add(ring[i][0] + (p[0] + q[0]) * f, ring[i][1] + (p[1] + q[1]) * f, 0, -.004));
      }
      for (let i = 0; i < n; i++) quad(inner[i], outer[i], outer[(i + 1) % n], inner[(i + 1) % n]);
    } else if (item.kind === "deck" && item.raise > 0) {
      const path = item.rings[0].filter(p => p[2] >= .999), half = item.width / 2, soft = 2.2 / scale;
      let before = null;
      for (let i = 0; i < path.length && path.length > 1; i++) {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
        const row = [[-half - soft, 0], [-half + soft, .4], [half - soft, .4], [half + soft, 0]]
          .map(([d, alpha]) => add(path[i][0] + nx * d, path[i][1] + ny * d, alpha, .016));
        if (before) for (let k = 0; k < 3; k++) quad(before[k], before[k + 1], row[k + 1], row[k]);
        before = row;
      }
    }
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute("position", new engine.Attribute(new Float32Array(vertices), 3));
  geometry.setAttribute("color", new engine.Attribute(new Float32Array(colors), 4));
  geometry.setIndex(indices);
  return geometry;
}
