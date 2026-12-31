// Turn NGII high definition road maps (SHP, as a ZIP or an extracted folder) into one
// lane file for the phone. Nothing has to be installed besides Node.
//   node tools/hd-pack.mjs <map.zip | folder> [more …] --name "호원IC–상일IC" --out howon-sangil.cthd
// Finished .cthd files can be given too: they are joined into the new file, so roads that
// cross are both there. Of two surveys of one stretch only the newest is used.
// A nationwide road can be cut to one area with --area south,west,north,east (degrees).
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";
import { cellE7, decodeTile } from "../www/assets/hd-lanes/storage.mjs";
import { readPack, writePack } from "../www/assets/hd-lanes/pack.mjs";

const layers = ["A2_LINK", "B2_SURFACELINEMARK"];
const bufferM = 140, toleranceM = 0.04, chordM = 150;

// ---- reading -------------------------------------------------------------
export function zipFiles(path) {
  const file = openSync(path, "r"), size = statSync(path).size;
  const read = (at, length) => { const b = Buffer.alloc(length); readSync(file, b, 0, length, at); return b; };
  const tail = read(Math.max(0, size - 65557), Math.min(size, 65557)), end = tail.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw Error(`${path}: not a ZIP file`);
  let count = tail.readUInt16LE(end + 10), length = tail.readUInt32LE(end + 12), start = tail.readUInt32LE(end + 16);
  if (count === 0xffff || length === 0xffffffff || start === 0xffffffff) {
    // ZIP64: files over 4 GB keep the real numbers in a second record.
    const locator = end - 20;
    if (locator < 0 || tail.readUInt32LE(locator) !== 0x07064b50) throw Error(`${path}: the ZIP file is damaged`);
    const real = read(Number(tail.readBigUInt64LE(locator + 8)), 56);
    if (real.readUInt32LE(0) !== 0x06064b50) throw Error(`${path}: the ZIP file is damaged`);
    [count, length, start] = [32, 40, 48].map(at => Number(real.readBigUInt64LE(at)));
  }
  const directory = read(start, length), files = new Map();
  for (let i = 0, at = 0; i < count; i++) {
    const flags = directory.readUInt16LE(at + 8), method = directory.readUInt16LE(at + 10);
    const n = directory.readUInt16LE(at + 28), extra = directory.readUInt16LE(at + 30), comment = directory.readUInt16LE(at + 32);
    let packed = directory.readUInt32LE(at + 20), local = directory.readUInt32LE(at + 42);
    for (let e = at + 46 + n; e + 4 <= at + 46 + n + extra; e += 4 + directory.readUInt16LE(e + 2)) {
      if (directory.readUInt16LE(e) !== 1) continue;
      let next = e + 4;
      if (directory.readUInt32LE(at + 24) === 0xffffffff) next += 8;
      if (packed === 0xffffffff) { packed = Number(directory.readBigUInt64LE(next)); next += 8; }
      if (local === 0xffffffff) local = Number(directory.readBigUInt64LE(next));
    }
    const name = new TextDecoder(flags & 0x800 ? "utf-8" : "euc-kr").decode(directory.subarray(at + 46, at + 46 + n)).replaceAll("\\", "/");
    files.set(name, () => {
      if (flags & 1) throw Error(`${name}: the ZIP is locked with a password`);
      const head = read(local, 30), data = read(local + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), packed);
      if (method === 0) return data;
      if (method === 8) return inflateRawSync(data);
      throw Error(`${name}: unknown compression ${method}`);
    });
    at += 46 + n + extra + comment;
  }
  return { files, close: () => closeSync(file) };
}

function folderFiles(path) {
  const files = new Map();
  for (const entry of readdirSync(path, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) {
      const full = join(entry.parentPath, entry.name);
      files.set(relative(path, full).replaceAll("\\", "/"), () => readFileSync(full));
    }
  return { files, close() {} };
}

export function readShapes(data) {
  if (data.length < 100 || data.readInt32BE(0) !== 9994) throw Error("not a SHP file");
  const shapes = [];
  for (let at = 100; at + 8 <= data.length;) {
    const size = data.readInt32BE(at + 4) * 2, from = at + 8;
    at = from + size;
    if (at > data.length) throw Error("the SHP file is cut off");
    const type = data.readInt32LE(from);
    if (type === 0) { shapes.push([]); continue; }
    if (![3, 13, 23].includes(type)) throw Error(`expected lines, found shape type ${type}`);
    const parts = data.readInt32LE(from + 36), points = data.readInt32LE(from + 40), first = from + 44 + 4 * parts;
    shapes.push(Array.from({ length: parts }, (_, p) => {
      const a = data.readInt32LE(from + 44 + 4 * p), b = p + 1 < parts ? data.readInt32LE(from + 48 + 4 * p) : points;
      return Array.from({ length: b - a }, (_, i) => [data.readDoubleLE(first + 16 * (a + i)), data.readDoubleLE(first + 16 * (a + i) + 8)]);
    }));
  }
  return shapes;
}

export function readTable(data, encoding = "euc-kr") {
  const count = data.readUInt32LE(4), header = data.readUInt16LE(8), size = data.readUInt16LE(10);
  if (header + count * size > data.length) throw Error("the DBF file is cut off");
  const text = new TextDecoder(encoding), fields = [];
  for (let at = 32, start = 1; at < header - 1 && data[at] !== 13; at += 32) {
    const name = data.toString("latin1", at, at + 11).split("\0")[0].toLowerCase(), width = data[at + 16];
    fields.push([name, start, start + width]);
    start += width;
  }
  return Array.from({ length: count }, (_, i) => {
    const row = data.subarray(header + i * size, header + (i + 1) * size);
    return Object.assign(Object.fromEntries(fields.map(([name, a, b]) => [name, text.decode(row.subarray(a, b)).replaceAll("\0", "").trim()])),
      { deleted: row[0] === 0x2a });
  });
}

// ---- transverse Mercator (EPSG:5179, UTM 52N, …) to degrees ---------------
export function projection(wkt) {
  const number = (name, fallback) => {
    const found = wkt.match(new RegExp(`PARAMETER\\["${name}",\\s*([-+\\d.eE]+)`, "i"));
    if (!found && fallback === undefined) throw Error(`the PRJ file has no ${name}`);
    return found ? Number(found[1]) : fallback;
  };
  if (!/PROJECTION\["Transverse_Mercator"/i.test(wkt) || !/(GRS.?1980|GRS.?80|WGS.?(19)?84)/i.test(wkt)) throw Error("unknown map projection in the PRJ file");
  const unit = wkt.match(/UNIT\["([^"]+)",\s*([\d.]+)[^\]]*\]\s*(?:,\s*(?:AXIS|AUTHORITY)[^\]]*\]+\s*)*\]?\s*$/i);
  if (unit && Math.abs(Number(unit[2]) - 1) > 1e-9) throw Error("the map is not in metres");
  const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), rad = Math.PI / 180;
  const k = number("scale_factor", 1), east = number("false_easting"), north = number("false_northing"), lon0 = number("central_meridian") * rad, lat0 = number("latitude_of_origin", 0) * rad;
  const A = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64);
  const alpha = [n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180, 13 * n ** 2 / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440, 61 * n ** 3 / 240 - 103 * n ** 4 / 140, 49561 * n ** 4 / 161280];
  const beta = [n / 2 - 2 * n ** 2 / 3 + 37 * n ** 3 / 96 - n ** 4 / 360, n ** 2 / 48 + n ** 3 / 15 - 437 * n ** 4 / 1440, 17 * n ** 3 / 480 - 37 * n ** 4 / 840, 4397 * n ** 4 / 161280];
  const delta = [2 * n - 2 * n ** 2 / 3 - 2 * n ** 3 + 116 * n ** 4 / 45, 7 * n ** 2 / 3 - 8 * n ** 3 / 5 - 227 * n ** 4 / 45, 56 * n ** 3 / 15 - 136 * n ** 4 / 35, 4279 * n ** 4 / 630];
  const e = 2 * Math.sqrt(n) / (1 + n);
  const conformal = lat => Math.atan(Math.sinh(Math.asinh(Math.tan(lat)) - e * Math.atanh(e * Math.sin(lat))));
  const x0 = conformal(lat0), start = A * (x0 + alpha.reduce((sum, c, j) => sum + c * Math.sin(2 * (j + 1) * x0), 0));
  return ([x, y]) => {
    const xi = ((y - north) / k + start) / A, eta = (x - east) / (k * A);
    let u = xi, v = eta;
    beta.forEach((c, i) => { const j = 2 * (i + 1); u -= c * Math.sin(j * xi) * Math.cosh(j * eta); v -= c * Math.cos(j * xi) * Math.sinh(j * eta); });
    const chi = Math.asin(Math.sin(u) / Math.cosh(v));
    const lat = chi + delta.reduce((sum, c, i) => sum + c * Math.sin(2 * (i + 1) * chi), 0);
    return [lat / rad, (lon0 + Math.atan2(Math.sinh(v), Math.cos(u))) / rad];
  };
}

// ---- shaping ---------------------------------------------------------------
export function simplify(points, tolerance = toleranceM) {
  const keep = new Uint8Array(points.length), stack = [[0, points.length - 1]];
  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = points[a], dx = points[b][0] - ax, dy = points[b][1] - ay, l2 = dx * dx + dy * dy;
    let far = tolerance, at = 0;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax, py = points[i][1] - ay, t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > far) { far = d; at = i; }
    }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out = [];
  points.forEach((p, i) => {
    if (!keep[i]) return;
    const last = out.at(-1), steps = last ? Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / chordM) : 1;
    for (let s = 1; s < steps; s++) out.push([last[0] + (p[0] - last[0]) * s / steps, last[1] + (p[1] - last[1]) * s / steps]);
    out.push(p);
  });
  return out;
}

// The parts of a line inside a box, in the line's own direction.
export function clip(points, [south, west, north, east]) {
  const pieces = [];
  let piece = [];
  const close = () => { if (piece.length > 1) pieces.push(piece); piece = []; };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    let lo = 0, hi = 1;
    for (const [p, q] of [[a[0] - b[0], a[0] - south], [b[0] - a[0], north - a[0]], [a[1] - b[1], a[1] - west], [b[1] - a[1], east - a[1]]]) {
      if (p === 0) { if (q < 0) hi = -1; } else if (p < 0) lo = Math.max(lo, q / p); else hi = Math.min(hi, q / p);
    }
    if (hi <= lo) { close(); continue; }
    for (const t of [lo, hi]) {
      const v = [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)], last = piece.at(-1);
      if (!last || last[0] !== v[0] || last[1] !== v[1]) piece.push(v);
    }
    if (hi < 1) close();
  }
  close();
  return pieces;
}

// Which sections lie on top of a newer survey of the same stretch?
export function superseded(sections) {
  const metres = ([lat, lon]) => [lat * .0111132, lon * .0111320 * Math.cos(lat / 1e7 * Math.PI / 180)], size = 4;
  const old = new Set(), list = [...sections].sort((a, b) => a[1].date < b[1].date ? 1 : -1), grids = new Map();
  const grid = lines => {
    const cells = new Map();
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const a = metres(line[i - 1]), b = metres(line[i]), n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2));
      for (let j = 0; j <= n; j++) {
        const p = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n], key = `${Math.floor(p[0] / size)}_${Math.floor(p[1] / size)}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(p);
      }
    }
    return cells;
  };
  for (const [name, { lines }] of list) {
    for (const [newer, cells] of grids) {
      let on = 0;
      for (const line of lines) {
        const [y, x] = metres(line[line.length >> 1]), r = Math.floor(y / size), c = Math.floor(x / size);
        let near = false;
        for (let i = -1; i < 2 && !near; i++) for (let j = -1; j < 2 && !near; j++)
          near = (cells.get(`${r + i}_${c + j}`) ?? []).some(p => Math.hypot(p[0] - y, p[1] - x) < 1.6);
        if (near) on++;
      }
      if (on > lines.length / 2) { old.add(name); break; }
    }
    if (!old.has(name)) grids.set(name, grid(lines));
  }
  return old;
}

export function parseArea(text) {
  const box = text.split(",").map(Number), [south, west, north, east] = box;
  if (box.length !== 4 || box.some(v => !Number.isFinite(v)) || south >= north || west >= east || south < -90 || north > 90 || west < -180 || east > 180)
    throw Error("--area needs south,west,north,east in degrees");
  return box;
}

export function convert(sources, name, area = null, packs = []) {
  const box = area?.map(v => v * 1e7);
  let outside = 0;
  const found = new Map(layers.map(layer => [layer, new Map()])), versions = new Set(), dates = new Set();
  const sections = new Map(), read = [];
  let repeated = 0;
  for (const { label, files } of sources) {
    const at = new Map([...files.keys()].map(key => [key.toUpperCase(), key]));
    const groups = [...at.keys()].filter(key => /(^|\/)A2_LINK\.SHP$/.test(key)).map(key => key.slice(0, -"A2_LINK.SHP".length));
    if (!groups.length) throw Error(`${label}: no A2_LINK.shp inside`);
    for (const group of groups) for (const layer of layers) {
      const get = ext => { const key = at.get(`${group}${layer}.${ext}`); return key ? files.get(key)() : null; };
      const shp = get("SHP"), dbf = get("DBF"), prj = get("PRJ");
      if (!shp && layer !== "A2_LINK") continue;
      if (!shp || !dbf || !prj) throw Error(`${label}: ${group}${layer} needs .shp, .dbf and .prj`);
      const code = get("CPG")?.toString("latin1").trim() ?? "";
      const rows = readTable(dbf, /utf|65001/i.test(code) ? "utf-8" : "euc-kr"), shapes = readShapes(shp), degrees = projection(prj.toString("utf8"));
      if (rows.length !== shapes.length) throw Error(`${label}: ${layer} has ${shapes.length} lines but ${rows.length} rows`);
      const section = `${label}|${group.split("/").slice(0, -2).join("/")}`;
      read.push({ layer, section, rows });
      if (layer === "A2_LINK" && !sections.has(section)) sections.set(section, { date: "", lines: [], from: group });
      rows.forEach((row, i) => {
        if (row.deleted || !shapes[i].length) return;
        if (!row.id) throw Error(`${label}: ${layer} row ${i + 1} has no ID`);
        const lines = shapes[i].filter(part => part.length > 1).map(part => simplify(part).map(degrees).map(([lat, lon]) => [lat * 1e7, lon * 1e7]));
        row.lines = lines;
        const all = sections.get(section);
        if (layer !== "A2_LINK" || all.from !== group) return;
        if (/^20\d{6}$/.test(row.updatedate ?? "") && row.updatedate > all.date) all.date = row.updatedate;
        if (lines.length) all.lines.push(lines[0]);
      });
    }
  }
  const old = superseded(sections);
  for (const { layer, section, rows } of read) {
    if (old.has(section)) continue;
    const kept = found.get(layer);
    for (const row of rows) {
        const { lines } = row;
        if (!lines?.length) continue;
        // The same road is often delivered twice, in two projections or two sheets. Now and
        // then two different roads carry one ID: the second is kept under its own section.
        let key = row.id;
        const same = other => Math.hypot(other.lines[0][0][0] - lines[0][0][0], other.lines[0][0][1] - lines[0][0][1]) < 300;
        if (kept.has(key) && !same(kept.get(key))) key = `${row.id}@${section}`;
        if (kept.has(key)) { repeated++; continue; }
        if (box && !lines.some(line => clip(line, box).length)) { outside++; continue; }
        if (row.version) versions.add(row.version);
        if (row.updatedate) dates.add(row.updatedate);
        kept.set(key, { row, lines, section });
    }
  }
  const links = found.get("A2_LINK"), marks = found.get("B2_SURFACELINEMARK");
  if (!links.size || !marks.size) throw Error("the map needs both lane centres (A2_LINK) and paint (B2_SURFACELINEMARK)");
  const ids = new Map([...links.keys()].sort().map((id, i) => [id, i + 1])), numbers = [0];
  const cells = new Map();
  const code = value => /^\d{1,5}$/.test(value ?? "") && Number(value) <= 65535 ? Number(value) : 0;
  const put = (id, { row, lines, section }, type, kind) => {
    const other = link => ids.get(`${link}@${section}`) ?? ids.get(link) ?? 0, right = other(row.r_linkid), left = other(row.l_linkid);
    for (const line of lines) {
      const lat = line.map(p => p[0]), lon = line.map(p => p[1]), low = Math.min(...lat), high = Math.max(...lat), west = Math.min(...lon), east = Math.max(...lon);
      const dy = Math.ceil(bufferM * 1e7 / 110000), dx = Math.ceil(bufferM * 1e7 / (111000 * Math.cos((high + cellE7 + dy) / 1e7 * Math.PI / 180)));
      for (let r = Math.floor((low - dy) / cellE7); r <= Math.floor((high + dy) / cellE7); r++)
        for (let c = Math.floor((west - dx) / cellE7); c <= Math.floor((east + dx) / cellE7); c++)
          for (const piece of clip(line, [r * cellE7 - dy, c * cellE7 - dx, (r + 1) * cellE7 + dy, (c + 1) * cellE7 + dx])) {
            const key = `${r}_${c}.hlt`, out = Buffer.alloc(18 + 8 * piece.length);
            [id, right, left].forEach((v, i) => out.writeInt32BE(v, 4 * i));
            [type, kind, piece.length].forEach((v, i) => out.writeUInt16BE(v, 12 + 2 * i));
            piece.forEach(([a, b], i) => { out.writeInt32BE(a, 18 + 8 * i); out.writeInt32BE(b, 22 + 8 * i); });
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(out);
          }
    }
  };
  for (const [key, id] of ids) {
    const link = links.get(key), n = code(link.row.laneno);
    numbers[id] = n >= 1 && n <= 20 ? n : 0;
    put(id, link, 0, 0);
  }
  // Finished files: lanes first, so that lane numbers stay one short list, then their paint.
  const joined = packs.map(({ tiles, laneNumbers }) => {
    const base = numbers.length - 1;
    for (const n of laneNumbers.slice(1)) numbers.push(n);
    return { tiles, laneNumbers, base };
  });
  let next = numbers.length, skipped = 0;
  const firstPaint = next;
  for (const { tiles, laneNumbers, base } of joined) {
    const paint = new Map();
    for (const [key, tile] of tiles) for (const line of decodeTile(tile, laneNumbers)) {
      const lane = !line.type && !line.kind, at = v => v ? base + v : 0;
      if (lane && line.id >= laneNumbers.length) throw Error("a joined file has lanes without a number");
      if (!lane && !paint.has(line.id)) paint.set(line.id, next++);
      const out = Buffer.alloc(18 + 8 * line.lat.length);
      [lane ? at(line.id) : paint.get(line.id), at(line.right), at(line.left)].forEach((v, i) => out.writeInt32BE(v, 4 * i));
      [line.type, line.kind, line.lat.length].forEach((v, i) => out.writeUInt16BE(v, 12 + 2 * i));
      line.lat.forEach((v, i) => { out.writeInt32BE(v, 18 + 8 * i); out.writeInt32BE(line.lon[i], 22 + 8 * i); });
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(out);
    }
  }
  for (const key of [...marks.keys()].sort()) {
    const mark = marks.get(key), type = code(mark.row.type), kind = code(mark.row.kind);
    if (!type && !kind) { skipped++; continue; }
    put(next++, mark, type, kind);
  }
  const tiles = new Map([...cells].sort(([a], [b]) => a < b ? -1 : 1).map(([key, parts]) => {
    const head = Buffer.alloc(8);
    head.write("HLT1", "latin1");
    head.writeUInt32BE(parts.length, 4);
    return [key, new Uint8Array(Buffer.concat([head, ...parts]))];
  }));
  const manifest = {
    format: "HLT1", name, tileSizeE7: cellE7, version: [[...versions].sort().join("+"), [...dates].sort().at(-1)].filter(Boolean).join("-"),
    source: "국토교통부 국토지리정보원 정밀도로지도", license: "공공누리 제1유형 (출처표시)", processing: "좌표 변환, 선 단순화, 타일 가공",
    a2LaneNumbers: numbers, tiles: Object.fromEntries([...tiles].map(([key, tile]) => [key, tile.length])),
  };
  const pack = writePack(manifest, tiles);
  readPack(pack);
  const km = [...links.values()].flatMap(l => l.lines).reduce((sum, line) => sum + line.slice(1).reduce((s, p, i) =>
    s + Math.hypot(p[0] - line[i][0], (p[1] - line[i][1]) * Math.cos(p[0] / 1e7 * Math.PI / 180)) * 1.112e-5, 0), 0);
  return { pack, summary: { lanes: numbers.length - 1, paint: next - firstPaint, laneKm: Math.round(km * 10) / 10, numbered: numbers.filter(Boolean).length, tiles: tiles.size, bytes: pack.length, version: manifest.version, repeated, skipped, olderSurveys: old.size, ...(box && { outside }) } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inputs = [], options = {};
  for (let i = 2; i < process.argv.length; i++) process.argv[i].startsWith("--") ? options[process.argv[i].slice(2)] = process.argv[++i] : inputs.push(process.argv[i]);
  if (!inputs.length || !options.out || !options.name) {
    console.error('node tools/hd-pack.mjs <map.zip | folder> [more …] --name "호원IC–상일IC" --out file.cthd [--area south,west,north,east]');
    process.exit(2);
  }
  const finished = inputs.filter(path => path.endsWith(".cthd"));
  const sources = inputs.filter(path => !finished.includes(path)).map(path => ({ label: path, ...(statSync(path).isDirectory() ? folderFiles(path) : zipFiles(path)) }));
  const { pack, summary } = convert(sources, options.name, options.area ? parseArea(options.area) : null, finished.map(path => readPack(readFileSync(path))));
  sources.forEach(source => source.close());
  writeFileSync(options.out, pack);
  console.log(JSON.stringify(summary, null, 1));
}
