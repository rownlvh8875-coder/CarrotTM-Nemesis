import test from "node:test";
import assert from "node:assert/strict";
import { FramePace, ageAt } from "../www/assets/frame-pace.mjs";
import { LeadAway } from "../www/assets/lead-away.mjs";

/** Pictures drawn in the last second of three, and the gaps between them. */
function run(hz, options, { pace = new FramePace(), busy = () => 0, touch = false } = {}) {
  const drawn = [];
  for (let i = 0, t = 1000; t < 4000; i++) {
    if (touch) pace.touch(t);
    if (pace.due(t, options) && t >= 3000) drawn.push(t);
    t += 1000 / hz * (1 + busy(i)) + (i % 3 - 1) * .2;
  }
  return { count: drawn.length, gaps: drawn.slice(1).map((t, i) => t - drawn[i]), pace };
}
const near = (value, aim) => assert.ok(Math.abs(value - aim) <= 2, `${value} instead of ${aim}`);

test("a fast display gets 60 even pictures, a usual one all of them", () => {
  for (const [hz, aim] of [[60, 60], [90, 90], [120, 60], [144, 72]]) {
    const { count, gaps, pace } = run(hz, {});
    near(count, aim);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 2, `${hz} Hz is uneven`);
    assert.equal(pace.relaxed, false);
  }
});

test("30 pictures where little moves, all again under a finger", () => {
  for (const hz of [60, 90, 120]) {
    const calm = run(hz, { quiet: true });
    near(calm.count, 30);
    assert.equal(calm.pace.relaxed, true);
  }
  near(run(120, { quiet: true }, { touch: true }).count, 60);
  near(run(60, { limit: 30 }).count, 30);
});

test("a late picture is not followed by another wait", () => {
  const { gaps } = run(120, {}, { busy: i => i % 10 === 9 ? 1 : 0 });
  assert.ok(Math.max(...gaps) < 27, `${Math.max(...gaps)}`);
});

test("data that arrives after a picture has begun is new, and a wait is not forgotten", () => {
  assert.equal(ageAt(1004, 1000), 0);
  assert.equal(ageAt(1000, 1100), 100);
  assert.equal(ageAt(0, 1000), Infinity);
  assert.equal(ageAt(undefined, 1000), Infinity);
  // A car ahead stands for 8 s and leaves; every seventh picture finds data 3 ms newer than itself.
  const away = new LeadAway();
  let shown = false;
  for (let i = 0; i < 1400; i++) {
    const now = 1000 + i * 1000 / 120, gone = Math.max(0, (now - 9000) / 1000), age = ageAt(i % 7 ? now - 5 : now + 3, now);
    shown ||= away.update({ speed: 0, ready: age >= 0 && age < 500, age,
      lead: { status: true, radar: true, dRel: 4.3 + .75 * gone * gone, vLeadK: 1.5 * gone } }, now);
  }
  assert.equal(shown, true);
});

test("a warm display uses equal refresh steps without overspending its budget",()=>{
  for(const [hz,target] of [[60,60],[90,45],[120,60],[144,48]]){
    const {count,gaps}=run(hz,{warm:true});
    near(count,target);
    assert.ok(Math.max(...gaps)-Math.min(...gaps)<2);
  }
  near(run(144,{warm:true,limit:30}).count,28.8);
});

test("resume learns a new display within eight ticks and quiet respects a lower ceiling",()=>{
  const p=new FramePace();
  for(let i=0;i<=8;i++)p.due(i*1000/120);
  assert.ok(Math.abs(p.period-1000/120)<.01);
  for(let i=0;i<=8;i++)p.due(2000+i*1000/60);
  assert.ok(Math.abs(p.period-1000/60)<.01);
  near(run(60,{quiet:true,warm:true,limit:20}).count,20);
});
