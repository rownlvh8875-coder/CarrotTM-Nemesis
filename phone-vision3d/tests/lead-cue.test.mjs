import assert from "node:assert/strict";
import test from "node:test";
import { LeadCue } from "../www/assets/lead-cue.mjs";
import { TrafficTracker } from "../www/assets/traffic-tracker.mjs";

function lead(id, xf, last, observation = {}) {
  return {id, xf, lead:1, yl:.4, opacity:.3, leadBlend:.3, bodyBlend:.3,
    observation:{radar:true, last, ...observation}};
}

test("a closer radar handoff shows the new number without blending the two positions", () => {
  const cue = new LeadCue();
  cue.apply([lead(1, 40, 0)], 0);
  const next = lead(2, 21, 50);
  cue.apply([next], 50);
  assert.equal(next.rangeOpacity, .7);
  assert.equal(next.bodyBlend, .12);
  assert.deepEqual([next.xf, next.yl], [21, .4]);
  let previous = next.bodyBlend;
  for (const t of [84, 130, 160, 210, 260]) {
    const current = {...lead(2, 21, t), bodyBlend:1, leadBlend:1, opacity:1};
    cue.apply([current], t);
    assert.ok(current.bodyBlend >= previous && current.bodyBlend <= 1);
    assert.equal(current.rangeOpacity, 1);
    previous = current.bodyBlend;
  }
  assert.equal(previous, 1);
});

test("no emphasis for a provisional, stale, raw or unconfirmed target, or after a gap", () => {
  for (const extra of [{rangeOnly:true}, {handoff:true}, {marker:true},
      ...[{radar:false}, {raw:true}, {roadside:true}, {lost:true}, {last:-200}].map(obs =>
        ({observation:{radar:true, last:50, ...obs}}))]) {
    const cue = new LeadCue();
    cue.apply([lead(1, 50, 0)], 0);
    const current = {...lead(2, 30, 50), ...extra};
    cue.apply([current], 50);
    assert.equal(current.rangeOpacity, undefined);
    assert.equal(current.bodyBlend, .3);
  }
  for (const [id, xf, time] of [[1, 16, 50], [2, 55, 50], [2, 48, 50], [2, 16, 180], [2, 16, -10]]) {
    const cue = new LeadCue();
    cue.apply([lead(1, 50, 0)], 0);
    const current = lead(id, xf, time);
    cue.apply([current], time);
    assert.equal(current.rangeOpacity, undefined);
  }
});

test("the tracker preserves range immediately at low FPS and resets the transition on stream reset", () => {
  const tr = new TrafficTracker();
  function frame(time, id, xf) {
    tr.ingest([{id,xf,yl:0,lead:1,radar:true,vision:true,vRel:0,source:"fusion"}], time, 10);
    return tr.sample(time).find(c => c.lead === 1);
  }
  for (let t=0; t<=900; t+=90) frame(t,"first",36);
  const next = frame(990,"second",14);
  assert.equal(next.xf,14);
  assert.equal(next.handoff,false);
  assert.equal(next.rangeOpacity,.7);
  assert.ok(next.bodyBlend < next.leadBlend);
  tr.reset();
  assert.equal(frame(1020,"third",7).rangeOpacity,undefined);
});
