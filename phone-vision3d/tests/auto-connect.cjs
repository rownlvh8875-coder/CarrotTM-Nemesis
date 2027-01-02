// Finding and keeping the comma without a tap. Same setup as drive-screen.cjs:
//   NODE_PATH=<playwright> CHROMIUM=<browser> node tests/auto-connect.cjs
// The phone and the comma are stand-ins; nothing leaves this machine.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(process.env.RELEASE_WWW || path.join(__dirname, "../www"));
const origin = "http://appassets.androidplatform.net", shots = process.env.SHOTS;
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".glb": "model/gltf-binary", ".woff2": "font/woff2" };

function standIn(saved) {
  if (saved) localStorage.setItem("carrot-vision3d.settings.v1", JSON.stringify(saved));
  window.searches = [];
  window.sockets = [];
  window.CarrotNative = { findDevices: () => searches.push(performance.now()) };
  window.WebSocket = class {
    static OPEN = 1;
    constructor(url) { this.url = url; this.readyState = 0; sockets.push(this); }
    close() { this.readyState = 3; }
  };
  // Drives the real bus the way a decoded message does.
  window.drive = (speed, gear = "drive") => {
    const { source, bus } = window.__cv, socket = source.ws;
    if (socket.readyState === 0) socket.readyState = 1, socket.onopen?.();
    source.state = "live", source.gotData = true;
    const xf = Array.from({ length: 33 }, (_, i) => i * 4), zero = xf.map(() => 0);
    const line = y => ({ x: xf, y: xf.map(() => y), z: zero });
    let frame = 0;
    window.feed = setInterval(() => {
      // A real message also resets the silence watchdog and ends a rescue.
      if (source.rescue.active || source.rescue.failed) source.endRescue();
      const t = source.lastMsg = performance.now(), push = (service, decoded) => bus.push({ t: t / 1000, service, decoded }, t);
      if (!window.pauseCar) push("carState", { gearShifter: gear, vEgo: window.noSpeed ? null : speed,
        leftBlinker: !!window.testSignals, leftBlindspot: !!window.testSignals });
      if (window.testSignals && !window.pauseAssist) push("selfdriveState", {enabled:true});
      push("modelV2", { frameId: window.freezeModel ? frame : ++frame, position: line(0), laneLines: [-5.2, -1.7, 1.7, 5.2].map(line),
        laneLineProbs: [.9, .9, .9, .9], laneLineStds: [.1, .1, .1, .1], roadEdges: [-6, 6].map(line), roadEdgeStds: [.2, .2] });
      push("radarState", { leadOne: { status: true, radar: true, dRel: 25, yRel: 0, vRel: 0, vLeadK: speed, radarTrackId: 3, modelProb: .99 },
        leadTwo: { status: false } });
    }, 50);
  };
}

async function open(browser, saved, size = { width: 412, height: 892 }) {
  const page = await browser.newPage({ viewport: size });
  page.errors = [];
  page.on("pageerror", e => page.errors.push(String(e)));
  page.on("console", m => { if (m.text().startsWith("[render]")) page.errors.push(m.text()); });
  await page.route("**/*", route => {
    const url = new URL(route.request().url()), file = path.resolve(root, "." + url.pathname);
    return url.origin === origin && file.startsWith(root + path.sep) && fs.existsSync(file)
      ? route.fulfill({ path: file, contentType: types[path.extname(file)] }) : route.abort();
  });
  await page.addInitScript(standIn, saved);
  await page.goto(origin + "/index.html?theme=light");
  await page.waitForFunction(() => window.__cv?.source && window.searches.length > 0);
  return page;
}
const host = page => page.evaluate(() => window.__cv.source.host);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png") }); };
async function hold(page, x = 200, y = 300) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(750);
  await page.mouse.up();
}

async function holdNotice(page, selector, opens = true) {
  const [x, y] = await page.evaluate(selector => {
    const box = document.querySelector(selector).getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  }, selector);
  await hold(page, x, y);
  assert.equal(await page.locator("#phonePanel").isVisible(), opens, "hold on " + selector);
  if (!opens) return;
  await page.evaluate(() => window.__cvBack());
}

const cases = {
  async "first start"(browser) {
    const page = await open(browser, null);
    assert.equal(await host(page), "");
    await page.locator("#connect[data-kind=searching]").waitFor();
    await holdNotice(page, "#connectTitle");
    // Without a comma the simulation is one tap away, and so is the way back.
    assert.equal(await page.locator("#simBar").isVisible(), false);
    await page.locator("#connectSim").click();
    await page.locator("#simBar").waitFor();
    assert.equal(await page.evaluate(() => document.getElementById("panelStructures") === null), true);
    assert.equal(await page.locator("#toast").isVisible(), false);
    await page.waitForFunction(() => window.__cv.scenery.passage.mesh.visible);
    assert.equal(await page.locator("#tourStop").isVisible(),true);
    await page.evaluate(()=>{
      const menu=document.getElementById("tourStop");
      menu.value=Array.from(menu.options).find(o=>o.text==="주차 구획").value;
      menu.dispatchEvent(new Event("change"));
    });
    await page.waitForFunction(()=>window.__cv.scenery.onAccess &&
      window.__cv.scenery.map.objects.some(o=>o.kind==="stall"));
    await page.locator("#simExit").click();
    await page.locator("#connect[data-kind=searching]").waitFor();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("#connectTitle").textContent(), "콤마를 찾는 중");
    assert.equal(await page.locator("#connectHost").isVisible(), false);
    assert.equal(await page.evaluate(() => window.__cv.road.surface.mesh.visible), true, "an empty road is there");
    assert.match(await page.locator("#toastText").textContent(), /OpenStreetMap/);
    await shot(page, "searching");
    await page.locator("#toastOk").click();
    await page.evaluate(() => window.__cvDevices(["192.168.43.7"]));
    assert.equal(await host(page), "192.168.43.7");
    await page.evaluate(() => window.drive(0));
    await page.locator("#connect").waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("carrot-vision3d.settings.v1")).host), "192.168.43.7");
    // A long press while standing opens the few things that are left.
    await hold(page);
    assert.equal(await page.locator("#phonePanel").isVisible(), true);
    assert.equal(await page.locator("#panelHost").inputValue(), "192.168.43.7");
    assert.equal(await page.locator("#phonePanel .panel-row").count(), 7);
    // Whether the surveyed lanes are in use has to be visible here: there is no other settings screen.
    assert.equal(await page.locator("#optHdLanePaint").isVisible(), true);
    assert.match(await page.locator("#hdPackStatus").innerText(), /^적용한 지도: 판교JC–조남JC/);
    await page.locator("#panelClose").evaluate(button => button.scrollIntoView());
    assert.equal(await page.locator("#panelClose").isVisible(), true);
    await shot(page, "panel");
    assert.equal(await page.evaluate(() => window.__cvBack()), true);
    assert.equal(await page.locator("#phonePanel").isVisible(), false);
    // An empty address is no mistake: it starts the search again.
    await hold(page);
    await page.locator("#panelHost").fill("");
    await page.locator("#panelConnect").click();
    assert.equal(await page.locator("#phonePanel").isVisible(), false);
    assert.equal(await page.locator("#panelHostError").isHidden(), true);
    await page.evaluate(() => window.__cvDevices(["192.168.43.7"]));
    assert.equal(await host(page), "192.168.43.7");
    return page;
  },
  async "changed address"(browser) {
    const page = await open(browser, { host: "192.168.43.5", src: "sim", theme: "dark", quality: "low", noise: "high" });
    assert.equal(await host(page), "192.168.43.5", "the saved address is tried");
    assert.ok(await page.evaluate(() => window.searches[0] - window.__cv.source.t0) < 1000, "beside the search");
    assert.deepEqual(await page.evaluate(() => [window.__cv.settings.quality, window.__cv.settings.noise]),
      await page.evaluate(() => [window.__cv.config.QUALITY.default, window.__cv.config.NOISE.default]));
    await page.evaluate(() => window.__cvDevices(["192.168.43.9"]));
    assert.equal(await host(page), "192.168.43.9");
    return page;
  },
  async "two commas"(browser) {
    const page = await open(browser, null);
    await page.evaluate(() => window.__cvDevices(["192.168.43.7", "192.168.43.8"]));
    await page.locator("#connect[data-kind=many]").waitFor();
    assert.equal(await page.locator("#connectList button").count(), 2);
    await shot(page, "many");
    await holdNotice(page, "#connectTitle");
    assert.equal(await page.locator("#toast").isVisible(), false, "nothing covers the choice");
    await page.locator("#connectList button:last-child").click();
    await page.locator("#toast").waitFor(); // the notice comes back
    assert.equal(await host(page), "192.168.43.8");
    return page;
  },
  async "an older comma refuses optional data"(browser) {
    const page = await open(browser, { host: "192.168.43.7" });
    await page.evaluate(() => {
      const s = window.__cv.source, last = s.lastMsg;
      const decoder = s.decoder;
      try {
        s.decoder = { decodeFrames: () => [] };
        s.onMessage({ data: "{}" });
        s.onMessage({ data: new ArrayBuffer(0) });
        if (s.lastMsg !== last || s.gotData) throw Error("false heartbeat");
        const original = s.ws;
        s.startRescue();
        s.stepRescue(performance.now() + 5000);
        if (!s.rescue.ws) throw Error("no rescue socket");
        s.rescue.ws.onmessage({ data: new ArrayBuffer(0) });
        if (!s.rescue.active || s.ws !== original) throw Error("empty rescue replaced socket");
        s.endRescue();
      } finally { s.decoder = decoder; }
    });
    const asked = i => page.evaluate(i => decodeURIComponent(window.sockets.at(i).url), i);
    assert.match(await asked(-1), /liveTracks/);
    const refuse = () => page.evaluate(async () => {
      const n = window.sockets.length;
      window.__cv.source.ws.onclose({ code: 1008 });
      while (window.sockets.length === n) await new Promise(r => setTimeout(r, 50));
    });
    await refuse();
    assert.doesNotMatch(await asked(-1), /liveTracks/);
    assert.match(await asked(-1), /gpsLocationExternal/, "the position survives without the radar points");
    await refuse();
    assert.doesNotMatch(await asked(-1), /liveTracks|gpsLocationExternal/);
    // Live with the least: ask on the side for everything, then for all but the radar points.
    const before = await page.evaluate(() => {
      const s = window.__cv.source, n = window.sockets.length;
      s.ws.readyState = 1, s.ws.onopen(), s.state = "live", s.probeOptional();
      return n;
    });
    assert.match(await asked(before), /liveTracks/);
    await page.evaluate(i => window.sockets[i].onclose({ code: 1008 }), before);
    assert.match(await asked(before + 1), /gpsLocationExternal/);
    assert.doesNotMatch(await asked(before + 1), /liveTracks/);
    await page.evaluate(i => window.sockets[i].onopen(), before + 1);
    assert.equal(await page.evaluate(() => window.__cv.source.drop), 1);
    return page;
  },
  async "a drive is recorded and saved"(browser) {
    const page = await open(browser, { host: "192.168.43.7" });
    await page.locator("#toastOk").click();
    await page.evaluate(() => {
      window.saved = [];
      Object.assign(window.CarrotNative, { saveBegin: name => (window.saved.push(name), true),
        saveChunk: part => (window.saved.push(part), true), saveEnd: () => "Download/CarrotVision3D/" + window.saved[0] });
      window.drive(0);
    });
    await page.waitForTimeout(500);
    await hold(page);
    await page.locator("#panelRec").click();
    await page.locator("#recBar").waitFor();
    await page.waitForTimeout(1500);
    await shot(page, "recording");
    await hold(page);
    assert.equal(await page.locator("#panelRec").textContent(), "기록 끝내고 저장");
    await page.locator("#panelRec").click();
    await page.waitForFunction(() => document.querySelector("#toastText").textContent.includes("carrot-rec-"));
    assert.equal(await page.locator("#recBar").isVisible(), false);
    const rows = await page.evaluate(async () => {
      const bytes = Uint8Array.from(window.saved.slice(1).map(atob).join(""), c => c.charCodeAt(0));
      const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
      return text.trim().split("\n").map(JSON.parse);
    });
    assert.equal(rows[0].meta.format, "carrot-vision3d-recording");
    for (const name of ["carState", "modelV2", "radarState"]) assert.ok(rows.filter(r => r.service === name).length > 10, name);
    return page;
  },
  async "vehicle and assist feeds expire independently and recover without a socket change"(browser) {
    const page = await open(browser, {host:"192.168.43.7"});
    await page.evaluate(() => {window.testSignals=true;window.drive(15);});
    await page.waitForFunction(() => window.__cv.vehicles.lead && document.querySelector("#chipEngaged.on") &&
      document.querySelector("#sigLeft.bsd-on") && document.querySelector("#speed").textContent==="54");
    const state = () => page.evaluate(() => ({
      speed:document.querySelector("#speed").textContent,
      blind:!!document.querySelector("#sigLeft.bsd-on"),
      active:!!document.querySelector("#chipEngaged.on"),
      lead:!!window.__cv.vehicles.lead,
      stale:!document.querySelector("#stale").hidden
    }));
    await page.evaluate(()=>{window.noSpeed=true;});
    await page.waitForTimeout(1300);
    assert.deepEqual(await state(),{speed:"–",blind:true,active:true,lead:false,stale:false});
    assert.equal(await page.evaluate(()=>window.__cv.camera.moving),true);
    // A live null speed is unknown, not a stop. A straight road at
    // 15 m/s has neutral framing; losing speed must not trigger a zoom.
    const frame = await page.evaluate(()=>window.__cv.world.contextView);
    assert.ok(Math.abs(frame.width)<.01 && Math.abs(frame.range)<.01,
      "unexpected slow-speed framing "+JSON.stringify(frame));
    await page.evaluate(()=>{window.noSpeed=false;window.pauseCar=true;});
    await page.waitForTimeout(1300);
    // Radar tracking requires a fresh ego speed. Losing assist alone does not.
    assert.deepEqual(await state(),{speed:"–",blind:false,active:true,lead:false,stale:false});
    assert.equal(await page.evaluate(()=>window.__cv.camera.moving),true);
    await page.evaluate(()=>{window.pauseCar=false;window.pauseAssist=true;});
    await page.waitForTimeout(1300);
    assert.deepEqual(await state(),{speed:"54",blind:true,active:false,lead:true,stale:false});
    await page.evaluate(()=>{window.pauseAssist=false;});
    await page.waitForFunction(()=>!!document.querySelector("#chipEngaged.on"));
    await page.evaluate(()=>clearInterval(window.feed));
    return page;
  },
  async "a frozen model expires despite transport heartbeats and recovers on a new frame"(browser) {
    const page = await open(browser, { host: "192.168.43.7" });
    await page.evaluate(() => window.drive(15));
    await page.waitForFunction(() => window.__cv.vehicles.lead && !document.querySelector("#leadTag").hidden);
    const before = await page.evaluate(() => {
      window.freezeModel = true;
      return window.__cv.bus.entry("modelV2").count;
    });
    await page.waitForTimeout(2100);
    const expired = await page.evaluate(() => ({
      packets: window.__cv.bus.entry("modelV2").count,
      warning: !document.querySelector("#stale").hidden,
      lead: !!window.__cv.vehicles.lead,
    }));
    assert.ok(expired.packets > before + 5);
    assert.ok(expired.warning && !expired.lead, JSON.stringify(expired));
    await page.evaluate(() => { window.freezeModel = false; });
    await page.waitForFunction(() => document.querySelector("#stale").hidden && window.__cv.vehicles.lead);
    await page.evaluate(() => clearInterval(window.feed));
    return page;
  },
  async "signal lost while driving"(browser) {
    const page = await open(browser, { host: "192.168.43.7" });
    await page.locator("#toastOk").click();
    await page.evaluate(() => window.drive(15));
    await page.waitForFunction(() => window.__cv.vehicles.lead && !document.querySelector("#leadTag").hidden);
    await hold(page);
    assert.equal(await page.locator("#phonePanel").isVisible(), false, "never while driving");
    assert.match(await page.locator("#toastText").textContent(), /정차 후/);
    await page.waitForFunction(() => window.__cv.driveCheck.drive?.renderMs >= 5000, null, { timeout: 15000 });
    const seen = await page.evaluate(() => new Promise(done => {
      clearInterval(window.feed);
      const socket = window.__cv.source.ws;
      socket.readyState = 3, socket.onclose?.({ code: 1006 });
      const out = {}, view = document.querySelector("#view"), start = window.__cv.bus.age("modelV2", performance.now());
      const began = performance.now() - start;
      const look = () => {
        const age = performance.now() - began;
        if (view.classList.contains("is-fading")) out.fading ??= age;
        if (!document.querySelector("#stale").hidden) out.lost ??= age;
        if (!window.__cv.vehicles.lead) out.cleared ??= age;
        out.title = document.querySelector("#staleTitle").textContent;
        age > 3000 ? done(out) : setTimeout(look, 20);
      };
      look();
    }));
    await shot(page, "lost");
    assert.ok(seen.fading >= 550 && seen.fading < 1000, "fades " + seen.fading);
    assert.ok(seen.lost >= 1350 && seen.lost < 2000, "says so " + seen.lost);
    assert.ok(seen.cleared < 2000, "cars go " + seen.cleared);
    assert.equal(seen.title, "신호 끊김");
    await holdNotice(page, "#staleTitle");
    assert.match(await page.evaluate(() => document.querySelector("#driveCheckLines").textContent), /이동 중 평균 [1-9][0-9]* FPS/);
    await page.waitForFunction(() => window.searches.length > 1, null, { timeout: 9000 });
    return page;
  },
  async "nobody answers"(browser) {
    const page = await open(browser, null, { width: 892, height: 412 });
    await page.evaluate(() => window.__cvDevices([]));
    await page.locator("#connect[data-kind=manual]").waitFor({ timeout: 25000 });
    assert.ok(await page.evaluate(() => performance.now()) > 19000);
    await page.waitForTimeout(400);
    await shot(page, "manual");
    await holdNotice(page, "#connectSub");
    assert.ok(await page.evaluate(() => window.searches.length) >= 2, "keeps searching");
    await holdNotice(page, "#connectIp", false);
    await page.locator("#connectIp").fill("nonsense!");
    await page.locator("#connectGo").click();
    assert.equal(await page.locator("#connectErr").isVisible(), true);
    await page.locator("#connectIp").fill("http://192.168.43.20:7000/");
    await page.locator("#connectGo").click();
    assert.equal(await host(page), "192.168.43.20");
    return page;
  },
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const failed = [];
    await Promise.all(Object.entries(cases).map(async ([name, run]) => {
      try { const page = await run(browser); assert.deepEqual(page.errors, []); console.log("ok   " + name); }
      catch (error) { failed.push(name); console.log("FAIL " + name + "\n" + error.message); }
    }));
    if (failed.length) process.exitCode = 1;
  } finally { await browser.close(); }
})();
