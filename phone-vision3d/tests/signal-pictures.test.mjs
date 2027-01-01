import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { junctionAhead, pictureEvery, SignalPictures } from "../www/assets/signal-pictures.mjs";
import { unpack } from "../tools/signal-pictures.mjs";

const box = checked => ({ checked, addEventListener() {} });
const video = { readyState: 2, videoWidth: 526, videoHeight: 330 };
async function drive(on, seconds, more = {}) {
  const rows = [], p = new SignalPictures(box(false), async () => ({ jpeg: "AAAA", width: 526, height: 152 }));
  p.box.checked = on;
  for (let t = 1000; t < 1000 + seconds * 1000; t += 50) {
    p.update(video, { recording: true, speed: 10, junction: { distance: 60, signal: true }, frame: t - 80, ...more }, (row, at) => rows.push([row, at]), t);
    await null; await null; await null; await null;
  }
  return { rows, p };
}
test("no picture unless switched on and recording", async () => {
  assert.equal((await drive(false, 5)).rows.length, 0);
  assert.equal((await drive(true, 5, { recording: false })).rows.length, 0);
});
test("two a second near a junction, few elsewhere and at a stand, never an old or frozen one", async () => {
  const { rows } = await drive(true, 10);
  assert.ok(rows.length >= 18 && rows.length <= 20, String(rows.length));
  assert.equal(rows[0][0].service, "signalPicture"); assert.equal(rows[0][0].decoded.mapped, true); assert.equal(rows[0][1], 920);
  assert.equal((await drive(true, 10, { speed: 0 })).rows.length, 4);
  assert.equal((await drive(true, 10, { junction: null })).rows.length, 1);
  assert.equal((await drive(true, 10, { frame: 900 })).rows.length, 1);
  assert.equal((await drive(true, 10, { frame: null })).rows.length, 0);
  assert.equal(pictureEvery(NaN, 10), 15000);
});
test("there is an end, and a new recording starts anew", async () => {
  const { rows, p } = await drive(true, 400);
  assert.equal(rows.length, 500);
  p.update(video, { recording: false }, () => {}, 1e6);
  assert.equal(p.count, 0);
});
test("the nearest junction ahead counts, an uncertain road does not", () => {
  const events = [{ type: "merge", distance: 5 }, { type: "junction", distance: 90 }, { type: "junction", distance: 40, signal: true }];
  assert.deepEqual(junctionAhead({ events }), { distance: 40, signal: true });
  assert.equal(junctionAhead({ events, unsure: true }), null); assert.equal(junctionAhead(null), null);
});
test("the pictures come out of a recording again", async () => {
  const at = mkdtempSync(join(tmpdir(), "signal-"));
  try {
    const row = { t: 1.25, service: "signalPicture", decoded: { jpeg: Buffer.from("picture").toString("base64"), mapped: true, speed: 3 } };
    writeFileSync(join(at, "a.jsonl"), [{ meta: {} }, { t: 1, service: "carState", decoded: {} }, row].map(r => JSON.stringify(r)).join("\n"));
    const list = await unpack(join(at, "a.jsonl"), join(at, "out"));
    assert.deepEqual(list, [{ name: "s0001250.jpg", t: 1.25, mapped: true, speed: 3 }]);
    assert.equal(readFileSync(join(at, "out", "s0001250.jpg"), "utf8"), "picture");
  } finally { rmSync(at, { recursive: true }); }
});
test("a lost connection does not start the count anew", async () => {
  const { p } = await drive(true, 5), count = p.count;
  p.update(null, { recording: true, speed: 10, junction: null, frame: 7000 }, () => {}, 7100);
  assert.ok(count > 5 && p.count === count);
});

test("the recorder reads the road only for an eligible picture",async()=>{
  let reads=0;
  const road={get events(){reads++;return [{type:"junction",distance:50,signal:true}]}};
  const opts={road,junction:undefined};
  await drive(false,2,opts);
  assert.equal(reads,0);
  const {rows}=await drive(true,2,opts);
  assert.equal(reads,4);
  assert.equal(rows.length,4);
  assert.equal(rows[0][0].decoded.junction,50);
});
