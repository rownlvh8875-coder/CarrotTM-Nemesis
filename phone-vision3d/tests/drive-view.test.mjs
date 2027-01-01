import test from "node:test";
import assert from "node:assert/strict";
import { ApproachCue, LeadPresence, LeadReadout, driveFrame, leadLabel } from "../www/assets/drive-view.mjs";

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

// One reading every 50 ms, as radarState arrives.
function drive(cue, seconds, at, from = 0) {
  let level = 0;
  for (let i = 0; i < seconds * 20; i++) level = cue.update({ id: 1, measured: true, ...at(i / 20) }, from + i * 50);
  return level;
}

test("following, a gentle approach and creeping in a queue stay uncoloured", () => {
  assert.equal(drive(new ApproachCue(), 5, () => ({ metres: 25, speed: 22, leadSpeed: 22 })), 0);
  assert.equal(drive(new ApproachCue(), 5, t => ({ metres: 60 - 5 * t, speed: 20, leadSpeed: 15 })), 0);
  assert.equal(drive(new ApproachCue(), 2, () => ({ metres: 4, speed: 2.2, leadSpeed: 0 })), 0);
});

test("a stopped car ahead turns amber, then red as the room runs out", () => {
  const cue = new ApproachCue(), seen = [];
  drive(cue, 3.6, t => {
    seen.push(cue.level);
    return { metres: 50 - 13 * t, speed: 13, leadSpeed: 0 };
  });
  assert.deepEqual([...new Set(seen)], [0, 1, 2]);
});

test("a car braking hard ahead counts before the gap has closed", () => {
  const cue = new ApproachCue();
  drive(cue, 2, () => ({ metres: 26, speed: 14.4, leadSpeed: 14.4 }));
  let first = null;
  drive(cue, 2, t => {
    if (cue.level && first === null) first = t;
    return { metres: 26 - 1.75 * t * t, speed: 14.4, leadSpeed: 14.4 - 3.5 * t };
  }, 2000);
  // More than four fifths of the gap is still there.
  assert.ok(first !== null && 26 - 1.75 * first * first > 26 * .8, String(first));
});

test("one odd reading, an estimate or a change of car raises nothing", () => {
  const cue = new ApproachCue();
  const near = { id: 1, metres: 12, speed: 14, leadSpeed: 2, measured: true };
  cue.update({ ...near, leadSpeed: 14 }, 0);
  assert.equal(cue.update(near, 50), 0);
  assert.equal(cue.update({ ...near, leadSpeed: 14 }, 100), 0);
  assert.equal(drive(new ApproachCue(), 2, () => ({ ...near, measured: false })), 0);
  assert.equal(drive(cue, 1, () => near, 200), 2);
  assert.equal(cue.update({ ...near, id: 2 }, 1250), 0);
});

test("the colour runs out soon after measurements stop", () => {
  const cue = new ApproachCue(), near = { metres: 12, speed: 14, leadSpeed: 2 };
  assert.equal(drive(cue, 1, () => near), 2);
  assert.equal(cue.update({ id: 1, ...near, measured: false }, 1100), 2);
  assert.equal(cue.update({ id: 1, ...near, measured: false }, 1900), 0);
});

test("a flickering camera-only distance is steady, a radar car is immediate", () => {
  const p = new LeadPresence(), far = { t: 26, rangeOnly: true }, real = { t: 22, rangeOnly: false };
  assert.equal(p.update(far, 0), null);
  assert.equal(p.update(null, 130), null);
  assert.equal(p.update(null, 600), null, "a blip never shows");
  for (let now = 1000; now < 1600; now += 50) assert.equal(p.update(far, now), null);
  assert.equal(p.update(far, 1600).t, 26);
  assert.equal(p.update(null, 2200).held, true);
  assert.equal(p.update(far, 2300).t, 26, "back without a gap on screen");
  assert.equal(p.update(null, 3600), null);
  assert.equal(p.update(real, 3650), real);
  assert.equal(p.update(null, 3700), null, "a radar car that is gone is not kept");
  assert.equal(p.update(real, 5000), real);
  assert.equal(p.update(far, 5050), far, "no hole when only the camera still sees it");
});

test("chase view filters lane noise and bounds a jump at all refresh rates",async()=>{
  const {followView}=await import("../www/assets/drive-view.mjs");
  for(const fps of [15,30,60,90,120]){
    const step=(x,target)=>followView(x,target,1/fps,3,2);
    assert.ok(step(0,.02)<.02*(1-Math.exp(-3/fps)));
    assert.ok(step(0,50)<=2/fps);
    let x=0;
    for(let i=0;i<fps*3;i++)x=step(x,1);
    assert.ok(x>.98&&x<=1);
    assert.ok(Number.isFinite(step(x,NaN)));
  }
});

import {adaptView,primaryTurn} from "../www/assets/drive-view.mjs";
test("speed and verified junctions widen the camera gradually, bends follow model direction",()=>{
 const at=(speed,bend,events)=>{
  const v={range:0,bend:0};
  for(let i=0;i<250;i++) adaptView(v,.03,speed,bend,events,true);
  return v;
 };
 assert.ok(at(32,0).range>0 && at(1,0).range<0);
 assert.ok(at(16,.24).bend>0 && at(16,-.24).bend<0);
 assert.equal(at(13,.03,[{type:'exit',distance:8}]).range,0);
 const v=at(12,0,[{type:'junction',distance:5}]);
 assert.ok(v.range>.1 && v.range<=.115 && v.bend===0);
 for(let i=0;i<300;i++) adaptView(v,.03,12,0,[],false);
 assert.ok(v.range<.001);
});
test("a tunnel removes distant turn reminders but never an imminent turn",()=>{
 const tunnel={kind:4,entry:-30,confirmedInside:true};
 assert.equal(primaryTurn({near:false},tunnel),null);
 const now={near:true};
 assert.equal(primaryTurn(now,tunnel),now);
 assert.ok(primaryTurn({near:false},{...tunnel,held:true}));
});

test("different tracks cannot share the lead estimate confirmation window",()=>{
  const p=new LeadPresence();
  const a={id:0,t:40,rangeOnly:true}, b={id:1,t:14,rangeOnly:true};
  p.update(a,0);p.update(a,250);p.update(a,500);
  assert.equal(p.update(b,600),null);
  p.update(b,850);p.update(b,1050);
  assert.equal(p.update(b,1200),b);
  p.update(null,1600);
  assert.equal(p.update(a,1650),null);
  const measured={id:2,t:15,rangeOnly:false};
  assert.equal(p.update(measured,1660),measured);
  assert.equal(p.update(b,1670),null);
  assert.equal(p.update(measured,1680),measured);
  assert.equal(p.update({...measured,rangeOnly:true},1700)?.t,15);
});

test("no lead estimate survives a clock reset or a render pause beyond hold",()=>{
  const p=new LeadPresence(), a={id:1,t:29,rangeOnly:true};
  for(let i=0;i<=600;i+=100)p.update(a,i);
  assert.equal(p.update(a,2200),null);
  for(let i=2300;i<=2800;i+=100)p.update(a,i);
  assert.equal(p.update(null,0),null);
});
