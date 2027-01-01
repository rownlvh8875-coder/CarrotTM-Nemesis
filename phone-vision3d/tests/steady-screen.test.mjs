import test from "node:test";
import assert from "node:assert/strict";
import { SteadyPose } from "../www/assets/steady-pose.mjs";
import { SurroundingsPosition } from "../www/assets/surroundings-position.mjs";
import { PhoneOrbitCamera } from "../www/assets/auto-camera.js";
import { RoadLaneStatus } from "../www/assets/road-lane-status.js";

const at = (source, x, y, course = 0) => ({ source, x, y, course, scale: .8, lat: 37, lon: 127 });

test("a speed wavering around zero keeps the GPS position at a stop", () => {
  const p = new SurroundingsPosition();
  const fix = (now, lat, speed) => p.observe({ latitude: lat, longitude: 127, speed, bearingDeg: 0,
    bearingAccuracyDeg: 2, hasFix: true, horizontalAccuracy: 1.5, unixTimestampMillis: 1e12 + now }, now, speed);
  for (let i = 0; i < 20; i++) fix(i * 100, 37 + i * 1e-5, 10);
  const end = 37 + 19e-5;
  for (let i = 20; i < 200; i++) {
    const now = i * 100, speed = i % 2 ? -.0004 : .0004;
    p.observe({ latitude: end, longitude: 127, speed: .02, bearingDeg: 0, bearingAccuracyDeg: 60, hasFix: true,
      horizontalAccuracy: 1.5, unixTimestampMillis: 1e12 + now }, now, speed);
    assert.ok(p.pose(now + 5, speed), `lost at ${now} ms`);
  }
});

test("two disagreeing sources never shake the map, moving or standing", () => {
  const s = new SteadyPose();
  let last = null;
  for (let now = 0; now < 20000; now += 16) {
    const speed = now < 10000 ? 12 : 0, metres = 12 * Math.min(now, 10000) / 1000;
    const gps = at("gps", 0, metres / .8), relay = at("relay", 9, metres / .8 + 4, .05);
    // The preferred source drops out for 300 ms at a time.
    const pose = s.update([Math.floor(now / 300) % 2 ? null : gps, relay], speed, now);
    assert.equal(pose.source, "gps");
    if (last) {
      assert.ok(Math.abs(pose.x - last.x) < .02, `sideways at ${now}`);
      if (now > 10100) assert.deepEqual([pose.x, pose.y, pose.course], [last.x, last.y, last.course]);
    }
    last = pose;
  }
});

test("a lasting change of source glides, and a lost position is given up", () => {
  const s = new SteadyPose();
  for (let now = 0; now < 1000; now += 50) s.update([at("gps", 0, 0), null], 5, now);
  let last = s.shown, most = 0;
  for (let now = 1000; now < 9000; now += 50) {
    const pose = s.update([null, at("relay", 8, 0)], 0.5, now);
    most = Math.max(most, Math.abs(pose.x - last.x));
    last = pose;
  }
  assert.ok(Math.abs(last.x - 8) < .3, String(last.x));
  assert.ok(most < 1.2, String(most));
  for (let now = 9000; now < 10400; now += 50) assert.ok(s.update([null, null], 5, now));
  assert.equal(s.update([null, null], 5, 10700), null);
});

test("bends, braking and small speed changes leave the camera still", () => {
  const camera = new PhoneOrbitCamera({ addEventListener() {} }, { street: true });
  const pose = () => ({ b: 0, px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0 });
  const xs = Array.from({ length: 25 }, (_, i) => i + 1.52);
  let now = 0, still = null;
  const run = (seconds, speed) => {
    let moves = 0;
    for (const end = now + seconds * 1000; now < end; now += 50) {
      const t = now / 1000, bend = .004 * Math.sin(t);
      moves += camera.update({ driving: true, car: { vEgo: speed(t), aEgo: 2 * Math.sin(7 * t) }, carAge: 10, now,
        model: { frameId: now, position: { x: xs, y: xs.map(x => bend * x * x) } }, modelAge: 0 });
      camera.apply(pose(), { camX: 0, centerZ: 0, lookX: 0 }, 85);
    }
    return moves;
  };
  run(12, () => 16);
  still = [camera.yaw, camera.pitch, camera.zoom];
  assert.equal(run(30, t => 16 + 2.4 * Math.sin(t)), 0);
  assert.deepEqual([camera.yaw, camera.pitch, camera.zoom], still);
  assert.ok(run(14, () => 25) > 0, "a lasting change does move it");
  assert.equal(run(20, () => 25), 0);
});

test("the lane count appears once steady and does not blink", () => {
  const part = () => ({ textContent: "", hidden: true });
  const total = part(), position = part();
  const element = { hidden: true, querySelector: q => q.includes("total") ? total : position };
  const status = new RoadLaneStatus(element);
  let value = null, now = 0;
  status.estimator.estimate = () => value ?? { total_lanes: null, current_lane: null, confidence: 0 };
  const show = ms => {
    let blinks = 0, before = element.hidden;
    for (const end = now + ms; now < end; now += 50) {
      status.display({ now, driving: true, changing: false, guideCount: null }, null);
      if (element.hidden !== before) blinks++, before = element.hidden;
    }
    return blinks;
  };
  const three = { total_lanes: 3, current_lane: 2, confidence: .86 };
  value = three;
  show(50);
  value = null;
  assert.equal(show(1000), 0, "one frame shows nothing");
  assert.equal(element.hidden, true);
  value = three;
  assert.equal(show(2000), 1);
  assert.equal(total.textContent, "2차로");
  assert.equal(position.textContent, "편도 3차로");
  let blinks = 0;
  for (let i = 0; i < 20; i++) {
    value = i % 2 ? three : null;
    blinks += show(200);
  }
  assert.equal(blinks, 0);
  value = null;
  assert.equal(show(4000), 1);
  value = three;
  show(2000);
  status.display({ now, driving: true, changing: true, guideCount: null }, null);
  assert.equal(element.hidden, true, "the old position goes at once in a lane change");
});

test("stable lane labels do not invalidate the HUD every render frame",()=>{
  let writes=0;
  function part() {
    return new Proxy({hidden:true,textContent:""},{
      set(target,name,value) { writes++; target[name]=value; return true; }
    });
  }
  const total=part(),position=part(),element=part();
  element.querySelector=q=>q.includes("total") ? total : q.includes("position") ? position : null;
  const hud=new RoadLaneStatus(element);
  hud.paint("2차로","편도 3차로");
  writes=0;
  for(let i=0;i<120;i++) hud.paint("2차로","편도 3차로");
  assert.equal(writes,0);
  hud.paint("편도 3차로","");
  assert.ok(position.hidden && !element.hidden);
  hud.paint("","");
  assert.equal(element.hidden,true);
});

for (const interruption of ["change", "conflict"]) test("a lane "+interruption+" invalidates both the held number and pending evidence",()=>{
  const element={hidden:true,querySelector:()=>({})};
  const hud=new RoadLaneStatus(element);
  const camera={total_lanes:3,current_lane:2,confidence:.95};
  hud.estimator.estimate=(_,changing)=>changing?{...camera,current_lane:null,confidence:.45}:camera;
  const tick=(now,reason)=>hud.display({now,driving:true,changing:reason==="change",guideCount:null},
    reason==="conflict"?{matched:true,laneInfo:{total_lanes:3,current_lane:1}}:null);
  for(let t=0;t<=1600;t+=50)tick(t);
  assert.equal(element.hidden,false);
  tick(1650,interruption);
  assert.equal(element.hidden,true);
  for(let t=1700;t<3200;t+=50){
    tick(t);
    assert.equal(element.hidden,true);
  }
  tick(3200);
  assert.equal(element.hidden,false);
});

test("HD paint follows camera/map conflict and lane change suppression, then resumes",()=>{
  const hud=new RoadLaneStatus({querySelector:()=>({})});
  const hd={matched:true,laneInfo:{total_lanes:3,current_lane:2}};
  const frame={now:100,driving:true,changing:false,guideCount:null};
  let lane=1;
  hud.estimator.estimate=()=>({total_lanes:3,current_lane:lane,confidence:.9});
  assert.equal(hud.display(frame,hd),null);
  lane=2;
  assert.equal(hud.display({...frame,changing:true},hd),null);
  assert.equal(hud.display(frame,hd),hd);
  assert.equal(hud.display({...frame,driving:false},hd),null);
});

test("a stop during a suspended map does not freeze the pre-gap moving pose", () => {
  for (const delay of [0, 300]) {
    const s = new SteadyPose();
    s.update([at("gps", 0, 0)], 19, 100);
    if (delay) assert.equal(s.update([], 0, 3100), null);
    const stop = at("gps", 0, 42.5);
    assert.equal(s.update([stop], 0, 3100 + delay), stop);
    assert.equal(s.update([at("gps", 2, 44)], 0, 6400), stop);
  }
});
