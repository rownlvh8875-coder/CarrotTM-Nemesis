import test from "node:test";
import assert from "node:assert/strict";
import { carLight, NightLights } from "../www/assets/night-lights.mjs";
import { cityShare } from "../www/assets/map-scenery.js";
import { Backdrop } from "../www/assets/backdrop.mjs";
import { J as Color } from "../www/assets/three-runtime.js";

const car = more => ({ xf: 20, yl: 1, yaw: 0, vAbs: 15, opacity: 1, lead: 0, ...more });

test("only cars that are seen and under way have their lights on", () => {
  assert.equal(carLight(car()).coming, false);
  assert.equal(carLight(car({ vAbs: -15 })).coming, true);
  assert.equal(carLight(car({ vAbs: 0 })), null);
  assert.ok(carLight(car({ vAbs: 0, lead: 1 })), "the car ahead at a red light");
  for (const more of [{ rangeOnly: true }, { handoff: true }, { opacity: 0 }, { observation: { lost: true } }]) assert.equal(carLight(car(more)), null);
});

test("the shine lies on our side of each car, at night only", () => {
  const scene = { add() {} }, lights = new NightLights(scene, null, (x, y, at) => at.set(-y, 0, -x));
  lights.update([car()], false, 1);
  assert.equal(lights.mesh.count, 0);
  for (let i = 0; i < 20; i++) lights.update([car(), car({ xf: 60, vAbs: -15 })], true, .1);
  assert.equal(lights.mesh.count, 2);
  const m = lights.mesh.instanceMatrix.array;
  assert.ok(m[14] > -20 && m[14] < -15);
  assert.ok(lights.mesh.instanceColor.array[1] < .1 && lights.mesh.instanceColor.array[4] > .1);
  lights.update(Array.from({ length: 60 }, () => car()), true, .1);
  assert.ok(lights.mesh.count <= 16);
});

test("a town is where houses cover the ground", () => {
  const house = size => ({ kind: "building", rings: [[[0, 0], [size, 0], [size, size], [0, size]]] });
  assert.equal(cityShare([], 1), 0);
  assert.equal(cityShare(Array.from({ length: 6 }, () => house(12)), 1), 0);
  assert.equal(cityShare(Array.from({ length: 8 }, () => house(25)), 1), 1);
  assert.equal(cityShare([{ kind: "road", rings: [[[0, 0], [900, 0], [900, 900]]] }], 1), 0);
});

test("the ground changes slowly between town and country, the first time at once", () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
  const back = new Backdrop({}, {}), share = back.ground.cityShare;
  back.setHaze(new Color("#000000"), new Color("#ffffff"), "#888888");
  back.setCity(null, .1);
  assert.equal(share.value, 0);
  back.setCity(1, .1);
  assert.equal(share.value, 1);
  assert.ok(back.ground.groundHaze.value[0] > .99);
  back.setCity(0, .1);
  assert.ok(share.value > .97);
});

test("wet reflections narrow, lengthen and follow the rendered road tangent",()=>{
  const lights=new NightLights({add(){}},null,(x,y,at)=>at.set(-y,0,-x));
  const cars=[car({lightYaw:Math.PI/2})];
  lights.update(cars,true,1,0);
  const m=lights.mesh.instanceMatrix.array, width=Math.abs(m[2]), length=Math.abs(m[8]), x=m[12];
  lights.update(cars,true,1,1);
  assert.ok(Math.abs(m[2])<width && Math.abs(m[8])>length && m[12]>x);
  lights.update(cars,false,1,1);
  assert.equal(lights.mesh.count,0);
});
test("daytime tunnel lighting ramps separately from the sky",()=>{
  const b=Object.create(Backdrop.prototype);
  b.ground={ownLamp:{value:0},groundDetail:{}};
  b.sky={skyCover:{value:0},skyNight:{},skyDetail:{}};
  b.setting({cover:0,night:false,tunnelLight:true},.1);
  assert.equal(b.sky.skyNight.value,0);
  assert.equal(b.ground.ownLamp.value,.4);
  b.setting({cover:0,night:false},.1);
  assert.ok(b.ground.ownLamp.value>0 && b.ground.ownLamp.value<.4);
});
