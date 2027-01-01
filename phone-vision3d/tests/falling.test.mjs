import assert from "node:assert/strict";
import test from "node:test";
import { dry, Falling, fallingDemo, fallingNow, greyShare, greySky } from "../www/assets/falling.mjs";
import { themes } from "../www/assets/fsd-look.mjs";

const answer = more => ({ weather_code: 0, precipitation: 0, snowfall: 0, cloud_cover: 0, ...more });
test("only rain and snow that the service names fall", () => {
  for (const code of [0, 1, 2, 3, 45, 48, undefined, 12345]) assert.equal(fallingNow(answer({ weather_code: code })).kind, null);
  for (const code of [51, 61, 65, 80, 95]) assert.equal(fallingNow(answer({ weather_code: code })).kind, "rain");
  for (const code of [71, 75, 77, 86]) assert.equal(fallingNow(answer({ weather_code: code })).kind, "snow");
  assert.equal(fallingNow(undefined).kind, null);
});
test("more millimetres are more rain, within 0 and 1", () => {
  const of = (weather_code, precipitation) => fallingNow(answer({ weather_code, precipitation })).amount;
  assert.ok(of(61, .1) < of(63, .1) && of(63, .1) < of(65, .1) && of(61, .1) < of(61, 1.2));
  assert.equal(of(65, 40), 1);
  assert.equal(fallingNow(answer({ weather_code: 71, snowfall: NaN })).amount, .2);
});
test("a dry clear sky keeps the colours, rain greys a copy", () => {
  const before = JSON.stringify(themes), look = { ...themes.light, step: 3 };
  assert.equal(greySky(look, true, greyShare(dry)), look);
  assert.equal(greyShare(fallingNow(answer({ weather_code: 2, cloud_cover: 60 }))), 0);
  const grey = greySky(look, true, greyShare({ kind: "rain", amount: 1, cloud: 1 }));
  assert.notEqual(grey.sky, look.sky); assert.notEqual(grey.step, look.step);
  assert.equal(JSON.stringify(themes), before);
});
test("it starts and ends softly, one kind after the other, never in a tunnel", () => {
  const scene = { add() {} }, falling = new Falling(scene), run = (what, more, s) => { let wet; for (let i = 0; i < s * 30; i++) wet = falling.update(what, { speed: 20, ...more }, 1 / 30); return wet; };
  const rain = { kind: "rain", amount: .7, cloud: 1 }, snow = { ...rain, kind: "snow" };
  assert.equal(run(dry, {}, 1), 0); assert.equal(falling.mesh.visible, false);
  run(rain, {}, .2); assert.ok(falling.level > 0 && falling.level < .2);
  const wet = run(rain, {}, 5); assert.ok(wet > .6 && wet <= 1); assert.equal(falling.kind, "rain");
  run(snow, {}, .1); assert.equal(falling.kind, "rain");
  run(snow, {}, 5); assert.equal(falling.kind, "snow");
  run(snow, { shown: 0 }, 3); assert.equal(falling.mesh.visible, false);
  run(rain, { quality: "high" }, 5); const many = falling.geometry.drawRange.count;
  run(rain, { quality: "low" }, .1); assert.ok(falling.geometry.drawRange.count < many / 2);
});
test("the simulated drive has dry road, rain and snow", () => {
  assert.deepEqual([10, 78, 95, 108, 118].map(t => fallingDemo(t).kind), [null, "rain", null, "snow", null]);
});

import {weatherHaze} from "../www/assets/falling.mjs";
test("mist does not create rain, and the distance haze releases under cover",()=>{
 for(const code of [45,48]){
   const fog=fallingNow({weather_code:code});
   assert.equal(fog.kind,null);
   let amount=0;
   for(let i=0;i<60;i++) amount=weatherHaze(fog,false,amount,.05);
   assert.ok(amount>.95 && amount<1);
   assert.ok(weatherHaze(fog,true,amount,.1)<weatherHaze(dry,false,amount,.1));
   assert.equal(weatherHaze(dry,false,0,.1),0);
 }
});
