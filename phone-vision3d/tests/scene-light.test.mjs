import test from "node:test";
import assert from "node:assert/strict";
import { wallFields, addWindows, shadeGeometry } from "../www/assets/scene-light.mjs";
import { laneArrows, signalPoint, RoadNet, RoadGuide, roadWay } from "../www/assets/road-levels.mjs";
import { co as Geometry, Xa as Attribute } from "../www/assets/three-runtime.js";

test("windows come in whole fields and only where the building type has them", () => {
  assert.deepEqual(wallFields("home", 18), { type: 1, count: 5 });
  assert.equal(wallFields("plain", 30).type, 0);
  assert.equal(wallFields("office", 1.5).type, 0);
  assert.equal(wallFields(undefined, 20).type, 1);
});

test("the window code finds its places in the shader", () => {
  const material = {}, night = { value: 0 };
  addWindows(material, night);
  const shader = { uniforms: {}, vertexShader: "void main() {\n}", fragmentShader: "void main() {\n#include <color_fragment>\n}" };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.windowNight, night);
  assert.match(shader.vertexShader, /vFacade = facade/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+=/);
});

test("shade lies outside the walls in either drawing direction and fades to nothing", () => {
  const ring = [[0, 0], [10, 0], [10, 8], [0, 8]];
  for (const points of [ring, [...ring].reverse()]) {
    const geo = shadeGeometry({ Geometry, Attribute }, [{ kind: "building", rings: [points], height: 12 }], 1);
    const p = geo.getAttribute("position"), c = geo.getAttribute("color");
    assert.equal(p.count, 8);
    for (let i = 0; i < p.count; i++) {
      const outside = p.getX(i) < 0 || p.getX(i) > 10 || -p.getZ(i) < 0 || -p.getZ(i) > 8;
      assert.equal(c.getW(i) === 0, outside);
    }
  }
  const deck = { kind: "deck", raise: 1, width: 9, rings: [[[0, 0, 0], [20, 0, 1], [60, 0, 1]]] };
  assert.equal(shadeGeometry({ Geometry, Attribute }, [deck], 1).getAttribute("position").count, 8);
  assert.equal(shadeGeometry({ Geometry, Attribute }, [{ ...deck, raise: 0 }], 1).getAttribute("position").count, 0);
});

test("lane arrows are used only when every lane is understood", () => {
  assert.deepEqual(laneArrows("left|through|through;slight_right"), [["left"], ["through"], ["through", "right"]]);
  assert.deepEqual(laneArrows("left||"), [["left"], [], []]);
  for (const bad of ["", "none|none", "left|<b>", null, "x".repeat(200)]) assert.equal(laneArrows(bad), null);
  const both = roadWay({ highway: "primary", "turn:lanes": "left|through" });
  assert.equal(both.arrows["1"], null, "a two-way road does not say whose lanes these are");
});

test("a junction is called signalled only next to a registered traffic light", () => {
  assert.ok(signalPoint({ highway: "traffic_signals" }) && signalPoint({ highway: "crossing", crossing: "traffic_signals" }));
  assert.ok(!signalPoint({ highway: "crossing", crossing: "marked" }));
  const n = new RoadNet();
  for (const [tags, points] of [[{ highway: "primary" }, [[0, -200], [0, 150], [0, 800]]], [{ highway: "secondary" }, [[-90, 150], [0, 150], [90, 150]]]])
    n.add({ ...roadWay(tags), scale: 1 }, points, points.map(p => p.join()));
  const say = () => { const g = new RoadGuide(); g.update(n, 0, 0, 0, 1); return g.notice(14).text; };
  assert.equal(say(), "교차로 150 m");
  n.signals = [[0, 60]];
  assert.equal(say(), "교차로 150 m");
  n.signals.push([8, 140]);
  assert.equal(say(), "신호 교차로 150 m");
});

test("map shapes are built over several frames, nearest first", async () => {
  const { SceneryMapLayer } = await import("../www/assets/map-scenery.js");
  const item = x => ({ kind: "sidewalk", rings: [[[x, 0], [x, 9]]], center: [x, 4], width: 2 }), items = [item(1), item(2), item(3)];
  const Mesh = class { constructor(geometry) { this.geometry = geometry; this.position = { set() {} }; } };
  const layer = { waiting: [...items], waitingScale: 1, meshes: new Map(), origin: { add() {} }, engine: { Geometry, Attribute, Mesh } };
  const step = budget => SceneryMapLayer.prototype.buildWaiting.call(layer, budget);
  step(0);
  assert.deepEqual([...layer.meshes.keys()], [items[0]]);
  step(0);
  step(1000);
  assert.equal(layer.meshes.size, 3);
  assert.equal(layer.waiting.length, 0);
});

test("building shade closes identically for open and closed outlines",()=>{
  const points=[[0,0],[10,0],[10,8],[0,8]];
  const shade=ring=>shadeGeometry({Geometry,Attribute},[{kind:"building",rings:[ring],height:12}],1);
  assert.deepEqual(shade(points).attributes.position.array,shade([...points,points[0]]).attributes.position.array);
});

test("building foot has bounded directional shade",()=>{
 const a=shadeGeometry({Geometry,Attribute},[{kind:"building",height:9,rings:[[[0,0],[8,0],[8,12],[0,12]]]}],1);
 const c=a.attributes.color, alpha=[];
 for(let i=0;i<c.count;i++) if(c.getW(i)>0)alpha.push(c.getW(i));
 assert.ok(Math.min(...alpha)>=.27 && Math.max(...alpha)<=.41);
 assert.ok(Math.max(...alpha)-Math.min(...alpha)>.04);
});

test("water polygons and mapped supports share a metric origin, cleared when the deck leaves",async()=>{
 const {waterMetres,waterSupports}=await import("../www/assets/map-scenery.js");
 const corner=(x,z)=>({count:1,getX:()=>x,getZ:()=>z});
 const a=waterMetres(corner(4,6),[10,20],.75);
 const b=waterMetres(corner(-6,-4),[20,10],.75);
 assert.deepEqual(a,b);
 const out=new Float32Array(8);
 const deck={kind:"deck",raise:1,piers:[[14,14]]};
 waterSupports([{...deck,raise:2,piers:[[0,0]]},deck],.75,out);
 assert.deepEqual(out.slice(0,2),a);
 assert.ok(out.slice(2).every(x=>x===1e4));
 waterSupports([],1,out);
 assert.ok(out.every(x=>x===1e4));
});
