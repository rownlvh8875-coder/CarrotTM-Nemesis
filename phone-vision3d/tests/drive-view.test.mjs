import test from "node:test";
import assert from "node:assert/strict";
import { LeadReadout, driveFrame, leadLabel } from "../www/assets/drive-view.mjs";

test("only a tall window is magnified, and only while driving", () => {
  for (const [w, h] of [[892, 412], [446, 412], [412, 446], [673, 841], [1280, 800]])
    assert.deepEqual(driveFrame(w, h), { zoom: 1, rise: 0 });
  for (const [w, h] of [[412, 892], [360, 740], [360, 640]]) {
    const view = driveFrame(w, h);
    assert.ok(view.zoom > 1.2 && view.zoom <= 1.28 && view.rise > 0 && view.rise <= h * .15);
    assert.deepEqual(driveFrame(w, h, 0), { zoom: 1, rise: 0 });
    const half = driveFrame(w, h, .5);
    assert.ok(half.zoom > 1 && half.zoom < view.zoom && half.rise < view.rise);
  }
  assert.deepEqual(driveFrame(0, 0), { zoom: 1, rise: 0 });
});

test("the large distance does not flicker and never strays from the measured one", () => {
  const lead = new LeadReadout();
  assert.equal(lead.value(22.4), "22");
  for (const d of [22.6, 22.4, 22.55, 22.45]) assert.equal(lead.value(d), "22");
  assert.equal(lead.value(22.8), "23");
  let changes = 0, last;
  for (let i = 0; i < 400; i++) {
    const d = 40 - i * .1 + .15 * Math.sin(i * 2.1);
    const shown = lead.value(d);
    assert.ok(Math.abs(Number(shown) - d) <= .71, `${shown} for ${d}`);
    if (shown !== last) changes++;
    last = shown;
  }
  assert.ok(changes < 140, String(changes));
  assert.equal(new LeadReadout().value(4.32), "4.3");
  assert.equal(new LeadReadout().value(128.4), "128");
  assert.equal(new LeadReadout().value(NaN), "–");
});

test("a new lead is read at once after a reset", () => {
  const lead = new LeadReadout();
  lead.value(22.4);
  lead.reset();
  assert.equal(lead.value(22.6), "23");
});

test("the spoken label keeps estimates apart from measured distances", () => {
  assert.equal(leadLabel(22, true, "버스"), "추정 22.0 m");
  assert.equal(leadLabel(21, false, "버스"), "버스 · 21.0 m");
  assert.equal(leadLabel(128.4, false, ""), "128 m");
});
