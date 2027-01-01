import test from "node:test";
import assert from "node:assert/strict";
import { laneCode, streetJoints, cornerWidth, finePath, streetMouths, mouthAt, addStreetLook } from "../www/assets/street-marks.mjs";
import { RoadNet, roadWay } from "../www/assets/road-levels.mjs";
import { roadGeometry } from "../www/assets/surface-roads.mjs";
import { softNoise, Backdrop } from "../www/assets/backdrop.mjs";
import { co as Geometry, Xa as Attribute } from "../www/assets/three-runtime.js";

const way = (net, tags, points, keys) => net.add({ ...roadWay(tags), scale: 1 }, points, keys);
function town({ tee = false } = {}) {
  const net = new RoadNet();
  const main = way(net, { highway: "primary", lanes: "4" }, [[0, -200], [0, 0], [0, 200]], ["a", "x", "b"]);
  const side = way(net, { highway: "secondary", lanes: "2" }, tee ? [[0, 0], [100, 0]] : [[-100, 0], [0, 0], [100, 0]], tee ? ["x", "d"] : ["c", "x", "d"]);
  streetJoints(net);
  return { net, main, side };
}

test("lane lines need a lane count in the map", () => {
  assert.equal(laneCode(roadWay({ highway: "primary" })), 0);
  assert.equal(laneCode(roadWay({ highway: "primary", lanes: "4" })), 4);
  assert.equal(laneCode(roadWay({ highway: "trunk", lanes: "3", oneway: "yes" })), 103);
  assert.equal(laneCode(roadWay({ highway: "trunk_link", oneway: "yes" })), 101);
  assert.equal(laneCode(roadWay({ highway: "residential" })), 0);
  assert.equal(laneCode(roadWay({ highway: "primary", lanes: "4;5" })), 0);
});

test("corners open only on the side where a street comes in", () => {
  const cross = town().main.joints[0], tee = town({ tee: true }).main.joints[0];
  assert.ok(cross.left && cross.right);
  assert.ok(tee.right && !tee.left);
  const { main } = town({ tee: true });
  const geo = roadGeometry({ Geometry, Attribute }, { way: main, rings: [main.points], center: [0, 0], radius: 200, width: main.width });
  const at = geo.getAttribute("position"), xs = Array.from({ length: at.count }, (_, i) => at.getX(i));
  assert.ok(Math.max(...xs) > main.width / 2 + 7.9, "the corner is wide");
  assert.ok(Math.min(...xs) > -main.width / 2 - .01, "the other side stays straight");
});

test("a street that goes on under another number, a ramp and a bridge make no corner", () => {
  const net = new RoadNet();
  const a = way(net, { highway: "primary" }, [[0, -90], [0, 0]], ["a", "x"]), b = way(net, { highway: "primary" }, [[0, 0], [4, 90]], ["x", "b"]);
  way(net, { highway: "primary_link", oneway: "yes" }, [[0, 0], [60, 60]], ["x", "r"]);
  way(net, { highway: "primary", bridge: "yes", layer: "1" }, [[-50, 20], [50, 20]], ["p", "q"]);
  streetJoints(net);
  for (const w of [a, b]) assert.equal(w.joints.filter(j => j.arms).length, 0);
});

test("a corner is round and ends without a step", () => {
  const joint = { half: 5, corner: 8 };
  assert.equal(cornerWidth(5, joint), 8);
  assert.equal(cornerWidth(13, joint), 0);
  for (let d = 5; d < 13; d += .1) assert.ok(cornerWidth(d, joint) >= cornerWidth(d + .1, joint));
  const path = finePath([[0, -50], [0, 50]], [{ left: joint, right: null, point: [0, 0] }], 1);
  assert.ok(path.length > 20 && path.every((p, i) => !i || p[1] > path[i - 1][1]));
  const old = [[0, 0], [3, 4]];
  assert.equal(finePath(old, [], 1), old);
});

test("the kerb opens at streets on the right side and place, and along a ramp", () => {
  const { main } = town({ tee: true }), pose = { x: 0, y: -40, course: 0, scale: 1 };
  const north = streetMouths([main], pose, [0, 0]);
  assert.equal(north.length, 1);
  assert.ok(Math.abs(north[0][0] - 40) < .01);
  assert.equal(mouthAt(north, 40, 1), 1);
  assert.equal(mouthAt(north, 40, 0), 0);
  assert.equal(mouthAt(north, 70, 1), 0);
  const south = streetMouths([main], { ...pose, y: 40, course: Math.PI }, [0, 0]);
  assert.equal(mouthAt(south, 40, 0), 1);
  assert.equal(mouthAt(null, 10, 0), 0);
  const net = new RoadNet();
  const road = way(net, { highway: "trunk", oneway: "yes", lanes: "3" }, [[0, 0], [0, 100], [0, 300]], ["a", "x", "b"]);
  way(net, { highway: "trunk_link", oneway: "yes" }, [[0, 100], [6, 140], [20, 190], [60, 240]], ["x", null, null, "r"].map((k, i) => k ?? "r" + i));
  streetJoints(net);
  const ramp = streetMouths([road], { x: 0, y: 50, course: 0, scale: 1 }, [0, 0]);
  assert.equal(ramp.length, 1);
  assert.equal(mouthAt(ramp, 85, 1), 1);
  assert.equal(mouthAt(ramp, 85, 0), 0);
  assert.equal(mouthAt(ramp, 55, 1), 0);
  assert.equal(mouthAt(ramp, 140, 1), 0);
});

test("the two street looks find their places and do not share a program", () => {
  const shared = { night: { value: 0 }, wet: { value: 0 }, wetSky: { value: [0, 0, 0] }, ground: { ownLamp: { value: 0 }, groundHaze: { value: [0, 0, 0] } } }, keys = new Set();
  for (const paving of [false, true]) {
    const material = {}, shader = { uniforms: {}, vertexShader: "void main() {\n#include <project_vertex>\n}", fragmentShader: "void main() {\n#include <color_fragment>\n}" };
    addStreetLook(material, shared, { paving });
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /vFar = -mvPosition.z/);
    assert.match(shader.fragmentShader, /streetWet/);
    assert.equal(/stripe\(abs/.test(shader.fragmentShader), !paving);
    keys.add(material.customProgramCacheKey());
  }
  assert.equal(keys.size, 2);
});

test("the noise of clouds and grass repeats without a seam", () => {
  const n = 64, noise = softNoise(n, 3);
  const gap = (a, b) => Math.abs(noise[a] - noise[b]);
  let seam = 0, inside = 0;
  for (let i = 0; i < n; i++) { seam = Math.max(seam, gap(i * n, i * n + n - 1)); for (let k = 1; k < n; k++) inside = Math.max(inside, gap(i * n + k, i * n + k - 1)); }
  assert.ok(seam <= inside * 1.2);
  assert.ok(noise.every(v => v >= 0 && v <= 1));
});

test("the ground passes backwards and turns against the car", () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
  const back = new Backdrop({}, {});
  back.move(10, 0, .1);
  assert.deepEqual(back.ground.groundAt.value.slice(0, 2).map(v => Math.round(v) + 0), [0, -10]);
  back.move(0, Math.PI / 2, .1);
  back.move(10, 0, .1);
  assert.deepEqual(back.ground.groundAt.value.slice(0, 2).map(v => Math.round(v) + 0), [-10, -10]);
  assert.equal(back.sky.skyTurn.value, back.ground.groundAt.value[2]);
  for (let i = 0; i < 100; i++) back.setting({ cover: 1, night: true, low: true }, .1);
  assert.equal(back.sky.skyCover.value, 1);
  assert.equal(back.sky.skyDetail.value, 0);
});

test("a corner goes on where the street is cut into two ways", () => {
  for (const turned of [false, true]) {
    const net = new RoadNet();
    way(net, { highway: "primary" }, [[0, -90], [0, 0], [0, 90]], ["a", "x", "b"]);
    way(net, { highway: "primary" }, [[0, 0], [6, 0]], ["x", "m"]);
    const rest = turned ? way(net, { highway: "primary" }, [[90, 0], [6, 0]], ["e", "m"]) : way(net, { highway: "primary" }, [[6, 0], [90, 0]], ["m", "e"]);
    const side = way(net, { highway: "primary" }, [[6, 0], [6, 50]], ["m", "s"]);
    streetJoints(net);
    assert.ok(rest.joints.some(j => j.point[0] === 0 && j.left && j.right));
    assert.ok(!side.joints.some(j => j.point[0] === 0));
  }
});

test("a wide street that goes on narrow has a corner of its own on each side", () => {
  const net = new RoadNet();
  const main = way(net, { highway: "primary" }, [[0, -90], [0, 0], [0, 90]], ["a", "x", "b"]);
  way(net, { highway: "primary", lanes: "9" }, [[0, 0], [90, 0]], ["x", "r"]);
  way(net, { highway: "primary", lanes: "2" }, [[0, 0], [-90, 0]], ["x", "l"]);
  streetJoints(net);
  const [joint] = main.joints;
  assert.equal(joint.right.half, 14.4);
  assert.equal(joint.left.half, 3.2);
});
