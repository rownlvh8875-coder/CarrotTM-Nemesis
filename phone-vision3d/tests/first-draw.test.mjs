import test from "node:test";
import assert from "node:assert/strict";
import { FirstDraw, unseenSorts } from "../www/assets/first-draw.mjs";
import { SimulationMap } from "../www/assets/simulation-map.js";

const vec = () => ({ set(...v) { this.v = v; } });
const mesh = (uuid, more = {}) => ({ type: "Mesh", isMesh: true, visible: true, children: [], material: { uuid }, geometry: { attributes: { position: 1 } },
  position: vec(), scale: vec(), clone() { return { ...this, children: [], copy: true, position: vec(), scale: vec() }; }, ...more });
const scene = (...children) => ({ visible: true, children, add(o) { this.children.push(o); }, remove(o) { this.children.splice(this.children.indexOf(o), 1); } });

test("everything hidden is drawn once, a little per picture, and leaves nothing behind", () => {
  const world = scene(mesh("road"), mesh("car", { visible: false }), { visible: false, children: [mesh("house"), mesh("house"), mesh("road")] },
    mesh("posts", { type: "InstancedMesh", isInstancedMesh: true, count: 0, dispose() {} }));
  assert.deepEqual(unseenSorts(world).map(o => o.material.uuid), ["car", "house", "posts"]);
  const first = new FirstDraw(world, 2), seen = [];
  first.step();
  assert.equal(world.children.length, 4, "nothing before the scene is ready");
  first.begin();
  for (let i = 0; i < 3; i++) { first.step(); for (const o of world.children) if (o.copy) { seen.push(o.material.uuid); assert.deepEqual(o.scale.v, [0, 0, 0]); } }
  assert.deepEqual(seen, ["car", "house", "posts"]);
  assert.equal(world.children.length, 4);
  assert.ok(first.done);
});

test("the simulated junction has crossings on all four sides", () => {
  const sim = new SimulationMap(() => 0, [5.85, -5.85]);
  sim.prepare(200); // its road begins 176 m behind the start
  const crossings = sim.map.objects.filter(o => o.kind === "crossing" && Math.abs(o.center[0] - 220 - 176) < 20);
  assert.equal(crossings.length, 4);
  assert.equal(crossings.filter(o => Math.abs(o.center[1]) > 8).length, 2);
});
