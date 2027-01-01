import test from "node:test";
import assert from "node:assert/strict";
import { streetJoints } from "../www/assets/street-marks.mjs";
import { RoadGuide, RoadNet, roadWay } from "../www/assets/road-levels.mjs";
import { addRoadLevels, SceneryMapLayer } from "../www/assets/map-scenery.js";
import { goreGeometry, hatchGeometry } from "../www/assets/ramp-gore.mjs";
import { turnGuide } from "../www/assets/turn-guide.mjs";
import { nextExit } from "../www/assets/simulation-map.js";
import { co as Geometry, Xa as Attribute } from "../www/assets/three-runtime.js";

const engine = { Geometry, Attribute };
/** A road to the north, cut in two at the exit as maps do, and a ramp to the right. */
function exit({ scale = 1, tags = {}, offsets = [0, 4, 8, 14, 24], entry = false, cut = true, road = {} } = {}) {
  const net = new RoadNet(), put = (t, points, keys) => net.add({ ...roadWay(t), scale }, points.map(p => p.map(v => v / scale)), keys);
  const main = { highway: "trunk", oneway: "yes", lanes: "3", ...road };
  const roads = cut ? [put(main, [[0, -100], [0, 0]], ["a", "x"]), put(main, [[0, 0], [0, 300]], ["x", "b"])] : [put(main, [[0, -100], [0, 0], [0, 300]], ["a", "x", "b"])];
  let line = offsets.map((x, i) => [x, i * 30]), keys = line.map((_, i) => i ? "r" + i : "x");
  if (entry) line = line.map(([x, y]) => [x, -y]).reverse(), keys = keys.reverse();
  const ramp = put({ highway: "trunk_link", oneway: "yes", ...tags }, line, keys);
  const objects = [];
  addRoadLevels(net, objects, { bridge: 0, crossing: 0 });
  return { net, roads, ramp, objects, gores: net.ways.flatMap(w => w.joints).filter(j => j.gore) };
}

test("one wedge where a ramp leaves or joins, whether or not the road is cut there", () => {
  for (const options of [{}, { cut: false }, { entry: true }, { scale: .8 }, { offsets: [0, -4, -8, -14, -24] }]) {
    const { gores, objects } = exit(options), scale = options.scale ?? 1, name = JSON.stringify(options);
    assert.equal(gores.length, 1, name);
    assert.deepEqual(objects.filter(o => o.edges).map(o => o.kind), ["gore", "hatch"], name);
    const { gore } = gores[0];
    assert.equal(gore[0][3], 0);
    for (const [road, , run, gap] of gore) {
      // Three lanes of 3.2 m: the wedge begins at the edge of the road, never inside it.
      assert.ok(Math.abs(Math.abs(road[0] * scale) - 4.8) < .05, `${name} ${road[0] * scale}`);
      assert.ok(gap >= 0 && gap < 6 && run <= 80, name);
    }
    assert.ok(gore.every((e, i) => !i || e[2] > gore[i - 1][2]));
  }
});

test("no paint for a bridge, a ramp that runs alongside, or one that turns off at once", () => {
  assert.equal(exit({ tags: { bridge: "yes", layer: "1" } }).gores.length, 0);
  assert.equal(exit({ offsets: [0, 7, 7.5, 7.5, 7.5, 7.5, 7.5, 7.5, 7.5] }).gores.length, 0);
  assert.equal(exit({ offsets: [0, 120] }).gores.length, 0);
});

test("paint and asphalt stay inside the wedge, and under the road the camera sees", () => {
  const { objects } = exit(), item = objects.find(o => o.kind === "hatch"), ends = item.edges.at(-1);
  for (const build of [goreGeometry, hatchGeometry]) {
    const at = build(engine, item).getAttribute("position");
    assert.ok(at.count > 8);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) + item.center[0], y = item.center[1] - at.getZ(i);
      assert.ok(Number.isFinite(x) && x > 4.79 && x < ends[1][0] + .01 && y > -.01 && y < ends[0][1] + 1, `${x} ${y}`);
      assert.ok(at.getY(i) < 0);
    }
  }
});

const man = (xTurnInfo, xDistToTurn, szTBTMainText = "") => ({ xTurnInfo, xDistToTurn, szTBTMainText });

test("the next turn is one line with the codes of the comma", () => {
  const text = (...a) => turnGuide(...a)?.text ?? null;
  assert.equal(text(man(1, 234), 0, 14), "좌회전 230 m");
  assert.equal(text(man(2, 480), 0, 14), "우회전 480 m");
  assert.equal(text(man(4, 1120), 0, 27), "오른쪽 갈림길 1.1 km");
  assert.equal(text(man(6, 300), 0, 27), "요금소 300 m");
  assert.equal(text(man(7, 90), 0, 10), "유턴 90 m");
  assert.equal(turnGuide(man(1, 234), 0, 14).near, false);
  assert.equal(turnGuide(man(1, 60), 0, 14).near, true);
});

test("nothing without a navigation, when it is old, far, the destination or unclear", () => {
  for (const [m, age = 0, v = 14] of [[man(-1, 0)], [man(0, 50)], [man(2, 0)], [man(2, -20)], [man(8, 100)], [man(5, 100)], [man(5, 100, "목적지")],
    [man(2, 100), 1500], [man(2, 900), 0, 10], [null], [man(2, 100), Infinity]]) assert.equal(turnGuide(m, age, v), null, JSON.stringify(m));
  assert.equal(turnGuide(man(5, 100, "회전교차로에서 2시 방향"), 0, 14).arrow, "round");
  assert.equal(turnGuide(man(5, 100, "유턴"), 0, 14).arrow, "uturn");
});

test("the map names where the way out leads only if it is the same one", () => {
  const exits = [{ type: "exit", side: "오른쪽", distance: 420, destination: "구리" }];
  const same = turnGuide(man(4, 400), 0, 25, exits);
  assert.deepEqual([same.text, same.toward], ["오른쪽 진출로 400 m", "· 구리 방면"]);
  assert.equal(turnGuide(man(3, 400), 0, 25, exits).text, "왼쪽 갈림길 400 m");
  assert.equal(turnGuide(man(4, 800), 0, 25, exits).text, "오른쪽 갈림길 800 m");
  assert.ok(nextExit(0) > 0 && nextExit(591) > 1000 && nextExit(589) === 1);
});

test("a fork on a bridge is painted too, one between two heights is not", () => {
  const bridge = { bridge: "yes", layer: "1" };
  assert.equal(exit({ tags: bridge, road: bridge }).gores.length, 1);
  assert.equal(exit({ tags: { bridge: "yes", layer: "2" }, road: bridge }).gores.length, 0);
  assert.equal(exit({ road: bridge }).gores.length, 0);
  // A bridge without a height in the map: nothing is known about it.
  assert.equal(exit({ tags: { bridge: "yes" }, road: { bridge: "yes" } }).gores.length, 0);
});

test("the paint on a bridge shows only to who drives on it", () => {
  const level = (mode, { underground = false, unsure = false, up = 1 } = {}) => SceneryMapLayer.prototype.levelOf.call(
    { underground, aloft: mode === "flat" && up > 0, guide: { mode: () => mode, state: { unsure } } }, { kind: "hatch", edges: [], way: { level: up } });
  assert.equal(level("flat"), "flat");
  assert.equal(level("over"), null);
  assert.equal(level(null), null);
  assert.equal(level("flat", { underground: true }), null);
  assert.equal(level("flat", { up: 0 }), "flat");
});

test("a ramp on the bridge ahead is shown before the car is on the bridge", () => {
  const way = (level, keys) => ({ level, deck: level > 0, keys, points: [[0, 0], [0, 50]], width: 4 });
  const ground = way(0, ["a", "b"]), bridge = way(1, ["b", "c"]), ramp = way(1, ["c", "d"]), higher = way(2, ["c", "e"]);
  const guide = new RoadGuide(), nodes = new Map();
  for (const w of [ground, bridge, ramp, higher]) for (const k of w.keys) nodes.set(k, [...(nodes.get(k) ?? []), { way: w }]);
  guide.net = { nodes };
  guide.state = { level: 0, unsure: false, route: new Map([[ground, 0], [bridge, 50]]), way: ground, line: [], scale: 1 };
  assert.equal(guide.mode(ramp), "flat");
  assert.equal(guide.mode(higher), null);
});
