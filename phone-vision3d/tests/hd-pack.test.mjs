import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { clip, convert, parseArea, projection, simplify } from "../tools/hd-pack.mjs";
import { readPack, writePack } from "../www/assets/hd-lanes/pack.mjs";
import { decodeTile, TileStore } from "../www/assets/hd-lanes/storage.mjs";
import { fitHdLanes } from "../www/assets/hd-lanes/match.mjs";
import { HdOverlay } from "../www/assets/hd-lanes/overlay.mjs";
import { SurroundingsPosition } from "../www/assets/surroundings-position.mjs";
import { analyse } from "../tools/drive-report.mjs";
import { recordedFrames } from "./fixtures/hd-compact-replay.mjs";

const prj = `PROJCS["Korea_2000_Korea_Unified_Coordinate_System",GEOGCS["GCS_Korea_2000",DATUM["D_Korea_2000",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",1000000.0],PARAMETER["False_Northing",2000000.0],PARAMETER["Central_Meridian",127.5],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",38.0],UNIT["Meter",1.0]]`;
const utm = prj.replace("1000000.0", "500000.0").replace("2000000.0", "0.0").replace("127.5", "129.0").replace("38.0", "0.0");

function shp(lines) {
  const records = lines.map((points, i) => {
    const b = Buffer.alloc(8 + 48 + 16 * points.length);
    b.writeInt32BE(i + 1, 0); b.writeInt32BE((b.length - 8) / 2, 4);
    b.writeInt32LE(3, 8); b.writeInt32LE(1, 44); b.writeInt32LE(points.length, 48);
    points.forEach(([x, y], p) => { b.writeDoubleLE(x, 56 + 16 * p); b.writeDoubleLE(y, 64 + 16 * p); });
    return b;
  });
  const head = Buffer.alloc(100);
  head.writeInt32BE(9994, 0);
  return Buffer.concat([head, ...records]);
}
function dbf(rows) {
  const names = Object.keys(rows[0]), head = Buffer.alloc(32 + 32 * names.length + 1);
  head.writeUInt32LE(rows.length, 4); head.writeUInt16LE(head.length, 8); head.writeUInt16LE(1 + 14 * names.length, 10);
  names.forEach((name, i) => { head.write(name, 32 + 32 * i, "latin1"); head[32 + 32 * i + 16] = 14; });
  head[head.length - 1] = 13;
  return Buffer.concat([head, ...rows.map(row => Buffer.from(" " + names.map(name => row[name].padEnd(14)).join(""), "latin1"))]);
}
// Two lanes side by side, 600 m long, with paint, in the projection of the sheet.
function sheet(folder = "", wkt = prj, x = 1_000_000, y = 1_950_000) {
  const along = offset => Array.from({ length: 61 }, (_, i) => [x + offset, y + 10 * i]);
  const files = {
    "A2_LINK.shp": shp([along(0), along(3.5)]), "A2_LINK.prj": Buffer.from(wkt),
    "A2_LINK.dbf": dbf([{ ID: "A1", R_LinkID: "A2", L_LinkID: "", LaneNo: "1", Version: "2025" }, { ID: "A2", R_LinkID: "", L_LinkID: "A1", LaneNo: "2", Version: "2025" }]),
    "B2_SURFACELINEMARK.shp": shp([along(-1.75), along(1.75), along(5.25)]), "B2_SURFACELINEMARK.prj": Buffer.from(wkt),
    "B2_SURFACELINEMARK.dbf": dbf([{ ID: "B1", R_LinkID: "A1", L_LinkID: "", Type: "111", Kind: "501" }, { ID: "B2", R_LinkID: "A2", L_LinkID: "A1", Type: "212", Kind: "503" }, { ID: "B3", R_LinkID: "", L_LinkID: "A2", Type: "211", Kind: "505" }]),
  };
  return Object.entries(files).map(([name, data]) => [folder + name, data]);
}
const source = entries => ({ label: "test", files: new Map(entries.map(([name, data]) => [name, () => data])) });
function zip(entries, large = false) {
  const parts = [], central = [];
  let at = 0;
  for (const [name, data] of entries) {
    const packed = deflateRawSync(data), n = Buffer.from(name), local = Buffer.alloc(30), c = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(packed.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(local, n, packed);
    if (large) {
      // The way archives over 4 GB are written: real numbers in the extra field.
      const extra = Buffer.alloc(20);
      extra.writeUInt16LE(1, 0); extra.writeUInt16LE(16, 2); extra.writeBigUInt64LE(BigInt(packed.length), 4); extra.writeBigUInt64LE(BigInt(at), 12);
      c.writeUInt32LE(0xffffffff, 20); c.writeUInt32LE(0xffffffff, 42); c.writeUInt16LE(extra.length, 30);
      central.push(c, n, extra);
    } else central.push(c, n);
    at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  if (large) {
    const real = Buffer.alloc(56), locator = Buffer.alloc(20);
    real.writeUInt32LE(0x06064b50, 0); real.writeBigUInt64LE(BigInt(entries.length), 32); real.writeBigUInt64LE(BigInt(dir.length), 40); real.writeBigUInt64LE(BigInt(at), 48);
    locator.writeUInt32LE(0x07064b50, 0); locator.writeBigUInt64LE(BigInt(at + dir.length), 8);
    end.writeUInt16LE(0xffff, 10); end.writeUInt32LE(0xffffffff, 12); end.writeUInt32LE(0xffffffff, 16);
    return Buffer.concat([...parts, dir, real, locator, end]);
  }
  return Buffer.concat([...parts, dir, end]);
}

test("coordinates agree with 48 surveyed points of the original map", async () => {
  const degrees = projection(prj), rows = (await readFile(new URL("fixtures/ngii-5179-wgs84.csv", import.meta.url), "utf8")).trim().split(/\r?\n/).slice(1);
  assert.equal(rows.length, 48);
  for (const row of rows) {
    const [x, y, lon, lat] = row.split(",").map(Number), [a, b] = degrees([x, y]);
    assert.ok(Math.hypot((a - lat) * 111132, (b - lon) * 88400) < .001);
  }
  const [lat, lon] = projection(utm)([500_000, 4_205_815.019946751]);
  assert.ok(Math.abs(lat - 38) < 1e-8 && Math.abs(lon - 129) < 1e-8);
  assert.throws(() => projection('GEOGCS["WGS 84"]'), /projection/);
});

test("lines keep their shape within 5 cm and their direction inside each box", () => {
  const curve = Array.from({ length: 400 }, (_, i) => [i, .001 * i * i]), few = simplify(curve);
  assert.ok(few.length < 100);
  for (const [x, y] of curve) {
    const i = Math.max(1, few.findIndex(p => p[0] >= x)), a = few[i - 1], b = few[i];
    assert.ok(Math.abs(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) - y) < .05);
  }
  assert.deepEqual(clip([[5, -5], [5, 5], [5, 15], [8, 15], [8, 5], [8, -5]], [0, 0, 10, 10]), [[[5, 0], [5, 5], [5, 10]], [[8, 10], [8, 5], [8, 0]]]);
});

test("a converted map matches a camera in the right lane", () => {
  const { pack, summary } = convert([source([...sheet("5179/"), ...sheet("UTM52N/")])], "시험 구간");
  assert.deepEqual([summary.lanes, summary.paint, summary.numbered, summary.repeated], [2, 3, 2, 5]);
  assert.equal(summary.laneKm, 1.2);
  const map = readPack(pack), store = new TileStore(() => { throw Error("built-in map must not be read"); });
  assert.equal(map.name, "시험 구간");
  store.setPacks([map]);
  const [lat, lon] = projection(prj)([1_000_003.5, 1_950_300]), tile = store.at(lat, lon, 0);
  assert.equal(store.at(lat, lon, 1), tile, "the same decoded tile is reused");
  const x = Array.from({ length: 23 }, (_, i) => -4 + 2 * i), camera = [5.25, 1.75, -1.75, -5.25].map((y, i) => ({ x, y: x.map(() => y), prob: i < 3 ? .9 : 0 }));
  const fit = fitHdLanes(tile, { lat, lon, heading: 0 }, camera);
  assert.equal(fit.status, "matched");
  assert.ok(fit.error < .05);
  assert.deepEqual([fit.laneInfo.current_lane, fit.laneInfo.total_lanes], [2, 2]);
});

test("a ZIP becomes a lane file on the command line", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pack-"));
  try {
   for (const large of [false, true]) {
    await writeFile(join(dir, "map.zip"), zip(sheet("호원/"), large));
    execFileSync(process.execPath, [fileURLToPath(new URL("../tools/hd-pack.mjs", import.meta.url)), join(dir, "map.zip"), "--name", "호원IC–상일IC", "--out", join(dir, "a.cthd")]);
    assert.equal(readPack(await readFile(join(dir, "a.cthd"))).name, "호원IC–상일IC");
   }
  } finally { await rm(dir, { recursive: true }); }
});

test("a long road can be cut to one area", () => {
  const far = sheet("far/", prj, 1_000_000, 1_850_000).map(([name, data]) => [name, name.endsWith(".dbf") ? Buffer.from(data.toString("latin1").replace(/([AB])([123]) /g, "$1$29"), "latin1") : data]);
  const both = [source([...sheet("near/"), ...far])], [lat, lon] = projection(prj)([1_000_000, 1_950_300]);
  assert.equal(convert(both, "a").summary.lanes, 4);
  const cut = convert(both, "a", parseArea([lat - .1, lon - .1, lat + .1, lon + .1].join(","))).summary;
  assert.deepEqual([cut.lanes, cut.paint, cut.outside], [2, 3, 5]);
  assert.throws(() => convert(both, "a", [10, 10, 11, 11]), /needs both/);
  for (const bad of ["1,2,3", "38,127,37,128", "a,b,c,d", ""]) assert.throws(() => parseArea(bad), /--area/);
});

test("an older survey of the same stretch is left out, a different road with the same ID is kept", () => {
  const dated = (files, date, first = "A") => files.map(([name, data]) => [name, name.endsWith(".dbf") ? Buffer.from(data.toString("latin1").replace("VERSION", "VERSION").replaceAll("Version", "UpdateD").replaceAll("2025", date).replace(/A([12]) /g, `${first}$1 `), "latin1") : data]);
  const rename = files => files.map(([name, data]) => { if (!name.endsWith(".dbf")) return [name, data]; const b = Buffer.from(data), at = b.indexOf("UpdateD"); if (at > 0) b.write("UpdateDate", at, "latin1"); return [name, b]; });
  const now = rename(dated(sheet("new/map/"), "20240101")), before = rename(dated(sheet("old/map/", prj, 1_000_000.3), "20200101", "C"));
  for (const order of [[...now, ...before], [...before, ...now]]) {
    const { summary } = convert([source(order)], "a");
    assert.deepEqual([summary.lanes, summary.paint, summary.olderSurveys, summary.version], [2, 3, 1, "20240101"]);
  }
  const elsewhere = sheet("far/map/", prj, 1_000_000, 1_940_000), { pack, summary } = convert([source([...now, ...elsewhere])], "a");
  assert.deepEqual([summary.lanes, summary.paint, summary.olderSurveys], [4, 6, 0]);
  const map = readPack(pack), [lat, lon] = projection(prj)([1_000_000, 1_940_300]), store = new TileStore(() => {});
  store.setPacks([map]);
  const lanes = store.at(lat, lon, 0).filter(l => !l.type && !l.kind), right = lanes.find(l => l.laneNo === 1).right;
  assert.equal(lanes.find(l => l.id === right).laneNo, 2, "neighbours stay inside their own section");
});

test("finished files are joined where their roads meet", () => {
  const a = convert([source(sheet())], "a").pack, b = [source(sheet("", prj, 1_000_030))], { pack, summary } = convert(b, "both", null, [readPack(a)]);
  assert.deepEqual([summary.lanes, summary.paint, summary.numbered], [4, 6, 4]);
  const [lat, lon] = projection(prj)([1_000_030, 1_950_300]), store = new TileStore(() => {});
  store.setPacks([readPack(pack)]);
  const tile = store.at(lat, lon, 0), lanes = tile.filter(l => !l.type && !l.kind);
  assert.equal(lanes.length, 4);
  assert.equal(new Set(tile.map(l => l.id)).size, 10);
  for (const l of lanes.filter(l => l.laneNo === 1)) assert.equal(lanes.find(o => o.id === l.right).laneNo, 2);
  assert.equal(tile.filter(l => l.kind === 503).every(l => lanes.some(o => o.id === l.right) && lanes.some(o => o.id === l.left)), true);
});

test("damaged and foreign files are refused before anything is stored", () => {
  const { pack } = convert([source(sheet())], "a");
  for (const bad of [new Uint8Array(4), new TextEncoder().encode("PK\x03\x04 a zip file"), pack.slice(0, -5), new Uint8Array([...pack, 0])]) assert.throws(() => readPack(bad));
  const bent = pack.slice();
  bent[bent.length - 9000 > 0 ? bent.length - 400 : 20] ^= 0xff;
  bent.fill(0xff, pack.length - 30);
  assert.throws(() => readPack(bent));
  const { tiles } = readPack(pack), entries = [...tiles];
  assert.throws(() => readPack(writePack({ format: "HLT1", tileSizeE7: 50000, a2LaneNumbers: [0], tiles: { "../x": entries[0][1].length } }, new Map([["../x", entries[0][1]]]))));
});

test("an added stretch is used first, the built-in one still works elsewhere", async () => {
  const { pack } = convert([source(sheet())], "elsewhere"), frames = await recordedFrames();
  const report = await analyse(frames, { packs: [readPack(pack)] });
  assert.ok(report.hdLanes.status.matched > 10);
  assert.ok(decodeTile([...readPack(pack).tiles.values()][0]).length);
});

test("the comma's GPS is enough when it is precise, and a vague one is not used", () => {
  const { pack } = convert([source(sheet())], "a"), store = new TileStore(() => { throw Error("not needed"); });
  store.setPacks([readPack(pack)]);
  const [lat, lon] = projection(prj)([1_000_004.6, 1_950_300]), x = Array.from({ length: 23 }, (_, i) => -4 + 2 * i);
  // Real lane centre 3.5 m, GPS 1.1 m to the side of it.
  const model = id => ({ frameId: id, laneLines: [5.25, 1.75, -1.75, -5.25].map(y => ({ x, y: x.map(() => -y) })), laneLineProbs: [.9, .9, .9, 0] });
  const run = accuracy => {
    const position = new SurroundingsPosition(), overlay = new HdOverlay(store);
    position.observe({ latitude: lat, longitude: lon, speed: 15, bearingDeg: 360, hasFix: true, horizontalAccuracy: accuracy, unixTimestampMillis: 1 }, 1000, 15);
    overlay.observe(model(1), 1050, 0, position.measured(1050, 15));
    const first = overlay.sample(true, 1060);
    // The next position arrives before the next picture: the lanes stay.
    position.observe({ latitude: lat + 3e-5, longitude: lon, speed: 15, bearingDeg: 0, hasFix: true, horizontalAccuracy: accuracy, unixTimestampMillis: 2 }, 1070, 15);
    assert.equal(overlay.sample(true, 1080), first);
    return first;
  };
  const good = run(1.5);
  assert.deepEqual([good.status, good.laneInfo.current_lane], ["matched", 2]);
  assert.equal(run(6).status, "no_pose");
  assert.equal(run(null).status, "no_pose");
});

test("separate packs in one cell keep both networks and coalesce identical paint",()=>{
  const pack=x=>readPack(convert([source(sheet("",prj,x))],"p"+x).pack);
  const store=new TileStore(), first=pack(1_000_000);
  store.setPacks([first,pack(1_000_030),first]);
  const lines=store.at(...projection(prj)([1_000_030,1_950_300]),0);
  assert.equal(lines.length,10);
  const lanes=lines.filter(l=>!l.type&&!l.kind);
  assert.equal(lanes.length,4);
  for (const l of lanes.filter(l=>l.laneNo===1))
    assert.equal(lanes.find(n=>n.id===l.right)?.laneNo,2);
});
