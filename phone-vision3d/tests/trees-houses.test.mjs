import test from "node:test";
import assert from "node:assert/strict";
import { kinds, treeGeometry, paintTree, treeMaterial, shadeWidth } from "../www/assets/trees.mjs";
import { roofHouse, hasShops, SceneryMapLayer } from "../www/assets/map-scenery.js";
import { themes } from "../www/assets/fsd-look.mjs";
import { J as Color } from "../www/assets/three-runtime.js";

test("every tree stands on the ground, has a sound shape and stays light to draw", () => {
  for (const kind of Object.values(kinds)) {
    const tree = treeGeometry(kind), at = tree.attributes.position;
    let low = 9, high = 0, out = 0;
    for (let i = 0; i < at.count; i++) { low = Math.min(low, at.getY(i)); high = Math.max(high, at.getY(i)); out = Math.max(out, Math.hypot(at.getX(i), at.getZ(i))); }
    assert.equal(low, 0);
    assert.ok(high > 5 && high < 9 && out < 3.4, `${kind}: ${high} ${out}`);
    assert.ok(tree.index.count / 3 < 700);
    assert.ok(Math.max(...tree.index.array) < at.count);
    assert.ok(shadeWidth[kind] > out);
  }
});

test("trees are lighter on top in both looks", () => {
  for (const look of Object.values(themes)) {
    const tree = treeGeometry(kinds.broad), { light, leaf, color } = tree.attributes;
    paintTree(tree, kinds.broad, look.scenery, Color);
    const mean = pick => { let sum = 0, n = 0; for (let i = 0; i < light.count; i++) if (leaf.getX(i) && pick(light.getX(i))) { sum += color.getY(i); n++; } return sum / n; };
    assert.ok(mean(l => l > .7) > 1.4 * mean(l => l < .3));
  }
});

test("the leaf pattern finds its places in the shader", () => {
  const shader = { uniforms: {}, vertexShader: "void main() {\n#include <project_vertex>\n}", fragmentShader: "void main() {\n#include <color_fragment>\n}" };
  treeMaterial().onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vSpot = position/);
  assert.match(shader.fragmentShader, /discard/);
});

const block = (w, h, more) => ({ kind: "building", rings: [[[0, 0], [w, 0], [w, h], [0, h]]], center: [w / 2, h / 2], radius: Math.hypot(w, h) / 2, height: 20, facade: "neutral", ...more });

test("a roof house stands inside the outline, and only on large flat roofs", () => {
  let found = 0;
  for (let shade = 0; shade < 1; shade += .05) {
    const house = roofHouse(block(24, 16, { shade }), 1);
    if (house) { found++; for (const [x, y] of house) assert.ok(x > 0 && x < 24 && y > 0 && y < 16); }
    for (const other of [block(8, 8, { shade }), block(24, 16, { shade, height: 6 }), block(24, 16, { shade, facade: "plain" })]) assert.equal(roofHouse(other, 1), null);
  }
  assert.ok(found > 8);
});

test("shops are not put into flats, stores and low houses", () => {
  const some = more => Array.from({ length: 40 }, (_, i) => hasShops(block(20, 12, { shade: i / 40, ...more }))).filter(Boolean).length;
  assert.ok(some({}) > 20 && some({ facade: "office" }) > 20);
  for (const more of [{ facade: "home" }, { facade: "plain" }, { height: 4 }]) assert.equal(some(more), 0);
});

test("no tree grows in or right beside a mapped house", () => {
  const layer = { placed: { visible: true }, pose: { x: 0, y: 0, course: 0, scale: 1 }, map: { origin: [0, 0] }, houses: [block(20, 12)] };
  const inHouse = (ahead, left) => SceneryMapLayer.prototype.inHouse.call(layer, ahead, left);
  assert.equal(inHouse(6, -10), true);
  assert.equal(inHouse(13, -10), true);
  assert.equal(inHouse(15, -10), false);
  assert.equal(inHouse(6, 1), true);
  assert.equal(inHouse(6, 3), false);
  layer.placed.visible = false;
  assert.equal(inHouse(6, -10), false);
});
