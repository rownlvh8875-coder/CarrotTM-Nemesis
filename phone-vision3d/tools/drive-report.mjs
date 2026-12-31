// Local only: how well the lane number, the HD lane match, the position and the
// connection did in a drive recording. The report holds times, never places.
//   node tools/drive-report.mjs <recording.jsonl> [lane files .cthd …]
import { createReadStream, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { LaneEstimator, laneMatchConfidence } from "../www/assets/lane-estimator.js";
import { HdOverlay } from "../www/assets/hd-lanes/overlay.mjs";
import { TileStore } from "../www/assets/hd-lanes/storage.mjs";
import { readPack } from "../www/assets/hd-lanes/pack.mjs";
import { trafficDefaults } from "../www/assets/traffic-tracker.mjs";
import { selectRadarTargets } from "../www/assets/radar-targets.mjs";

// The app's own message adapters, taken from its source so that both always agree.
export function appAdapters() {
  const source = readFileSync(new URL("../www/assets/drive-app.js", import.meta.url), "utf8");
  const pick = name => {
    const safe = name.replace("$", "\\$");
    const found = source.match(new RegExp(`^function ${safe}\\([\\s\\S]*?^}$`, "m"))
      ?? source.match(new RegExp(`^(?:var|const|let) ${safe} = [^\\n]*;$`, "m"))
      ?? source.match(new RegExp(`^(?:var|const|let) ${safe} = [\\s\\S]*?^[}\\])]+;$`, "m"))
      ?? source.match(new RegExp(`^const ${safe} = [\\s\\S]*?;$`, "m"));
    if (!found) throw Error(`drive-app.js no longer has ${name}`);
    return found[0];
  };
  const names = ["d", "z", "Je", "Ye", "qe", "Qe", "$e", "tt", "nt", "rt", "it", "ot", "st", "_t", "vt"];
  // The settings object also mentions imported looks and models. Only the traffic values count here.
  const imported = [...source.matchAll(/^import \{([^}]*)\}/gm)].flatMap(m => m[1].split(","))
    .map(name => name.split(" as ").at(-1).trim()).filter(Boolean);
  return new Function(...imported, names.map(pick).join("\n") + "\nreturn { config: d, car: it, plan: ot, calibration: st, road: vt };")(
    ...imported.map(name => name === "trafficDefaults" ? trafficDefaults : undefined));
}

const share = (part, all) => all ? Math.round(1000 * part / all) / 10 : null;
const quantile = (values, q) => values.length
  ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(q * values.length))] : null;
const round = (value, digits = 2) => value === null ? null : Number(value.toFixed(digits));

// Times of an event joined to ranges, so that they can be looked up in the replay.
class Ranges {
  constructor() { this.list = []; }
  add(t) {
    const last = this.list.at(-1);
    if (last && t - last[1] <= 1) last[1] = t;
    else this.list.push([t, t]);
  }
  worst(n = 12) {
    return [...this.list].sort((a, b) => b[1] - b[0] - a[1] + a[0]).slice(0, n).sort((a, b) => a[0] - b[0])
      .map(([a, b]) => [round(a, 1), round(b, 1)]);
  }
}

export async function analyse(frames, { tiles = new URL("../www/hdlanes/", import.meta.url), packs = [] } = {}) {
  const app = appAdapters();
  const store = new TileStore(async name => {
    const data = await readFile(new URL(name, tiles));
    return { ok: true, json: async () => JSON.parse(data), arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.length) };
  });
  store.setPacks(packs);
  const estimator = new LaneEstimator(), hd = new HdOverlay(store);
  const latest = new Map(), services = new Map();
  const age = (name, t) => latest.has(name) ? t - latest.get(name).t : Infinity;
  const value = name => latest.get(name)?.decoded;
  let first = null, last = 0, radar = null, lane = null, laneAt = -Infinity, frameId = null, fix = null;
  const out = { frames: 0, shown: 0, sure: 0, changes: 0, flips: 0, compared: 0, laneRight: 0, countCompared: 0, countRight: 0, resolved: 0 };
  const status = {}, errors = [], jumps = new Ranges(), wrongLane = new Ranges(), flips = new Ranges();
  let planState = 0, changedAt = -Infinity;

  for await (const { t, service, decoded } of frames) {
    if (!Number.isFinite(t) || !service || !decoded) continue;
    const now = t * 1000;
    first ??= t;
    last = t;
    const seen = services.get(service) ?? { count: 0, at: t, longest: 0, gaps: 0 };
    seen.count++;
    seen.longest = Math.max(seen.longest, t - seen.at);
    if (t - seen.at > 1) seen.gaps++;
    seen.at = t;
    services.set(service, seen);
    latest.set(service, { t: now, decoded });
    const car = app.car(value("carState")), speed = age("carState", now) < 500 ? car?.vEgo : null;

    if (service === "carrotNavi") hd.navigation(decoded, now);
    else if (service === "carrotMan") hd.vehicle(decoded, now);
    else if (service === "radarState") radar = speed === null ? null : selectRadarTargets({ radarState: decoded, vEgo: speed }, app.config).objects;
    else if (service === "lateralPlan") {
      const { state, dir } = app.plan(decoded);
      estimator.laneChange(state, dir, now);
      if (state >= 2) changedAt = now;
      if (state >= 2 && planState < 2) out.changes++;
      planState = state;
    }

    const v = decoded.vehicle;
    const place = service === "carrotNavi" && v?.present ? [v.latitude, v.longitude]
      : service === "carrotMan" && !(age("carrotNavi", now) < 2000) ? [decoded.xPosLat, decoded.xPosLon] : null;
    if (place?.every(n => Number.isFinite(n) && n !== 0) && (!fix || place[0] !== fix.place[0] || place[1] !== fix.place[1])) {
      if (fix && fix.service === service && now - fix.t < 3000 && speed !== null) {
        const north = (place[0] - fix.place[0]) * 111320, east = (place[1] - fix.place[1]) * 111320 * Math.cos(place[0] * Math.PI / 180);
        if (Math.abs(Math.hypot(north, east) - speed * (now - fix.t) / 1000) > 8) jumps.add(t);
      }
      fix = { place, t: now, service };
    }

    if (service !== "modelV2") continue;
    hd.observe(decoded, now, app.config.RADAR_TO_CAMERA_M);
    if (decoded.frameId === frameId) continue;
    frameId = decoded.frameId;
    const changing = age("lateralPlan", now) < 300 && planState >= 2;
    estimator.observe({
      geometry: app.road(decoded, { height: app.calibration(value("liveCalibration")).height, lateralPlan: value("lateralPlan"), laneMode: (car?.useLaneLineSpeed ?? 0) > 0 }),
      now, changing, guideCount: null, speed, tracks: age("radarState", now) < 300 ? radar : null,
    });
    if (!(speed > 1) || !["D", "S", "L", "B", "E", "M"].includes(car.gear)) continue;
    out.frames++;
    const guess = estimator.estimate(now, changing);
    if (guess.total_lanes !== null && guess.confidence >= .55) out.shown++;
    // As sure as the app must be before it names the own lane.
    const sure = guess.current_lane !== null && guess.confidence >= .7 ? guess : null;
    if (sure) {
      out.sure++;
      if (lane !== null && sure.current_lane !== lane && now - changedAt > 3000 && now - laneAt < 3000) { out.flips++; flips.add(t); }
      lane = sure.current_lane;
      laneAt = now;
    }
    const hint = estimator.mapPrior(now, changing);
    let fit = hd.sample(true, now, null, hint);
    // A busy disk must not change the result.
    for (const end = Date.now() + 5000; fit.status === "no_tile" && store.pending.size && Date.now() < end;) {
      await new Promise(done => setTimeout(done, 1));
      if (!store.pending.size) fit = hd.sample(true, now, null, hint);
    }
    status[fit.status] = (status[fit.status] ?? 0) + 1;
    if (!fit.matched) continue;
    errors.push(fit.error);
    // A match that needed the camera's lane number cannot judge that number.
    if (fit.resolvedByLane) { out.resolved++; continue; }
    if (!sure || !fit.laneInfo) continue;
    out.compared++;
    if (sure.current_lane === fit.laneInfo.current_lane) out.laneRight++;
    else wrongLane.add(t);
    if (fit.laneInfo.total_lanes) {
      out.countCompared++;
      if (sure.total_lanes === fit.laneInfo.total_lanes) out.countRight++;
    }
  }
  const seconds = first === null ? 0 : last - first;
  const covered = out.frames - (status.no_tile ?? 0) - (status.no_pose ?? 0);
  return {
    seconds: round(seconds, 1), drivingFrames: out.frames,
    connection: Object.fromEntries([...services].sort().map(([name, s]) =>
      [name, { perSecond: seconds ? round(s.count / seconds, 1) : null, longestGap: round(s.longest, 2), gapsOver1s: s.gaps }])),
    lane: { countShown: share(out.shown, out.frames), numberShown: share(out.sure, out.frames), laneChanges: out.changes,
      jumpsWithoutChange: out.flips, jumpTimes: flips.worst() },
    laneAgainstMap: { compared: out.compared, numberRight: share(out.laneRight, out.compared),
      countCompared: out.countCompared, countRight: share(out.countRight, out.countCompared), wrongTimes: wrongLane.worst() },
    hdLanes: { status, matchedWhereMapped: share(status.matched ?? 0, covered), resolvedByCamera: out.resolved,
      errorMedian: round(quantile(errors, .5)), error95: round(quantile(errors, .95)) },
    position: { jumps: jumps.list.length, jumpTimes: jumps.worst() },
  };
}

export async function* recording(path) {
  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let row;
    // A recording cut off while it was written ends in half a line.
    try { row = JSON.parse(line); } catch { continue; }
    if (!row.meta) yield row;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [path, ...files] = process.argv.slice(2);
  if (!path) {
    console.error("node tools/drive-report.mjs <recording.jsonl> [lane files .cthd …]");
    process.exit(2);
  }
  const packs = files.map(file => readPack(readFileSync(file)));
  console.log(JSON.stringify(await analyse(recording(path), { packs }), null, 1));
}
