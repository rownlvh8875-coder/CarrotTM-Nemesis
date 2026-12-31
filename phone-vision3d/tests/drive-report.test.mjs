import test from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { analyse, appAdapters, recording } from "../tools/drive-report.mjs";
import { recordedFrames } from "./fixtures/hd-compact-replay.mjs";

test("the report uses the app's own adapters", () => {
  const app = appAdapters();
  assert.equal(app.config.RADAR_TO_CAMERA_M, 1.52);
  assert.equal(app.car({ vEgo: 10, gearShifter: "drive" }).gear, "D");
  assert.deepEqual(app.plan({ laneChangeState: 2, laneChangeDirection: 1 }), { state: 2, dir: 1 });
});

test("survey geometry matches the map and deformed geometry does not", async () => {
  const frames = await recordedFrames();
  const report = await analyse(frames);
  assert.ok(report.hdLanes.status.matched > 10);
  assert.ok(report.hdLanes.status.mismatch > 0);
  assert.ok(report.hdLanes.error95 <= .5);
  assert.equal(report.position.jumps, 0);
  const text = JSON.stringify(report);
  for (const { decoded } of frames.filter(f => f.service === "carrotNavi"))
    assert.ok(!text.includes(String(decoded.vehicle.latitude).slice(0, 7)), "no places in the report");
});

test("a jump of the position is found, a half written last line is not fatal", async () => {
  const lat = 37, rows = Array.from({ length: 60 }, (_, i) => [
    { t: i / 10, service: "carState", decoded: { vEgo: 20, gearShifter: "drive" } },
    { t: i / 10 + .01, service: "carrotNavi", decoded: { connected: true, vehicle: { present: true, longitude: 127, headingDeg: 0,
      latitude: lat + (i * 2 + (i >= 30 ? 40 : 0)) / 111320 } } },
  ]).flat();
  assert.equal((await analyse(rows)).position.jumps, 1);
  const dir = await mkdtemp(join(tmpdir(), "report-"));
  try {
    const path = join(dir, "a.jsonl");
    await writeFile(path, [JSON.stringify({ meta: {} }), ...rows.map(r => JSON.stringify(r)), '{"t":9,"serv'].join("\n"));
    let n = 0;
    for await (const _ of recording(path)) n++;
    assert.equal(n, rows.length);
  } finally { await rm(dir, { recursive: true }); }
});

test("a wrong lane number is counted as wrong, with its time", async () => {
  const frames = await recordedFrames();
  const right = (await analyse(frames)).laneAgainstMap;
  assert.ok(right.compared > 10);
  assert.equal(right.numberRight, 100);
  const dir = await mkdtemp(join(tmpdir(), "tiles-"));
  try {
    await cp(new URL("../www/hdlanes/", import.meta.url), dir, { recursive: true });
    const manifest = JSON.parse(await readFile(join(dir, "manifest.json")));
    manifest.a2LaneNumbers = manifest.a2LaneNumbers.map((n, i) => i ? n + 1 : 0);
    await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest));
    const wrong = (await analyse(frames, { tiles: pathToFileURL(dir + "/") })).laneAgainstMap;
    assert.equal(wrong.compared, right.compared);
    assert.equal(wrong.numberRight, 0);
    assert.ok(wrong.wrongTimes.length);
  } finally { await rm(dir, { recursive: true }); }
});
