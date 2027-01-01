import assert from "node:assert/strict";
import test from "node:test";
import { CutIn, CutInWay, mergeLine } from "../www/assets/cut-in.mjs";
import { duskAmount, duskLook } from "../www/assets/dusk.mjs";
import { themes } from "../www/assets/fsd-look.mjs";

const straight = () => 0;
function drive(place, { centre = straight, steady = () => true, speed = 20, step = 33, seconds = 12, more = {} } = {}) {
  const cut = new CutIn(), told = [];
  let was = null;
  for (let t = 0; t < seconds * 1000; t += step) {
    const at = place(t / 1000);
    const cars = at ? [{ id: 7, xf: at[0], yl: at[1], vAbs: 21, opacity: 1, lead: 0, observation: { radar: true, lost: false }, ...more }] : [];
    const now = cut.update(cars, centre, { speed, steady: steady(t / 1000) }, t);
    if (now && !was) told.push({ at: t / 1000, side: now.side, yl: at[1] });
    if (!now && was) told.at(-1).until = t / 1000;
    was = now;
  }
  return told;
}
const ease = s => { s = Math.max(0, Math.min(1, s)); return s * s * (3 - 2 * s); };
const merge = side => t => [18, side * 3.5 * (1 - ease((t - 3) / 3.5))];

test("a car coming over is told before it is in the lane, and no longer once it is there", () => {
  for (const side of [1, -1]) {
    const [one, ...rest] = drive(merge(side));
    assert.equal(rest.length, 0);
    assert.equal(one.side, side);
    assert.ok(Math.abs(one.yl) > 1.4, "still beside: " + one.yl);
    assert.ok(one.until < 7);
  }
  assert.equal(drive(merge(1), { step: 100 }).length, 1, "at ten pictures a second as well");
});
test("staying beside, swaying, passing, leaving and bends are no cut-in", () => {
  assert.deepEqual(drive(() => [18, 3.5]), []);
  assert.deepEqual(drive(t => [18, 3.4 + .25 * Math.sin(t * 2)]), []);
  assert.deepEqual(drive(t => [2 + 5 * t, -3.5]), []);
  assert.deepEqual(drive(t => [18, 3.5 * ease((t - 3) / 3)], { more: { lead: 0 } }), []);
  // Own way and car swing together through a bend.
  assert.deepEqual(drive(t => [30, 3.5 + 4 * Math.sin(t)], { centre: () => 0 }).length > 0, true, "the check itself sees the swing");
  let now = 0;
  assert.deepEqual(drive(t => { now = t; return [30, 3.5 + 4 * Math.sin(t)]; }, { centre: () => 4 * Math.sin(now) }), []);
});
test("nothing without a radar measurement, while the own car changes lanes, or when slow", () => {
  assert.deepEqual(drive(merge(1), { more: { observation: { radar: false } } }), []);
  assert.deepEqual(drive(merge(1), { more: { oncoming: true } }), []);
  assert.deepEqual(drive(merge(1), { steady: () => false }), []);
  assert.deepEqual(drive(merge(1), { speed: 1 }), []);
  assert.deepEqual(drive(merge(1), { centre: null }), []);
});
test("a car that turns back is dropped, one that vanishes at once", () => {
  const back = drive(t => [18, t < 3 ? 3.5 : t < 4.4 ? 3.5 - 1.1 * (t - 3) : 1.96 + Math.min(1.5, (t - 4.4) * 1.2)]);
  assert.ok(back.length <= 1);
  if (back.length) assert.ok(back[0].until < 5.6);
  const gone = drive(t => t < 4.8 ? merge(1)(t) : null);
  assert.ok(gone.length === 1 && gone[0].until <= 4.9);
});
test("the drawn way starts at the car and ends in the middle of the own lane", () => {
  const car = { xf: 20, yl: 3.5 }, bend = x => x / 50;
  assert.deepEqual(mergeLine(car, bend, 0, 20), [20, 3.5]);
  assert.ok(Math.abs(mergeLine(car, bend, 1, 20)[1] - .8) < 1e-9);
});
test("evening light comes only with a low sun and leaves the theme alone", () => {
  assert.equal(duskAmount(40, true), 0);
  assert.equal(duskAmount(-40, false), 0);
  assert.equal(duskAmount(1, true), 1);
  assert.equal(duskAmount(NaN, true), 0);
  const before = JSON.stringify(themes), noon = duskLook(themes.light, true, 45), late = duskLook(themes.light, true, 2);
  assert.equal(noon.sky.toUpperCase(), themes.light.sky);
  assert.notEqual(late.sky, noon.sky);
  assert.equal(JSON.stringify(themes), before);
});

test("merge ribbon follows a bend and vanishes with the track", () => {
  const bend = x => x * x / 200, car = { id: 1, xf: 20, yl: 5, opacity: 1 };
  const [x,y] = mergeLine(car,bend,.5,20);
  assert.equal(y-bend(x),1.5);
  const ribbon = new CutInWay({add(){}}, 0xff0000);
  const place = (x,y,v) => v.set(x,0,y);
  ribbon.update(car,bend,15,.1,place);
  assert.ok(ribbon.mesh.visible);
  ribbon.update(null,bend,15,.016,place);
  assert.equal(ribbon.mesh.visible,false);
  ribbon.update(car,x=>x>30?NaN:bend(x),15,.1,place);
  assert.equal(ribbon.mesh.visible,false);
});
