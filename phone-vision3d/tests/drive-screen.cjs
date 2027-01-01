// Run with the same Playwright and CHROMIUM setup as traffic-driving.cjs.
// Checks the drive screen in upright, sideways, split and tablet windows:
// nothing overlaps or leaves the window, and idle parts stay away.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(process.env.RELEASE_WWW || path.resolve(__dirname, "../www"));
const origin = "http://127.0.0.1:8178";
const shots = process.env.SHOTS;
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".mjs": "text/javascript", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const windows = [[412, 892], [360, 640], [892, 412], [740, 360], [640, 360], [446, 412], [412, 446], [673, 841], [1280, 800]];

const scenes = {
  quiet: { car: { gearShifter: "drive", vEgo: 22, vCruiseCluster: 80 }, lead: 22 },
  busy: {
    car: { gearShifter: "drive", vEgo: 30.6, vCruiseCluster: 110, leftBlinker: true, leftBlindspot: true, rightBlindspot: true },
    lead: 128, light: 1, change: true, limit: 100, turn: 4, map: "© OpenStreetMap contributors",
    alert: { enabled: true, alertStatus: 2, alertText1: "핸들을 잡아주세요", alertText2: "전방을 주시하고 언제든 직접 운전할 준비를 하세요" },
  },
  approach: { car: { gearShifter: "drive", vEgo: 14, vCruiseCluster: 60 }, lead: 20, closing: 8, limit: 80 },
  close: { car: { gearShifter: "drive", vEgo: 14, vCruiseCluster: 60, brakeLights: true }, lead: 20, closing: 12, light: 1, slowing: -3 },
  beside: { car: { gearShifter: "drive", vEgo: 22, vCruiseCluster: 80, rightBlindspot: true }, lead: 22 },
  light: { car: { gearShifter: "drive", vEgo: 0, vCruiseCluster: 60 }, lead: 4.3, light: 2, turn: 1 },
  away: { car: { gearShifter: "drive", vEgo: 0, vCruiseCluster: 60 }, lead: 4.3, leaves: 6 },
  reverse: { car: { gearShifter: "reverse", vEgo: 1 } },
};

const x = Array.from({ length: 33 }, (_, i) => 192 * (i / 32) ** 2);
const line = y => ({ x, y: x.map(() => y), z: x.map(() => 1.22) });
const model = { position: line(0), laneLines: [-5.4, -1.8, 1.8, 5.4].map(line), laneLineProbs: [.9, .95, .95, .9],
  roadEdges: [-7.4, 7.4].map(line), roadEdgeStds: [.2, .2] };

function recording(scene) {
  const rows = [];
  for (let i = 0; i < 1200; i++) {
    const t = i / 20;
    const add = (service, decoded) => rows.push(JSON.stringify({ t, service, decoded }));
    add("carState", scene.car);
    add("modelV2", { ...model, frameId: i + 1, velocity: { x: x.map(() => scene.car.vEgo) } });
    // The car ahead drives off after `leaves` seconds.
    const gone = scene.leaves ? Math.max(0, t - scene.leaves) : 0;
    if (scene.leaves) add("radarState", { leadOne: { dRel: scene.lead + .75 * gone * gone, yRel: 0.1, vRel: 1.5 * gone, vLead: 1.5 * gone,
      vLeadK: 1.5 * gone, aLeadK: gone ? 1.5 : 0, status: true, radar: true, radarTrackId: 12, modelProb: 0.95 } });
    else add("radarState", { leadOne: scene.lead ? { dRel: scene.lead, yRel: 0.1, vRel: -(scene.closing || 0), vLead: scene.car.vEgo - (scene.closing || 0),
      vLeadK: scene.car.vEgo - (scene.closing || 0), aLeadK: scene.slowing || 0, status: true, radar: true, radarTrackId: 12, modelProb: 0.95 } : { status: false } });
    const turn = scene.turn ? { xTurnInfo: scene.turn, xDistToTurn: 240 } : { xTurnInfo: -1, xDistToTurn: 0 };
    // A comma without navigation keeps sending its filler limit.
    add("carrotMan", scene.limit ? { activeCarrot: 2, nRoadLimitSpeed: scene.limit, ...turn } : { activeCarrot: 0, nRoadLimitSpeed: 30, ...turn });
    if (scene.light) add("longitudinalPlan", { trafficState: scene.light });
    if (scene.change) add("lateralPlan", { laneChangeState: 2, laneChangeDirection: 1 });
    add("selfdriveState", scene.alert || { enabled: true });
  }
  return rows.join("\n");
}

const visible = () => {
  const out = {};
  for (const [name, query] of Object.entries({ speed: ".speed-row", steering: "#chipEngaged", cruise: "#chipCruise",
    signals: ".hud-tc", change: "#lcChip", lead: "#leadTag", alert: ".alert-card",
    lanes: "#roadLaneStatus", tunnel: "#passageStatus", ahead: "#roadAhead", turn: "#turnGuide", reverse: "#revNote", tools: ".hud-tools", map: "#mapShown" })) {
    const r = document.querySelector(query).getBoundingClientRect();
    if (r.width && r.height) out[name] = [r.left, r.top, r.right, r.bottom];
  }
  return out;
};

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const faults = [];
  try {
    // SCENES=quiet,busy runs a part, so that parts can run side by side.
    const only = process.env.SCENES?.split(",");
    for (const [name, scene] of Object.entries(scenes).filter(([name]) => !only || only.includes(name))) {
      const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
      page.on("pageerror", e => faults.push(`${name}: ${e}`));
      page.on("console", m => { if (m.text().startsWith("[render]")) faults.push(`${name}: ${m.text()}`); });
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/drive.ndjson") return route.fulfill({ contentType: "application/x-ndjson", body: recording(scene) });
        const file = path.resolve(root, "." + url.pathname);
        if (!file.startsWith(root + path.sep)) return route.abort();
        return route.fulfill({ path: file, contentType: types[path.extname(file)] || "application/octet-stream" }).catch(() => route.abort());
      });
      await page.goto(`${origin}/index.html?src=replay&file=/drive.ndjson&park=0&weather=0&scenery=off&theme=dark`);
      if (scene.lead) await page.waitForFunction(() => !document.querySelector("#leadTag").hidden);
      else await page.waitForFunction(() => !document.querySelector("#revNote").hidden);
      await page.waitForTimeout(1500);
      assert.equal(await page.locator("#stale").isHidden(), true);
      // Lane text preparation must not leave a second HUD or an active label behind.
      await page.waitForFunction(() => !document.querySelector(".lane-text-sample"));
      assert.equal(await page.locator("#roadLaneStatus").count(), 1);

      if (name === "away") {
        // Nothing is said while it stands, one message when it has left, and that goes by itself.
        assert.equal(await page.locator("#alert").isHidden(), true);
        await page.waitForFunction(() => !document.querySelector("#alert").hidden, null, { timeout: 25000 });
        assert.equal(await page.locator("#alert1").textContent(), "앞차가 출발했습니다");
        assert.equal(await page.locator("#alert").getAttribute("data-status"), "note");
        await page.waitForFunction(() => document.querySelector("#alert").hidden, null, { timeout: 15000 });
        await page.close();
        continue;
      }
      const tone = { approach: "soon", close: "now" }[name] || "";
      // Software rendering of the release model may take a while to settle.
      if (tone) await page.waitForFunction(t => document.querySelector("#leadTag").dataset.approach === t, tone);
      const look = await page.evaluate(() => ({
        gears: [...document.querySelectorAll("#gears span")].filter(e => e.offsetWidth).map(e => e.textContent).join(""),
        idle: !document.querySelector(".hud-tc").offsetWidth,
        arrows: !!document.querySelector("#sigLeft").offsetWidth,
        label: document.querySelector("#leadTag").getAttribute("aria-label"),
        tone: document.querySelector("#leadTag").dataset.approach || "",
        light: document.querySelector("#tsName").textContent,
        shown: document.querySelector("#leadValue").textContent,
      }));
      assert.equal(await page.evaluate(() => { const e = document.querySelector("#turnGuide"); return e.hidden ? "" : e.textContent.trim(); }),
        { busy: "오른쪽 갈림길 240 m", light: "좌회전 240 m" }[name] || "");
      const sign = await page.evaluate(() => { const e = document.querySelector("#speedLimit"); return e.offsetWidth ? e.textContent + (e.classList.contains("over") ? " over" : "") : ""; });
      assert.equal(sign, { busy: "100 over", approach: "80" }[name] || "");
      assert.equal(await page.evaluate(() => window.__cv.leadBrakeGlow.group.visible), name === "close", "only a braking car ahead is lit");
      // A car beside without a signal is shown on the road alone, and quietly.
      if (name === "beside") {
        assert.equal(look.idle, true);
        const zone = await page.evaluate(() => window.__cv.ego.zoneMats.right.opacity);
        assert.ok(zone > .15 && zone < .4, String(zone));
      }
      if (name === "busy") assert.equal(await page.locator("#sigRight").isVisible(), false);
      // Driving forward needs no gear letter.
      if (name === "quiet") assert.deepEqual(look, { gears: "", idle: true, arrows: false, label: "앞차 22.0 m", shown: "22", tone: "", light: "" });
      if (name === "busy") assert.deepEqual([look.idle, look.arrows, look.shown], [false, true, "128"]);
      if (name === "light") assert.deepEqual([look.idle, look.arrows, look.shown], [false, false, "4.3"]);
      // Large only at a standstill. The comma gives no time left, so none is shown.
      if (name === "light") assert.deepEqual([look.light, await page.locator("#tsSec").textContent()], ["초록불 추정", ""]);
      else assert.equal(look.light, "");
      assert.equal(look.tone, tone);
      if (name === "reverse") assert.equal(look.gears, "PRND");

      for (const [width, height] of windows) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(700);
        // Longest texts of parts this recording cannot drive by itself.
        const boxes = await page.evaluate(({ read, map }) => {
          // The app keeps writing to the element it knows; a copy keeps our text.
          const badge = document.querySelector("#mapShown");
          if (map) badge.style.setProperty("display", "block", "important"), (badge.textContent = map);
          const turn = document.querySelector("#turnGuide");
          if (!turn.hidden && !turn.dataset.copy) {
            const copy = turn.cloneNode(true);
            turn.dataset.copy = "1", turn.removeAttribute("id"), turn.style.display = "none", turn.after(copy);
            copy.querySelector("span").textContent = "오른쪽 진출로 1.2 km";
            copy.querySelector(".toward").textContent = "· 강변북로, 잠실대교, 서울춘천고속도로 방면";
          }
          return (0, eval)(`(${read})()`);
        }, { read: visible.toString(), map: scene.map });
        const at = `${name} ${width}x${height}`;
        // The distance to a turn is never cut off.
        if (scene.turn && await page.evaluate(() => { const e = document.querySelector("#turnGuide"), s = e.querySelector("span"); return s.getBoundingClientRect().right > e.getBoundingClientRect().right - 4 || s.scrollWidth > s.clientWidth + 1; }))
          faults.push(`${at}: the turn is cut off`);
        if (shots) await page.screenshot({ path: path.join(shots, `${name}-${width}x${height}.png`) });
        if (scene.light) {
          const spill = await page.evaluate(() => {
            const outer = document.querySelector(".hud-tc").getBoundingClientRect(), lamps = document.querySelector(".ts-lamps").getBoundingClientRect();
            return Math.max(outer.top - lamps.top, lamps.bottom - outer.bottom, outer.left - lamps.left, lamps.right - outer.right);
          });
          if (spill > 0) faults.push(`${at}: the lamps spill ${spill}px out of their pill`);
        }
        const list = Object.entries(boxes);
        for (const [i, [a, p]] of list.entries()) {
          if (p[0] < 0 || p[1] < 0 || p[2] > width + .5 || p[3] > height + .5) faults.push(`${at}: ${a} leaves the window ${p.map(Math.round)}`);
          for (const [b, q] of list.slice(i + 1)) {
            const w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]);
            if (w > 1 && h > 1) faults.push(`${at}: ${a} and ${b} overlap ${Math.round(w)}x${Math.round(h)}`);
          }
        }
        // The own car keeps clear of the messages and stays on screen.
        if (name !== "reverse") {
          const car = await page.evaluate(() => {
            const w = window.__cv.world, V = w.tmp.constructor;
            const p = w.project(new V(0, 0, window.__cv.ego.dims.length / 2), {});
            return [p.x, p.y, w.camera.zoom];
          });
          if (car[1] > height - 60 || car[1] < height * .4) faults.push(`${at}: own car at ${car[1] / height}`);
          if (width / height >= .8) assert.equal(car[2], 1);
          else assert.ok(car[2] > 1, at);
          if (boxes.alert && car[1] > boxes.alert[1] && Math.abs(car[0] - width / 2) < 40) faults.push(`${at}: message covers the own car`);
        } else assert.equal(await page.evaluate(() => window.__cv.world.camera.zoom), 1);
      }
      await page.close();
    }
    assert.deepEqual(faults, []);
    console.log(`Drive screen: ${only?.join(", ") ?? "all"} scenes in ${windows.length} windows, no overlap.`);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
