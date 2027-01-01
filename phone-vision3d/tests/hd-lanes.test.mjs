import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { recordedFrames } from "./fixtures/hd-compact-replay.mjs";
import { fitHdLanes, knownStyle } from "../www/assets/hd-lanes/match.mjs";
import { cameraLanes, HdOverlay } from "../www/assets/hd-lanes/overlay.mjs";
import { strokes } from "../www/assets/hd-lanes/paint.mjs";
import { decodeTile, tileName, TileStore } from "../www/assets/hd-lanes/storage.mjs";

const assets = new URL("../www/hdlanes/", import.meta.url);
const fixtures = new URL("fixtures/", import.meta.url);
const readTile = async (lat, lon) => decodeTile(await readFile(new URL(tileName(lat, lon), assets)));
const degrees = Math.PI / 180;
const pose = { lat: 37.376067, lon: 126.931641, heading: 0 };
const width = Math.fround(3.6);
function line(id, right, left, type, kind, offset, reverse = false, heading = 0, curve = 0) {
  const lat = [], lon = [], yaw = heading * degrees;
  for (let i = 0; i < 49; i++) {
    const d = -6 + (reverse ? 48 - i : i), m = curve * d * d + offset;
    const north = d * Math.cos(yaw) + m * Math.sin(yaw), east = d * Math.sin(yaw) - m * Math.cos(yaw);
    lat.push(Math.round(1e7 * (pose.lat + north / 6371008.8 / degrees)));
    lon.push(Math.round(1e7 * (pose.lon + east / (6371008.8 * Math.cos(pose.lat * degrees)) / degrees)));
  }
  return { id, right, left, type, kind, lat, lon, south: Math.min(...lat), north: Math.max(...lat), west: Math.min(...lon), east: Math.max(...lon) };
}
function single(heading = 0, curve = 0) {
  return [line(10, 0, 0, 0, 0, 0, false, heading, curve), line(20, 10, 0, 111, 501, width / 2, false, heading, curve),
    line(21, 0, 10, 224, 506, -width / 2, true, heading, curve)];
}
function observe(shift = 0, turn = 0, curve = 0) {
  const a = turn * degrees;
  return [0, 1, 2, 3].map(b => {
    const x = [], y = [];
    for (let i = 0; i < 23; i++) {
      const d = -4 + 2 * i, m = curve * d * d + width * (1.5 - b);
      x.push(Math.cos(a) * d - Math.sin(a) * m);
      y.push(Math.sin(a) * d + Math.cos(a) * m + shift);
    }
    return { x, y, prob: b === 1 || b === 2 ? 0.9 : 0 };
  });
}
test("archived rigid transforms, lane IDs, reversed mixed paint and all 15 cross-sections", () => {
  for (const heading of [0, 90, 180, 270, 314.183]) {
    const camera = observe(-0.65, 2.5, 0.004);
    const r = fitHdLanes(single(heading, 0.004), { ...pose, heading }, camera);
    assert.equal(r.status, "matched"); assert.ok(r.error < 0.04);
    assert.deepEqual(r.marks.map(m => [m.cameraLane, m.type, m.kind, m.reversed]), [[1, 111, 501, false], [2, 224, 506, true]]);
    for (const mark of r.marks) {
      assert.equal(mark.x.length, 15);
      for (let i = 0; i < 15; i++) {
        const l = camera[mark.cameraLane], j = l.x.findIndex(x => x >= mark.x[i]);
        const y = l.y[j - 1] + (l.y[j] - l.y[j - 1]) * (mark.x[i] - l.x[j - 1]) / (l.x[j] - l.x[j - 1]);
        assert.ok(Math.abs(y - mark.y[i]) <= r.error + 0.0001);
      }
    }
  }
});
test("archived weak, malformed, sparse and peak-error camera observations", () => {
  const map = single();
  const status = (edit, expected) => {
    const c = observe(); edit(c);
    assert.equal(fitHdLanes(map, pose, c).status, expected);
  };
  status(c => c[1].prob = 0.499, "no_vision");
  status(c => c[1].prob = 0.5, "matched");
  status(c => c[2].prob = NaN, "no_vision");
  status(c => c[1].x[5] = c[1].x[4], "no_vision");
  status(c => { c[2].x = [2, 30]; c[2].y = [-1.8, -1.8]; }, "no_vision");
  status(c => c[2].x[c[2].x.length - 1] = NaN, "no_vision");
  status(c => c[1].y[10] += 1.3, "mismatch");
  status(c => {
    for (const i of [1, 2]) {
      c[i].x = Array.from({ length: 35 }, (_, j) => j);
      c[i].y = Array(35).fill((1.5 - i) * width);
    }
    c[1].y[17] += 1.3;
  }, "mismatch");
});
test("archived wrong links, missing boundaries, grade ambiguity and a kink between stations", () => {
  const map = single(), c = observe();
  assert.equal(fitHdLanes(null, pose, c).status, "no_tile");
  assert.equal(fitHdLanes(map, { ...pose, heading: NaN }, c).status, "no_pose");
  assert.equal(fitHdLanes(map, { ...pose, lat: pose.lat + 0.005 }, c).status, "no_link");
  assert.equal(fitHdLanes(map, { ...pose, heading: 180 }, c).status, "no_link");
  assert.equal(fitHdLanes(map.slice(0, 2), pose, c).status, "no_boundary");
  for (const [right, left, type, kind] of [[0, 125, 211, 505], [10, 0, 211, 505], [0, 10, 999, 505], [0, 10, 211, 530]]) {
    assert.equal(fitHdLanes([map[0], map[1], line(21, right, left, type, kind, -1.8)], pose, c).status, "no_boundary");
  }
  assert.equal(fitHdLanes([...map, line(15, 0, 0, 0, 0, 0.1)], pose, c).status, "ambiguous");
  assert.equal(fitHdLanes([line(10, 0, 0, 0, 0, 0, true), ...map.slice(1)], pose, c).status, "no_link");
  map[1].lon[23] -= 100;
  assert.equal(fitHdLanes(map, pose, c).status, "no_boundary");
});
test("archived reciprocal neighbors and independently observed outer paint", () => {
  const map = [line(10, 11, 0, 0, 0, 0), line(11, 0, 10, 0, 0, -width), line(20, 10, 0, 111, 501, width / 2),
    line(21, 11, 10, 212, 503, -width / 2), line(22, 0, 11, 211, 505, -1.5 * width)];
  const c = observe();
  assert.equal(fitHdLanes(map, pose, c).status, "ambiguous");
  c[3].prob = 0.9;
  const r = fitHdLanes(map, pose, c);
  assert.equal(r.marks.length, 3); assert.equal(r.marks[2].kind, 505);
  const disjoint = map.slice(); disjoint[1] = line(11, 0, 0, 0, 0, -width);
  assert.equal(fitHdLanes(disjoint, pose, c).marks.length, 2);
  c[3].y = c[3].y.map(y => y + 1.15);
  assert.equal(fitHdLanes(map, pose, c).status, "mismatch");
});
test("archived 120 curved noisy positives and 120 independent deformations", () => {
  // java.util.Random(2751).nextFloat() used by HdLaneMatchTest.sequence().
  let seed = (2751n ^ 0x5deece66dn) & ((1n << 48n) - 1n);
  const next = () => {
    seed = (seed * 0x5deece66dn + 11n) & ((1n << 48n) - 1n);
    return Number(seed >> 24n) / 0x1000000;
  };
  for (let i = 0; i < 120; i++) {
    const heading = 11 * i % 360, curve = 0.003 * Math.sin(i * 0.1);
    const c = observe(0.6 * Math.sin(i * 0.2), 2 * Math.cos(i * 0.25), curve);
    for (const b of [1, 2]) c[b].y = c[b].y.map(y => y + 0.16 * (next() - 0.5));
    const tile = single(heading, curve), p = { ...pose, heading };
    assert.equal(fitHdLanes(tile, p, c).matched, true);
    c[2].y[10] -= 1.5;
    assert.equal(fitHdLanes(tile, p, c).matched, false);
  }
});
test("B2 paint colour, paired stroke and feature direction match archived paint fixtures", () => {
  for (let i = 1; i <= 3; i++) {
    for (const shape of [11, 12, 21, 22, 23, 24]) {
      const code = 100 * i + shape;
      assert.ok(knownStyle(code));
      for (const rev of [true, false]) {
        const parts = strokes(code, rev);
        assert.equal(parts.length, shape < 20 ? 1 : 2);
        assert.equal(parts[0].colour, [0, 0xffca31, 0xfafafa, 0x347de9][i]);
        for (const [n, s] of parts.entries()) {
          const left = (n === 0) !== rev;
          assert.equal(s.dashed, shape % 10 === 2 || (shape === 23 && left) || (shape === 24 && !left));
        }
      }
    }
    for (const shape of [0, 13, 14, 25, 31]) assert.equal(knownStyle(100 * i + shape), false);
  }
});
test("production compact replay on bundled tiles matches 12 surveyed pairs and rejects 12 bowed pairs", async () => {
  const frames = await recordedFrames();
  for (let t = 3; t <= 30; t++) {
    if (t > 14 && t < 19) continue;
    const v = frames.find(f => f.t === t && f.service === "carrotNavi").decoded.vehicle;
    const p = { lat: v.latitude, lon: v.longitude, heading: v.headingDeg };
    const model = frames.find(f => f.t === t && f.service === "modelV2").decoded;
    const r = fitHdLanes(await readTile(p.lat, p.lon), p, cameraLanes(model, 1.52));
    assert.equal(r.status, t < 16 ? "matched" : "mismatch", `t=${t}`);
    if (r.matched) assert.deepEqual(r.marks.map(m => m.kind), [501, 505]);
  }
});
test("94 surveyed files match manifest lengths, and 48 source coordinate controls stay within 5 cm", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.json", assets)));
  assert.equal(manifest.tileCount, 94);
  let total = 0;
  const tiles = new Map();
  for (const [key, length] of Object.entries(manifest.tiles)) {
    const data = await readFile(new URL(key, assets));
    assert.equal(data.length, length);
    total += length; tiles.set(key, decodeTile(data));
  }
  assert.equal(total, 533670);
  const rows = (await readFile(new URL("B2218B105001-wgs84.csv", fixtures), "utf8")).trim().split("\n").slice(1);
  assert.equal(rows.length, 48);
  for (const row of rows) {
    const [, , lon, lat] = row.split(",").map(Number);
    const candidate = tiles.get(tileName(lat, lon)).find(l => l.id === 1516 && l.type === 212 && l.kind === 503);
    let nearest = Infinity;
    for (let p = 1; p < candidate.lat.length; p++) {
      const scale = Math.cos(lat * degrees) * 111319.5;
      const x = (candidate.lon[p - 1] * 1e-7 - lon) * scale, y = (candidate.lat[p - 1] * 1e-7 - lat) * 111132;
      const dx = (candidate.lon[p] - candidate.lon[p - 1]) * 1e-7 * scale;
      const dy = (candidate.lat[p] - candidate.lat[p - 1]) * 1e-7 * 111132;
      const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(x + t * dx, y + t * dy));
    }
    assert.ok(nearest <= 0.05, String(nearest));
  }
});
test("raw-only identity, age, positioning budget, tunnel hold/recovery and source reset", () => {
  const tile = single(), overlay = new HdOverlay({ at: () => tile });
  const nav = { connected: true, publishMonoTimeNanos: 1, vehicle: { present: true, latitude: pose.lat, longitude: pose.lon, headingDeg: 0 } };
  const model = { frameId: 1, laneLines: observe().map(l => ({ x: l.x.map(x => x + 1.52), y: l.y.map(y => -y) })), laneLineProbs: [0, 0.9, 0.9, 0] };
  overlay.observe(model, 1000, 1.52); overlay.navigation(nav, 1000);
  const get = (now, passage) => overlay.sample(true, now, passage).status;
  assert.equal(overlay.sample(false, 1000).status, "off");
  assert.equal(get(1000), "matched");
  overlay.observe(model, 1250, 1.52);
  overlay.navigation(nav, 1250);
  assert.equal(get(1600), "no_vision");
  const gap = { ...pose, estimated: true, confirmedInside: true, lossStart: 1250 };
  assert.equal(get(1300, gap), "no_pose");
  overlay.observe({ ...model, frameId: 2 }, 1400, 1.52);
  assert.equal(get(1400, gap), "matched");
  assert.equal(get(1400, { ...gap, lat: pose.lat + 0.00005 }), "no_vision");
  assert.equal(get(1400, { ...gap, held: true }), "no_pose");
  assert.equal(get(1400, { ...gap, recovering: true }), "no_pose");
  assert.equal(get(1400, { ...gap, confirmedInside: false }), "no_pose");
  overlay.observe({ ...model, frameId: 2, laneLineProbs: [0, 0.1, 0.1, 0] }, 1401, 1.52);
  assert.equal(get(1401, gap), "no_vision");
  overlay.observe({ ...model, frameId: 3 }, 2000, 1.52);
  assert.equal(get(2000), "no_pose");
  overlay.reset();
  assert.equal(get(2001), "no_vision");
});
test("truncated, invalid and trailing HLT1 data is rejected", async () => {
  const bytes = await readFile(new URL("7475_25386.hlt", assets));
  for (const bad of [bytes.subarray(0, 6), bytes.subarray(0, -1), Buffer.concat([bytes, Buffer.alloc(1)]), Buffer.alloc(512 * 1024 + 1)]) {
    assert.throws(() => decodeTile(bad), /HLT1/);
  }
});
test("local tile loads deduplicate and a delayed old-cell response cannot fill the next cell", async () => {
  const requests = [];
  const store = new TileStore(async key => {
    requests.push(key);
    const bytes = await readFile(new URL(key, assets));
    return new Response(bytes);
  });
  const lat = 37.376067, lon = 126.931641;
  const tick = () => new Promise(resolve => setTimeout(resolve, 5));
  const wait = async () => { for (let i = 0; store.pending.size && i < 100; i++) await tick(); };
  assert.equal(store.at(lat, lon, 0), null); store.at(lat, lon, 0); await wait();
  assert.equal(store.at(lat, lon, 1), null); store.at(lat, lon, 1);
  assert.equal(store.at(36, 128, 1), null); await wait();
  assert.ok(store.at(lat, lon, 5)); assert.equal(store.at(36, 128, 5), null);
  assert.deepEqual(requests, ["manifest.json", tileName(lat, lon)]);
});
test("GRT-only service 5 raw fix matches a surveyed tile and expires while other data keeps arriving", async () => {
  const frames = await recordedFrames();
  const model = frames.find(f => f.t === 3 && f.service === "modelV2").decoded;
  const v = frames.find(f => f.t === 3 && f.service === "carrotNavi").decoded.vehicle;
  // These three GRT wire fields use f32, including latitude and longitude.
  const data = { xPosLat: Math.fround(v.latitude), xPosLon: Math.fround(v.longitude), xPosAngle: Math.fround(v.headingDeg) };
  const tile = await readTile(data.xPosLat, data.xPosLon);
  const overlay = new HdOverlay({ at: () => tile });
  const camera = (id, now, patch) => overlay.observe({ ...model, frameId: id, ...patch }, now, 1.52);
  const sample = now => overlay.sample(true, now).status;
  overlay.vehicle(data, 1000);
  camera(1, 1000);
  assert.equal(sample(1000), "matched");
  for (const t of [1200, 1400, 1599, 1600]) {
    overlay.vehicle({ ...data, xPosSpeed: t / 100, xDistToTurn: 2000 - t }, t);
    camera(t, t);
    assert.equal(sample(t), t < 1600 ? "matched" : "no_pose");
  }
  const rotated = { ...data, xPosAngle: data.xPosAngle + 0.01 };
  overlay.vehicle(rotated, 1710);
  camera(1710, 1710);
  assert.equal(sample(1710), "matched");
  camera(1800, 1800, { laneLineProbs: [0, 0.1, 0.1, 0] });
  assert.equal(sample(1800), "no_vision");

  for (const patch of [{ positionHeadingValid: false }, { connected: false }, { xPosLat: 0, xPosLon: 0 },
    { xPosAngle: NaN }, { xPosAngle: 361 }, { xPosAngle: -1 }, { xPosLat: 90 }, { xPosLon: 181 }]) {
    overlay.vehicle({ ...rotated, ...patch }, 1900);
    camera(1900, 1900);
    assert.equal(sample(1900), "no_pose");
    overlay.vehicle(rotated, 1901);
    assert.equal(sample(1901), "no_pose", "an invalid record and a stale repeated pose cannot revive an observation");
  }
});

test("fresh carrotNavi takes precedence, provider changes need a fresh camera, and reset clears both fixes", () => {
  const tile = single();
  const checkedLat = [];
  const overlay = new HdOverlay({ at: lat => { checkedLat.push(lat); return tile; } });
  const model = { frameId: 1, laneLines: observe().map(l => ({ x: l.x.map(x => x + 1.52), y: l.y.map(y => -y) })), laneLineProbs: [0, 0.9, 0.9, 0] };
  const data = { xPosLat: pose.lat + 1e-8, xPosLon: pose.lon, xPosAngle: 360 };
  const nav = { connected: true, publishMonoTimeNanos: 1, vehicle: { present: true, latitude: pose.lat, longitude: pose.lon, headingDeg: 0 } };
  const status = now => overlay.sample(true, now).status;
  overlay.navigation(nav, 1000); overlay.vehicle(data, 1000); overlay.observe(model, 1000, 1.52);
  assert.equal(status(1000), "matched"); assert.equal(checkedLat.at(-1), pose.lat);
  overlay.navigation({ connected: false }, 1050);
  assert.equal(status(1050), "no_vision");
  overlay.observe({ ...model, frameId: 2 }, 1100, 1.52);
  assert.equal(status(1100), "matched"); assert.equal(checkedLat.at(-1), data.xPosLat);
  overlay.navigation({ ...nav, publishMonoTimeNanos: 2 }, 1150);
  assert.equal(status(1150), "no_vision");
  overlay.observe({ ...model, frameId: 3 }, 1200, 1.52);
  assert.equal(status(1200), "matched"); assert.equal(checkedLat.at(-1), pose.lat);
  overlay.reset(); overlay.observe({ ...model, frameId: 4 }, 1250, 1.52);
  assert.equal(status(1250), "no_pose");

  // Expired navigation publication must yield to newly moved GRT coordinates.
  overlay.navigation(nav, 1300);
  overlay.vehicle(data, 1500);
  overlay.navigation(nav, 1960);
  overlay.observe({ ...model, frameId: 5 }, 1960, 1.52);
  assert.equal(status(1960), "matched"); assert.equal(checkedLat.at(-1), data.xPosLat);
});

test("strong independent lane estimate resolves only a reciprocal A2 alias with a valid geometric fit", () => {
  const map = [
    { ...line(10, 11, 0, 0, 0, 0), laneNo: 1 },
    { ...line(11, 0, 10, 0, 0, -width), laneNo: 2 },
    line(20, 10, 0, 111, 501, width / 2), line(21, 11, 10, 212, 503, -width / 2),
    line(22, 0, 11, 211, 505, -1.5 * width),
  ];
  const camera = observe();
  const hint = { total_lanes: 2, current_lane: 1, confidence: 0.86 };
  assert.equal(fitHdLanes(map, pose, camera).status, "ambiguous");
  assert.equal(fitHdLanes(map, pose, camera, { ...hint, confidence: 0.79 }).status, "ambiguous");
  const match = fitHdLanes(map, pose, camera, hint);
  assert.equal(match.status, "matched");
  assert.ok(match.resolvedByLane);
  assert.deepEqual(match.laneInfo, { current_lane: 1, total_lanes: 2, leftBoundary: "yellow" });
  assert.equal(fitHdLanes(map, pose, camera, { ...hint, current_lane: 2 }).status, "ambiguous",
    "lane preference cannot enlarge the 1.8 m geometry search");
  assert.equal(fitHdLanes(map, pose, camera, { ...hint, total_lanes: 3 }).status, "ambiguous");

  const unnumbered = map.map(feature => ({ ...feature, laneNo: null }));
  assert.equal(fitHdLanes(unnumbered, pose, camera, hint).status, "ambiguous");
  const otherLevel = { ...line(12, 0, 0, 0, 0, 0.1), laneNo: 1 };
  assert.equal(fitHdLanes([...map, otherLevel], pose, camera, hint).status, "ambiguous",
    "an overlapping centerline still cannot resolve the road level");
});

test("a blue bus boundary beside lane 1 supports lane 2; white paint does not imply yellow", () => {
  const map = [
    { ...line(10, 11, 0, 0, 0, width), laneNo: 1 },
    { ...line(11, 0, 10, 0, 0, 0), laneNo: 2 },
    line(20, 10, 0, 211, 501, 1.5 * width), line(21, 11, 10, 311, 504, width / 2),
    line(22, 0, 11, 211, 505, -width / 2),
  ];
  const camera = observe();
  camera[0].prob = 0.9;
  assert.deepEqual(fitHdLanes(map, pose, camera).laneInfo, {
    current_lane: 2, total_lanes: 2, leftBoundary: "blue",
  });
  map[3].type = 211;
  assert.equal(fitHdLanes(map, pose, camera).laneInfo.leftBoundary, null);
  const white = single();
  white[1].type = 211;
  assert.equal(fitHdLanes(white, pose, observe()).laneInfo, null);
});

test("the current tile index preserves 815 numbered A2 links from the published map", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.json", assets), "utf8"));
  const numbers = manifest.a2LaneNumbers;
  assert.equal(numbers.length, manifest.layers.A2_LINK.features + 1);
  assert.equal(numbers.slice(1).filter(Boolean).length, 815);
  const ids = new Set();
  for (const name of Object.keys(manifest.tiles)) {
    const tile = decodeTile(await readFile(new URL(name, assets)), numbers);
    for (const feature of tile) {
      if (feature.kind === 0 && feature.type === 0) {
        assert.equal(feature.laneNo, numbers[feature.id] || null);
        ids.add(feature.id);
      } else {
        assert.equal(feature.laneNo, null, 'do not attach A2 numbering to B2 paint');
      }
    }
  }
  assert.equal(ids.size, 818);
});

test("GPS paint requires a plausible fix close to the camera frame in time and distance",async()=>{
  const {alignedGps}=await import("../www/assets/hd-lanes/overlay.mjs");
  const fix={lat:37,lon:127,heading:90,receipt:1000,accuracy:2};
  assert.ok(alignedGps(fix,1100,30));
  assert.ok(alignedGps(fix,1400,8));
  for (const speed of [30,-30]) assert.ok(!alignedGps(fix,1200,speed));
  for (const accuracy of [null,0,-1,NaN,3.1]) assert.ok(!alignedGps({...fix,accuracy},1100,1));
  assert.ok(!alignedGps(fix,900,0));
  assert.ok(!alignedGps(fix,1600,0));
});

import {branchPaint} from "../www/assets/hd-lanes/match.mjs";
test("near an exit camera disagreement suppresses only the affected outer stroke",()=>{
  const guide={events:[{type:"exit",distance:22,side:"오른쪽"}]};
  const hd={matched:true,error:.2,marks:[{cameraLane:2},{cameraLane:3,x:[2,4,6],y:[-5,-5,-5]}]};
  const lanes=[null,null,null,{xf:[0,4,8],yl:[-5,-5,-5],prob:.9}];
  assert.equal(branchPaint(hd,lanes,guide),hd);
  lanes[3].yl[2]=-6;
  assert.deepEqual(branchPaint(hd,lanes,guide).marks,[hd.marks[0]]);
  assert.equal(branchPaint(hd,lanes,null),hd);
  assert.equal(branchPaint({...hd,error:.4},lanes,guide),null);
  assert.equal(branchPaint({...hd,resolvedByLane:true},lanes,guide,true),null);
  assert.equal(hd.marks.length,2);
});

test("reuse filtered ramp paint across refreshes but recheck geometry and lane evidence",()=>{
  const hd={matched:true,error:.2,marks:[0,1,2,3].map(cameraLane=>({cameraLane,x:[2,4],y:[5,5]}))};
  const guide={events:[{type:"merge",side:"왼쪽",distance:12}]};
  const lines=[{prob:.9,xf:[0,4],yl:[5,6]}];
  const first=branchPaint(hd,lines,guide);
  assert.deepEqual(first.marks,hd.marks.slice(1));
  assert.equal(branchPaint(hd,lines,guide),first);
  lines[0].yl[1]=5;
  assert.equal(branchPaint(hd,lines,guide),hd);
  guide.events[0].side="오른쪽";
  assert.deepEqual(branchPaint(hd,lines,guide).marks,hd.marks.slice(0,3));
  const fresh={...hd,marks:hd.marks.map(m=>({...m}))};
  assert.equal(branchPaint(fresh,lines,guide).marks[0],fresh.marks[0]);
});
