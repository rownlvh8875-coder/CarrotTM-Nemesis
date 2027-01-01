import assert from "node:assert/strict";
import test from "node:test";
import { DriveCheck, driveLines, driveNote } from "../www/assets/drive-check.mjs";
import { LeadAway } from "../www/assets/lead-away.mjs";

const memory = () => { const kept = {}; return { kept, getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; };
const fine = { connected: true, speed: 20, parked: false, thermal: 0, limited: false, lanes: "matched", camera: true };
function run(check, from, seconds, state, frames = 16) {
  let ended = false;
  for (let t = from; t < from + seconds * 1000; t += 200) {
    for (let f = 0; frames && f < 200; f += frames) check.frame(t + f);
    ended = check.sample({ ...fine, ...state }, t, 1e12 + t) || ended;
  }
  return ended;
}

test("a clean drive ends with one summary in P", () => {
  const check = new DriveCheck(memory());
  assert.equal(run(check, 0, 300, {}), false);
  assert.equal(run(check, 300000, 10, { speed: 0, parked: true }), true);
  assert.equal(run(check, 310000, 30, { speed: 0, parked: true }), false, "told once");
  assert.match(driveNote(check.drive), /문제 없음/);
  const lines = driveLines(check.drive).join("|");
  assert.match(lines, /^5분 · 6\.0 km\|콤마 연결 끊김 없음\|화면 멈칫 없음\|휴대폰 발열 최고 정상\|카메라 인식 작동 100%\|정밀 차선 맞음 100%/);
});
test("faults are counted, and the comma going off with the car is none", () => {
  const store = memory(), check = new DriveCheck(store);
  run(check, 0, 200, {});
  run(check, 200000, 12, { connected: false });
  run(check, 212000, 60, { thermal: 3, limited: true, lanes: "mismatch" });
  check.sample(fine, 272000, 1e12 + 272000);
  check.frame(272000); check.frame(272400);
  assert.equal(check.drive.drops, 1);
  assert.ok(check.drive.stutters >= 1);
  run(check, 272500, 5, { speed: 0, parked: true });
  run(check, 278000, 700, { connected: false }, 0);
  assert.equal(check.drive.drops, 1);
  assert.match(driveNote(check.drive), /연결 끊김 1번.*발열 심각/);
  const again = new DriveCheck(store);
  assert.deepEqual(driveLines(again.drive), driveLines(check.drive), "kept for the next start");
  assert.deepEqual(Object.keys(JSON.parse(Object.values(store.kept)[0])).filter(k => /lat|lon|place|host/i.test(k)), []);
});
test("time out of sight is neither a drop nor a stutter, a short stop keeps the drive, a long one starts another", () => {
  const check = new DriveCheck(memory());
  run(check, 0, 150, {});
  check.pause();
  run(check, 400000, 60, {});
  assert.deepEqual([check.drive.drops, check.drive.stutters], [0, 0]);
  run(check, 460000, 5, { speed: 0, parked: true });
  run(check, 500000, 30, {});
  assert.ok(check.drive.ms > 200000);
  run(check, 530000, 5, { speed: 0, parked: true });
  run(check, 1400000, 10, {});
  assert.ok(check.drive.ms < 20000);
});
test("nothing is said without a drive", () => {
  const check = new DriveCheck(memory());
  assert.equal(run(check, 0, 200, { speed: 0, parked: true }), false);
  assert.deepEqual(driveLines(check.drive), []);
  assert.deepEqual(driveLines(new DriveCheck({ getItem() { throw Error(); }, setItem() { throw Error(); } }).drive), []);
});

function stand(moves, { own = () => 0, ready = true } = {}) {
  const away = new LeadAway(), shown = [];
  let was = false;
  for (let t = 0; t < 30000; t += 50) {
    const lead = moves(t / 1000);
    const now = away.update({ speed: own(t / 1000), ready, lead: lead && { status: true, radar: true, dRel: lead[0], vLeadK: lead[1] }, age: 20 }, t);
    if (now && !was) shown.push(t / 1000);
    was = now;
  }
  return shown;
}
const leaves = at => t => t < at ? [4.5, 0] : [4.5 + .6 * (t - at) ** 2, 1.2 * (t - at)];
test("a car that drives off is told once, a little after it left", () => {
  const shown = stand(leaves(10));
  assert.equal(shown.length, 1);
  assert.ok(shown[0] > 11.5 && shown[0] < 13.5, String(shown));
});
test("no message for creeping up, a short stop, own movement, another gear or a radar slip", () => {
  assert.deepEqual(stand(t => t < 10 ? [4.5, 0] : t < 12 ? [4.5 + (t - 10), 1] : [6.5, 0]), []);
  assert.deepEqual(stand(leaves(2)), []);
  assert.deepEqual(stand(leaves(10), { own: t => t > 10.5 ? 1 : 0 }), []);
  assert.deepEqual(stand(leaves(10), { ready: false }), []);
  assert.deepEqual(stand(t => t < 10 ? [4.5, 0] : [14, 6]), []);
  assert.deepEqual(stand(t => t < 10 ? [4.5, 0] : null), []);
  assert.deepEqual(stand(t => t < 10 ? [40, 0] : [40 + (t - 10) * 5, 5]), []);
});
test("single lost samples do not hide a departure", () => {
  assert.equal(stand(t => Math.round(t * 20) % 7 === 0 ? null : leaves(10)(t)).length, 1);
});

test("only rendered intervals during movement count towards the phone frame summary",()=>{
  const storage=memory(), check=new DriveCheck(storage);
  check.sample(fine,0);
  for(let t=0;t<=6000;t+=20)check.frame(t);
  check.frame(6070);
  check.sample({...fine,speed:0},6100);
  check.frame(6700);
  check.sample(fine,7000);
  check.frame(7200);
  check.pause();
  check.frame(8200);
  check.sample(fine,8400);
  check.frame(8500);
  check.frame(8610);
  check.save();
  const saved=new DriveCheck(storage).drive;
  assert.equal(saved.intervals,302);
  assert.equal(saved.slowFrames,2);
  assert.equal(saved.stutters,1);
  assert.match(driveLines(saved).join(" "), /평균 49 FPS · 50ms 초과 2회/);
});
