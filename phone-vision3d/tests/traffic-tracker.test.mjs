import test from "node:test";
import assert from "node:assert/strict";
import { TrafficTracker, trafficDefaults } from "../www/assets/traffic-tracker.mjs";
import { selectRadarTargets } from "../www/assets/radar-targets.mjs";

function car(id, xf = 30, yl = 3.5, vRel = 0, extra = {}) {
  return { id, xf, yl, vRel, lead: 0, radar: true, source: "radar", ...extra };
}
const primary = (xf, yl, vRel = 0) => car("r7", xf, yl, vRel, { lead: 1 });
function frame(tracker, ms, objects, speed = 10, path = null) {
  tracker.ingest(objects, ms, speed, path);
  return tracker.sample(ms, path);
}
function warm(tracker, objects, speed = 10) {
  let visible;
  for (let t = 0; t <= 1200; t += 50) visible = frame(tracker, t, objects, speed, () => 0);
  return visible;
}

test("measured cars do not move with a shortened, missing or sharply turning planned path", () => {
  const tracker = new TrafficTracker();
  const objects = [primary(30, 0.1), car("r8", 57)];
  const before = warm(tracker, objects);
  assert.equal(before.length, 2);
  let t = 1200;
  for (const path of [() => -8, () => -17, null, () => 0]) {
    // Geometry keeps arriving while radar misses a few frames.
    const now = frame(tracker, t += 50, [], 10, path);
    assert.deepEqual(now.map(o => o.id), before.map(o => o.id));
    now.forEach((o, i) => assert.ok(Math.abs(o.yl - before[i].yl) < 0.05));
  }
});

test("a reused ID cannot lend its motion, opacity or lead badge to a stationary reflection", () => {
  const tracker = new TrafficTracker();
  const [before] = warm(tracker, [car("r33", 90)]);
  const reflection = car("r33", 27, 5, -10, { measured: true, source: "front" });
  for (let ms = 1250; ms <= 2200; ms += 50) {
    const now = frame(tracker, ms, [{ ...reflection, xf: 27 - (ms - 1250) / 100 }]);
    assert.ok(now.every(o => o.id === before.id && o.xf > 85));
  }
  assert.equal(tracker.stats.visible, 0);
});

test("a one-frame lateral jump is ignored and a sustained new neighbour confirms separately", () => {
  const tracker = new TrafficTracker();
  const [before] = warm(tracker, [car("r8")]);
  const other = car("r8", 30, -3.5);
  const spike = frame(tracker, 1250, [other]);
  assert.equal(spike.length, 1);
  assert.equal(spike[0].yl, 3.5);
  const back = frame(tracker, 1300, [car("r8")]);
  assert.equal(back[0].id, before.id);
  assert.equal(back[0].yl, 3.5);
  let now;
  for (let ms = 1350; ms <= 2400; ms += 50) now = frame(tracker, ms, [other]);
  assert.equal(now.length, 1);
  assert.notEqual(now[0].id, before.id);
  assert.equal(now[0].yl, -3.5);
});

test("a swap of radar IDs and a handoff to vision keep physical identities in both orders", () => {
  for (const reverse of [false, true]) {
    const tracker = new TrafficTracker();
    const positions = [car("r1", 20, 3), car("r2", 22, -3)];
    const ids = warm(tracker, positions).map(o => o.id);
    const swapped = [car("r2", 20, 3), car("r1", 22, -3)];
    const visible = frame(tracker, 1250, reverse ? swapped.reverse() : swapped);
    assert.deepEqual(visible.map(o => o.id), ids);
    const vision = car(null, 20, 3, 0, { radar: false, vision: true, source: "vision" });
    assert.deepEqual(frame(tracker, 1300, [vision, car("r1", 22, -3)]).map(o => o.id), ids);
    assert.equal(tracker.tracks.size, 2);
  }
});

test("a genuine lead change is immediate and the old car is never dragged to the new range", () => {
  const tracker = new TrafficTracker();
  const [previous] = warm(tracker, [primary(60, 0)]);
  const visible = frame(tracker, 1250, [primary(12, 0, -10)]);
  const lead = visible.filter(o => o.lead === 1);
  assert.equal(lead.length, 1);
  assert.notEqual(previous.id, lead[0].id);
  assert.equal(lead[0].xf, 12);
  assert.ok(visible.every(o => o.xf < 13 || o.xf > 58));
});

test("the same liveTracks packet and unmeasured predictions cannot confirm motion", () => {
  const tracker = new TrafficTracker();
  const point = { dRel: 18, yRel: -3, vRel: 0, measured: true, trackId: 4, radarSource: "front" };
  for (let t = 0; t <= 1000; t += 50) {
    const result = selectRadarTargets({ liveTracks: { points: [{ ...point, measured: t < 300 }] },
      tracksAgeS: t < 300 ? t / 1000 : 0 }, trafficDefaults);
    assert.deepEqual(frame(tracker, t, result.objects), []);
  }
  assert.equal(tracker.tracks.size, 0);
});

test("a confirmed stopped queue and a stationary primary remain visible, unverified roadside posts do not", () => {
  const tracker = new TrafficTracker();
  const side = car("r3", 24, 3, 0, { vision: true, source: "fusion" });
  const post = car("r5", 28, -4, 0);
  const now = warm(tracker, [primary(8, 0), side, post], 0);
  assert.deepEqual(now.map(o => o.xf), [8, 24]);
  tracker.showStationary = true;
  const all = frame(tracker, 1250, [primary(8, 0), side, post], 0);
  assert.ok(all.some(o => o.xf === 28 && o.marker));
});

test("sparse secondary returns cannot add up to an established vehicle", () => {
  const tracker = new TrafficTracker();
  for (let ms = 0; ms <= 1500; ms += 50) {
    const occasional = ms % 250 === 0 ? [car("r2", 35, 1, 0, { lead: 2 })] : [];
    assert.deepEqual(frame(tracker, ms, occasional), []);
  }
});

test("total packet loss expires cars, even when no empty radar frame arrives", () => {
  const tracker = new TrafficTracker();
  warm(tracker, [primary(20, 0)]);
  assert.equal(tracker.sample(1350).length, 1);
  assert.deepEqual(tracker.sample(1900), []);
  assert.equal(tracker.tracks.size, 0);
  tracker.reset();
  assert.deepEqual(tracker.sample(0), []);
  assert.equal(tracker.stats.total, 0);
});

test("a real cut-in remains continuous and the filter is stable at 10 fps", () => {
  const tracker = new TrafficTracker();
  const [a] = warm(tracker, [car("r5", 30, 3.5)]);
  let last = a;
  for (let i = 1; i <= 45; i++) {
    const x = 30 + i * 0.4;
    const y = Math.max(0, 3.5 - i * 0.15);
    const visible = frame(tracker, 1200 + i * 100, [car("r5", x, y, 4, { lead: y < 1 ? 1 : 0 })]);
    assert.equal(visible.length, 1);
    const [now] = visible;
    assert.equal(now.id, a.id);
    assert.ok(Math.abs(now.xf - last.xf) < 0.8 && Math.abs(now.yl - last.yl) < 0.5);
    last = now;
  }
  assert.ok(Math.abs(last.xf - 48) < 1 && Math.abs(last.yl) < 0.25);
});

test("weak vision-only estimates keep the lead range until there is enough evidence for a body", () => {
  const tracker = new TrafficTracker();
  function vision(prob) {
    return car(null, 22, 0, 0, { radar: false, vision: prob >= 0.5, prob, lead: 1, source: "vision" });
  }
  const [estimate] = warm(tracker, [vision(0.43)], 0);
  assert.equal(estimate.lead, 1);
  assert.equal(estimate.rangeOnly, true);
  assert.equal(estimate.xf, 22);
  for (let t = 1250; t <= 1350; t += 50) {
    assert.equal(frame(tracker, t, [vision(0.53)], 0)[0].rangeOnly, true);
  }
  const [confirmed] = frame(tracker, 1400, [vision(0.53)], 0);
  assert.equal(confirmed.rangeOnly, false);
  assert.equal(confirmed.id, estimate.id);
  assert.equal(frame(tracker, 1450, [vision(0.4)], 0)[0].rangeOnly, false);
  tracker.reset();
  assert.equal(frame(tracker, 1500, [vision(0.9)], 0)[0].rangeOnly, false);
  tracker.reset();
  tracker.setNoise("low");
  assert.equal(frame(tracker, 1550, [vision(0.4)], 0)[0].rangeOnly, false);
});

test("a centred cruise-control lead tolerates sudden changes in path coverage", () => {
  const tracker = new TrafficTracker();
  const lead = { ...primary(30, 0), id: "r0", onPath: true };
  const [first] = warm(tracker, [lead]);
  let ms = 1200;
  for (const path of [() => -8, () => -18, null, () => 0]) {
    const [now] = frame(tracker, ms += 50, [lead], 10, path);
    assert.equal(now.id, first.id);
    assert.ok(Math.abs(now.yl - first.yl) < 0.5);
  }
});

test("stationary speed from the sender takes precedence over a delayed ego speed", () => {
  const tracker = new TrafficTracker();
  const side = car("r5", 24, 3, -4, { vLead: 0.1 });
  assert.deepEqual(warm(tracker, [side], 9), []);
  assert.equal(tracker.stats.hiddenStationary, 1);
});

test("an older raw packet cannot replace a new fused lead even if the raw ID differs", () => {
  const tracker = new TrafficTracker();
  const [before] = warm(tracker, [primary(22, 0)]);
  const raw = car("r3", 22, 0, 0, { rawAgeMs: 110, measured: true, source: "front" });
  const [after] = frame(tracker, 1250, [raw]);
  assert.equal(tracker.tracks.size, 1);
  assert.equal(after.id, before.id);
  assert.equal(after.lead, 1);
  assert.equal(after.source, "radar");
});

test("a genuine measured raw neighbour survives 10 Hz input, brief packet loss and a new radar slot", () => {
  const tracker = new TrafficTracker();
  let result;
  for (let t = 0; t <= 1800; t += 50) {
    const raw = car(t < 1400 ? "r1" : "r9", 30, 3, 0,
      { rawAgeMs: t % 100, measured: true, source: "front" });
    const now = frame(tracker, t, t >= 1200 && t < 1400 ? [] : [raw]);
    if (t === 1100) result = now[0];
    if (t >= 1100) assert.equal(now[0].id, result.id);
  }
  assert.equal(tracker.tracks.size, 1);
  assert.equal(tracker.stats.relinked, 1);
});

test("highway motion is predicted from relative speed, including during a short dropout", () => {
  const tracker = new TrafficTracker();
  let id;
  for (let t = 0; t <= 3500; t += 50) {
    const x = 110 - 25 * t / 1000;
    const [now] = frame(tracker, t, t >= 1000 && t < 1200 ? [] : [primary(x, 0, -25)], 30);
    id ??= now.id;
    assert.equal(now.id, id);
    if (t > 400) assert.ok(Math.abs(now.xf - x - 2.5) < 2, "bounded error at the 100 ms display delay");
  }
});

test("a new stream, clock reversal and repeated packets never transfer the old confirmation", () => {
  const tracker = new TrafficTracker();
  warm(tracker, [car("r8")]);
  assert.deepEqual(frame(tracker, 0, [car("r8")]), []);
  for (let i = 0; i < 10; i++) frame(tracker, 0, [car("r8")]);
  assert.equal(tracker.tracks.size, 1);
  assert.equal([...tracker.tracks.values()][0].hits, 1);
  tracker.reset();
  assert.equal(tracker.tracks.size, 0);
  assert.equal(tracker.stats.visible, 0);
});

test("fading echoes yield to a confirmed body without touching the lead or another lane", () => {
  const tr = new TrafficTracker();
  const near = (y, extra = {}) => ({
    px: 32, py: y, vx: 1, opacity: 1, bodyLimit: 1, lead: 0, everShown: true,
    overlapUntil: 0, created: 1, ...extra,
  });
  const leader = near(0, {lead: 1});
  const echo = near(1.43, {lost: true});
  const adjacent = near(3.3);
  const passing = near(-1.68, {vx: 4});
  tr.suppressOverlaps([echo, adjacent, leader, passing], 1000);
  assert.equal(leader.bodyLimit, 1);
  assert.equal(adjacent.bodyLimit, 1);
  assert.ok(passing.bodyLimit > .3 && passing.bodyLimit < 1);
  assert.equal(echo.bodyLimit, 0);
  assert.equal(echo.py, 1.43);
  assert.equal(tr.stats.overlapHidden, 1);
});

test("a one-sample highlight cannot erase an established neighbour near the footprint boundary", () => {
  const tr = new TrafficTracker();
  const car = {px: 6.1, py: 1.08, opacity: 1, lead: 0, everShown: true, bodyLimit: 1};
  const lead = {...car, px: 7.65, py: -.40, opacity: 0, lead: 1};
  tr.suppressOverlaps([car, lead], 100);
  assert.equal(car.bodyLimit, 1);
  lead.opacity = .85;
  tr.suppressOverlaps([lead, car], 250);
  assert.ok(car.bodyLimit > .25 && car.bodyLimit < .5);
  assert.equal(lead.bodyLimit, 1);
});

test("posts and rails beside a fast car never become cars, a passing car does", () => {
  const tracker = new TrafficTracker(), vEgo = 30, seen = new Set();
  for (let t = 0; t < 12000; t += 50) {
    const points = [];
    for (let i = 0; i < 24; i++) for (const side of [-1, 1]) {
      const dRel = 90 - ((vEgo * t / 1000 + i * 4) % 96), yRel = side * (5.6 + i % 3 * .8);
      if (dRel < 3) continue;
      points.push({ trackId: 100 + i * 2 + (side > 0), dRel, yRel, vRel: -vEgo * dRel / Math.hypot(dRel, yRel), measured: true });
    }
    points.push({ trackId: 7, dRel: 40, yRel: 3.5, vRel: -2, measured: true });
    const { objects } = selectRadarTargets({ radarState: {}, liveTracks: { points }, tracksAgeS: .02, vEgo }, trafficDefaults);
    for (const o of frame(tracker, t, objects, vEgo, () => 0)) seen.add(Math.abs(o.yl - 3.5) < .4 && Math.abs(o.xf - 40) < 2 ? "car" : "ghost");
  }
  assert.deepEqual([...seen], ["car"]);
});
