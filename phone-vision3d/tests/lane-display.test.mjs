import assert from 'node:assert/strict';
import test from 'node:test';
import { LaneDisplay, LaneMotion, LaneStability, ModelFrameClock } from '../www/assets/lane-display.js';

function frame(offset, ...probs) {
  return probs.map((prob, index) => ({
    index, prob, xf: [0, 20, 40], yl: Array(3).fill(5.25 - 3.5 * index + offset), zu: [0, 0, 0],
  }));
}
const drawn = (lines, i = 0) => lines?.[i]?.prob >= 0.5;

test('LaneStabilityTest geometry, deadlines, identity and confidence', () => {
  const s = new LaneStability();
  const a = frame(0, 0.9, 0.9, 0.9, 0.4);
  assert.equal(s.update(a, 1000, 1000), a);
  assert.ok(!drawn(a, 3));
  assert.equal(s.update(a, 1050, 1050), a);
  let out = s.update(frame(0, 0.45, 0.9, 0.9, 0.4), 1100, 1100);
  assert.ok(drawn(out) && !drawn(out, 3));
  assert.equal(out[0].yl[0], 5.25);
  const weak = frame(0.8, 0.1, 0.9, 0.9, 0.4);
  out = s.update(weak, 1150, 1150);
  assert.equal(out[0].prob, 0.5);
  assert.equal(out[0].yl[0], 5.25);
  assert.equal(out[1], weak[1]);
  assert.equal(weak[0].prob, 0.1);
  assert.equal(s.update(weak, 1549, 1150), out);
  assert.ok(!drawn(s.update(weak, 1550, 1150)));
  assert.ok(!drawn(s.update(frame(0, 0.45, 0.9, 0.9, 0.4), 1600, 1600)));
  assert.ok(drawn(s.update(frame(0, 0.55, 0.9, 0.9, 0.4), 1650, 1650)));
  const broken = frame(0, 0.9, 0.9, 0.9, 0.4);
  broken[2].yl = [1];
  out = s.update(broken, 1700, 1700);
  assert.equal(out[2].yl.length, 3);
  assert.equal(out[2].prob, 0.5);
  assert.ok(!drawn(s.update(frame(0, 0.45, 0.9, 0.9, 0.4), 5000, 5000)));
  assert.equal(s.update(null, 5100, 5100), null);
  assert.equal(s.update(frame(0, 0.45, 0.9, 0.9, 0.4), 5200, 5200)[0].prob, 0.45);
});

test('LaneStabilityTest producer and draw clocks, identical and speed-only updates', () => {
  const s = new LaneStability();
  const low = frame(0, 0.49);
  const high = frame(0, 0.51);
  assert.ok(!drawn(s.update(low, 0, 3000)));
  for (let i = 1; i <= 40; i++) {
    assert.ok(drawn(s.update(i % 2 ? high : low, i * 50, 3000 + i * 50)));
  }
  for (let i = 1; i <= 24; i++) {
    assert.ok(drawn(s.update(low, 2000 + i * 50, 5000 + i * 50)));
  }
  const speedOnly = low.slice();
  assert.ok(drawn(s.update(speedOnly, 4190, 6200)));
  assert.ok(!drawn(s.update(speedOnly, 4201, 6200)));
  assert.ok(!drawn(s.update(low, 4250, 7250)));
  s.update(high, 5000, 9000);
  s.update(frame(0, 0.1), 5010, 9010);
  assert.ok(!drawn(s.update(low, 5410, 9410)));
});

function curve(offset) {
  const xf = [0, 10, 20, 30, 40];
  return [{ index: 0, xf, yl: xf.map(x => x * 0.08 + offset + 1.8), zu: xf.map(() => 0), prob: 0.92 }];
}
function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-5, 'got ' + actual + ', expected ' + expected);
}

test('MotionFilterTest observation grid, membership, jumps and independent transitions', () => {
  const motion = new LaneMotion();
  const a = curve(0);
  const b = curve(0.3);
  b[0].prob = 0.72;
  assert.equal(motion.update(a, 100), a);
  const shown = motion.update(b, 200);
  close(shown[0].yl[0], 1.95);
  assert.equal(shown[0].prob, 0.72);
  close(b[0].yl[0], 2.1);
  assert.equal(motion.update(b, 250), b);
  const equivalent = curve(0.3);
  equivalent[0].prob = 0.72;
  assert.equal(motion.update(equivalent, 300), b);
  assert.equal(motion.update(null, 2150), null);
  assert.equal(motion.update(a, 2160), a);
  assert.equal(motion.update(b, 4000), b);
  assert.equal(motion.update(a, 3800), a);
  assert.equal(motion.update(b, 3800), b);
  motion.reset();
  motion.update(a, 4000);
  const off = curve(0.12);
  off[0].prob = 0.4;
  assert.equal(motion.update(off, 4100), off);
  assert.equal(motion.update(b, 4200), b);
  const jump = curve(4);
  assert.equal(motion.update(jump, 4400), jump);
  motion.reset();
  motion.update(a, 0);
  const shifted = curve(0.3);
  shifted[0].xf = shifted[0].xf.map(x => x + 2);
  shifted[0].yl = shifted[0].yl.map(y => y + 0.16);
  const grid = motion.update(shifted, 100);
  assert.equal(grid[0].xf, shifted[0].xf);
  close(grid[0].yl[1], 2.91);
  assert.equal(grid[0].yl[4], shifted[0].yl[4]);
  const malformed = curve(0.3);
  malformed[0].xf[2] = malformed[0].xf[1];
  assert.equal(motion.update(malformed, 200), malformed);
  for (const extraDraw of [false, true]) {
    motion.reset();
    motion.update(a, 1000);
    motion.update(b, 1100);
    if (extraDraw) motion.update(b, 1120);
    close(motion.update(b, 1140)[0].yl[0], 2.07);
  }
  motion.reset();
  motion.update(a, 1000, 100000);
  motion.update(b, 1200, 100200);
  for (let i = 1; i <= 7; i++) {
    const copy = curve(0.3);
    const line = motion.update(copy, 1200 + i * 33, 100200 + i * 33)[0];
    if (i >= 6) close(line.yl[0], 2.1);
  }
});

test('MotionFilterTest low-rate cadence, lag and alternating 20 cm jitter', () => {
  const motion = new LaneMotion();
  let square = 0;
  for (let i = 0; i < 120; i++) {
    const lateral = motion.update(curve(i % 2 === 0 ? 0.2 : -0.2), i * 100)[0].yl[0] - 1.8;
    if (i >= 20) square += lateral * lateral;
  }
  close(Math.sqrt(square / 100), 1 / 15);
  const javaMetrics = [[5, 20, 0.075], [5, 30, 0.084], [10, 20, 0.025], [10, 30, 0.034]];
  for (const [sourceHz, displayHz, expectedLag] of javaMetrics) {
    motion.reset();
    let sample = -1, raw, previous, maxLag = 0;
    let sum = 0, squares = 0, steps = 0, moving = 0;
    for (let tick = 0; tick <= displayHz * 6; tick++) {
      const now = Math.round(tick * 1000 / displayHz);
      const at = Math.floor(now * sourceHz / 1000) * (1000 / sourceHz);
      if (at !== sample) {
        raw = curve(at * 0.0005);
        sample = at;
      }
      const displayed = motion.update(raw, 10000 + now, 200000 + sample)[0].yl[0];
      assert.ok(displayed <= raw[0].yl[0] + 0.0001);
      if (now > 1000) {
        const step = displayed - previous;
        assert.ok(step >= -0.0001);
        sum += step;
        squares += step * step;
        steps++;
        if (step > 0.00001) moving++;
        maxLag = Math.max(maxLag, 1.8 + now * 0.0005 - displayed);
      }
      previous = displayed;
    }
    const mean = sum / steps;
    assert.ok(Math.sqrt(Math.max(0, squares / steps - mean * mean)) / mean < 0.60);
    assert.ok(moving >= steps * 0.90);
    assert.equal(Number(maxLag.toFixed(3)), expectedLag);
    assert.equal(motion.update(raw, 16240, 206000), raw);
    assert.equal(motion.update(raw, 16300, 206000), raw);
    const restored = curve(sample * 0.0005 + 0.25);
    const resumed = motion.update(restored, 16335, 206335)[0].yl[0];
    assert.ok(resumed > raw[0].yl[0] && resumed < restored[0].yl[0]);
  }
});

test('live, replay and sim source clocks and expiry between model deliveries', () => {
  const display = new LaneDisplay();
  for (const origin of [12000, 0, 4237]) {
    display.reset();
    const raw = { lanes: frame(0, 0.8, 0.8), path: {}, edges: [] };
    display.observe(raw, origin);
    assert.equal(display.paint(raw, origin), raw);
    const next = { ...raw, lanes: frame(0.4, 0.1, 0.49) };
    display.observe(next, origin + 50);
    const held = display.paint(next, origin + 50);
    assert.equal(held.lanes[0].yl, raw.lanes[0].yl);
    assert.equal(held.lanes[0].prob, 0.5);
    assert.equal(held.path, raw.path);
    assert.equal(held.edges, raw.edges);
    assert.ok(drawn(display.paint(next, origin + 449).lanes));
    assert.ok(!drawn(display.paint(next, origin + 450).lanes));
    assert.ok(drawn(display.paint(next, origin + 1050).lanes, 1));
    assert.ok(!drawn(display.paint(next, origin + 1051).lanes, 1));
    assert.equal(display.paint(next, origin + 1300), null);
    assert.equal(display.paint(next, origin + 1301), null);
    display.observe(next, origin + 1400);
    assert.ok(!drawn(display.paint(next, origin + 1400).lanes, 1));
    assert.equal(next.lanes[0].prob, 0.1);
    assert.equal(next.lanes[1].prob, 0.49);
  }
});

test('source switches, changing slot counts, rewinds and render gaps clear history', () => {
  const display = new LaneDisplay();
  const high = { lanes: frame(0, 0.8) };
  const low = { lanes: frame(0, 0.3) };
  display.observe(high, 150);
  display.paint(high, 150);
  display.reset();
  display.observe(low, 175);
  assert.ok(!drawn(display.paint(low, 175).lanes));
  display.observe(high, 200);
  display.paint(high, 200);
  display.observe(low, 0);
  assert.ok(!drawn(display.paint(low, 0).lanes));
  display.observe(high, 20);
  display.paint(high, 20);
  const two = { lanes: frame(0, 0.3, 0.3) };
  display.observe(two, 40);
  assert.ok(!drawn(display.paint(two, 40).lanes));
  display.observe(high, 60);
  assert.ok(drawn(display.paint(high, 60).lanes));
  display.observe(low, 1200);
  assert.ok(!drawn(display.paint(low, 1200).lanes));
  display.observe(null, 1201);
  assert.equal(display.paint(low, 1201), null);
});

test('transport heartbeats cannot promote lanes or resurrect a frozen camera after expiry', () => {
  const clock = new ModelFrameClock();
  const display = new LaneDisplay();
  const geometry = { lanes: frame(0, 0.9) };
  let independentSamples = 0;
  function receive(id, at) {
    if (at < clock.receipt) {
      display.reset();
      clock.reset();
    }
    if (clock.accept(id, at)) {
      independentSamples++;
      display.observe(geometry, at);
    }
    return display.paint(geometry, at);
  }
  assert.equal(receive(0, 0), geometry);
  for (let t = 50; t < 1250; t += 50) assert.equal(receive(0, t), geometry);
  assert.equal(receive(0, 1250), null);
  assert.equal(receive(0, 1800), null);
  assert.equal(independentSamples, 1);
  assert.equal(clock.frameAt, 0);
  assert.equal(clock.receipt, 1800);
  assert.equal(receive(1, 1850), geometry);
  assert.equal(clock.frameAt, 1850);
  display.reset(); // Hidden/resumed while the same socket re-sends the old model.
  assert.equal(receive(1, 2000), null);
  clock.reset(true); // A socket change does not restart the stale timer.
  assert.equal(clock.frameAt, 1850);
  assert.equal(clock.accept(1, 2200), true);
  clock.reset(); // A new source/socket/loop may reuse the same ID.
  assert.equal(clock.frameAt, -Infinity);
  assert.equal(receive(1, 0), geometry);
  assert.equal(receive(1, 100), geometry);
  assert.equal(receive(1, 50), geometry); // Explicit backward seek within the recording.
  assert.equal(independentSamples, 4);
  assert.ok(clock.accept(0xffffffff, 90));
  assert.ok(clock.accept(0, 120));
  // Older NDJSON recordings omit frameId entirely.
  assert.ok(clock.accept(undefined, 180));
  assert.ok(clock.accept(undefined, 240));
});

test('small alternating edge and lane motion is damped without changing measurements',()=>{
  const display=new LaneDisplay();
  const push=(d,t)=>{
    const raw={lanes:frame(d,.9),edges:[{...frame(d,.9)[0],std:.2}]};
    display.observe(raw,t);
    return [raw,display.paint(raw,t+10)];
  };
  push(0,100);push(.08,150);
  const [raw,shown]=push(0,200);
  assert.equal(raw.edges[0].yl[0],5.25);
  assert.ok(shown.edges[0].yl[0]>5.25 && display.raw[0].yl[0]>5.25);
  assert.equal(push(-.08,250)[1].edges[0].yl[0],5.17);
  assert.equal(push(1,300)[1].edges[0].yl[0],6.25);
  assert.equal(push(0,700)[1].edges[0].yl[0],5.25);
});
