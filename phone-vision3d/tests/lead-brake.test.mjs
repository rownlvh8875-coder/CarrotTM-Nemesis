import assert from "node:assert/strict";
import test from "node:test";
import { LeadBrake, lampSpots } from "../www/assets/lead-brake.mjs";
import { postedLimit, LimitSign } from "../www/assets/speed-limit.mjs";

const lead = (aLeadK, dRel = 30, more = {}) => ({ status: true, radar: true, dRel, vLeadK: 15, aLeadK, ...more });
function run(brake, from, to, sample, age = 20) {
  let level = 0;
  for (let t = from; t <= to; t += 20) level = brake.update(sample(t), age, t);
  return level;
}

test("a lasting deceleration lights the lamp and its end puts it out", () => {
  const brake = new LeadBrake();
  assert.equal(run(brake, 0, 200, () => lead(-2.5)), 0, "not at the first samples");
  assert.equal(run(brake, 220, 600, () => lead(-2.5)), 1);
  assert.equal(run(brake, 620, 1200, () => lead(-.8)), 1, "still slowing");
  assert.equal(run(brake, 1220, 1900, () => lead(0)), 0);
});

test("noise, a lifted foot and a camera guess do not light it", () => {
  assert.equal(run(new LeadBrake(), 0, 3000, t => lead(t % 200 < 100 ? -3 : .5)), 0);
  assert.equal(run(new LeadBrake(), 0, 3000, () => lead(-.9)), 0);
  assert.equal(run(new LeadBrake(), 0, 3000, () => lead(-3, 30, { radar: false })), 0);
  assert.equal(run(new LeadBrake(), 0, 3000, () => lead(-3), 900), 0, "old data");
  assert.equal(run(new LeadBrake(), 0, 3000, () => lead(undefined)), 0);
  assert.equal(run(new LeadBrake(), 0, 3000, () => ({ status: false })), 0);
});

test("another car does not take over the lit lamp", () => {
  const brake = new LeadBrake();
  assert.equal(run(brake, 0, 800, () => lead(-3, 40)), 1);
  brake.update(lead(-3, 18), 20, 820);
  assert.equal(brake.distance, 40, "the level still belongs to the car at 40 m");
  assert.equal(run(brake, 840, 1120, () => lead(-3, 18)), 0);
  assert.equal(brake.distance, 18);
  assert.equal(run(brake, 1140, 1700, () => lead(-3, 18)), 1, "until it brakes by its own measure");
});

test("a radar that loses the car for a sample does not make the lamp blink", () => {
  const brake = new LeadBrake();
  run(brake, 0, 800, () => lead(-3, 27));
  for (const lost of [{ status: false }, lead(0, 70)]) {
    assert.equal(run(brake, 820, 900, () => lost), 1);
    assert.equal(run(brake, 920, 1200, () => lead(-3, 27)), 1);
    brake.last.now = 800;
  }
  assert.equal(run(brake, 1220, 1700, () => ({ status: false })), 0, "but it is not kept");
});

test("lamp spots come from the shape", () => {
  const points = [[-.8, .9, 0], [.8, .9, .02], [.5, .7, 0], [-.5, .7, 0]];
  const spots = lampSpots({ count: 4, getX: i => points[i][0], getY: i => points[i][1], getZ: i => points[i][2] });
  assert.ok(Math.abs(spots.x - .64) < 1e-9 && Math.abs(spots.y - .8) < 1e-9 && spots.z === .02);
  assert.equal(lampSpots(undefined), null);
});

test("the limit is shown only while navigation reports a posted one", () => {
  assert.equal(postedLimit({ activeCarrot: 2, nRoadLimitSpeed: 80 }, 100), 80);
  for (const [man, age] of [[{ activeCarrot: 0, nRoadLimitSpeed: 30 }, 100], [{ activeCarrot: 1, nRoadLimitSpeed: 30 }, 100],
    [{ activeCarrot: 2, nRoadLimitSpeed: 80 }, 1600], [{ activeCarrot: 2, nRoadLimitSpeed: 0 }, 100],
    [{ activeCarrot: 2, nRoadLimitSpeed: 87 }, 100], [{ activeCarrot: 2, nRoadLimitSpeed: 200 }, 100],
    [{ activeCarrot: 2 }, 100], [undefined, 100], [{ activeCarrot: 2, nRoadLimitSpeed: 80 }, Infinity]])
    assert.equal(postedLimit(man, age), null, JSON.stringify([man, age]));
});

test("the sign turns red above the limit without flickering around it", () => {
  const classes = new Set(), attributes = {};
  const root = { textContent: "", hidden: true, classList: { contains: c => classes.has(c), toggle: (c, v) => v ? classes.add(c) : classes.delete(c) },
    getAttribute: k => attributes[k], setAttribute: (k, v) => { attributes[k] = v; } };
  const sign = new LimitSign(root), over = speed => (sign.update(80, speed), classes.has("over"));
  assert.deepEqual([80, 82, 83, 82, 81, 80, 82].map(over), [false, false, true, true, true, false, false]);
  assert.deepEqual([root.textContent, root.hidden], ["80", false]);
  over(95); sign.update(null, 95);
  assert.deepEqual([root.hidden, classes.has("over")], [true, false]);
});

test("repainting one radar observation cannot confirm braking",()=>{
  const b=new LeadBrake();
  for(let t=0;t<=380;t+=10) assert.equal(b.update(lead(-2),t,1000+t),0);
  assert.equal(b.update(lead(-2),0,1400),0);
});

import {brakeBloom} from "../www/assets/lead-brake.mjs";
test("brake bloom is bounded and dims faster than the core",()=>{
 for(const night of [false,true]){
   assert.equal(brakeBloom(0,night),0);
   assert.ok(brakeBloom(.5,night)<.5*brakeBloom(1,night));
   assert.ok(brakeBloom(1,night)<1);
 }
 assert.ok(brakeBloom(1,true)>brakeBloom(1,false));
});
