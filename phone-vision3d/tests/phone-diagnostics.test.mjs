import test from "node:test";
import assert from "node:assert/strict";
import {RenderRate, ThermalQuality, startPhoneDiagnostics} from "../www/assets/phone-diagnostics.js";

test("all Android thermal values impose a ceiling on the selected quality", () => {
  const profiles = ["high", "high", "medium", "low", "low", "low", "low"];
  for (const [status, max] of profiles.entries()) {
    const thermal = new ThermalQuality();
    thermal.observe(status, 100);
    assert.equal(thermal.status, status);
    assert.equal(thermal.effective("high"), max);
    assert.equal(thermal.effective("low"), "low");
  }
});

test("cooling requires continuous lower pressure, heating takes effect at once", () => {
  const thermal = new ThermalQuality();
  thermal.observe(3, 0);
  for (let t = 5000; t <= 60000; t += 5000) {
    thermal.observe(2, t);
    assert.equal(thermal.effective("high"), "low");
  }
  thermal.observe(2, 65000);
  assert.equal(thermal.effective("high"), "medium");
  thermal.observe(0, 70000);
  thermal.observe(3, 75000);
  assert.equal(thermal.effective("medium"), "low");
  for (let t = 80000; t <= 140000; t += 5000) thermal.observe(0, t);
  assert.equal(thermal.effective("medium"), "medium");
  assert.equal(thermal.effective("high"), "high");
});

test("unknown readings and a background gap cannot release an active cap", () => {
  const thermal = new ThermalQuality();
  for (const invalid of [null, undefined, "", "0", -1, 7, Infinity, 2.2]) {
    thermal.observe(invalid, 0);
    assert.equal(thermal.status, null);
    assert.equal(thermal.effective("medium"), "medium");
  }
  thermal.observe(4, 0);
  thermal.observe(1, 5000);
  thermal.observe(null, 10000);
  assert.equal(thermal.effective("high"), "low");
  thermal.observe(1, 15000);
  thermal.observe(1, 80000);
  assert.equal(thermal.effective("high"), "low");
  for (let t = 85000; t <= 140000; t += 5000) thermal.observe(1, t);
  assert.equal(thermal.effective("high"), "high");
});

test("FPS counts submitted renders over actual elapsed foreground time", () => {
  const rate = new RenderRate();
  rate.reset(40);
  assert.equal(rate.sample(1040), null);
  for (let i = 0; i < 45; i++) rate.frame();
  assert.equal(rate.sample(2540), 30);
  assert.equal(rate.sample(3540), 0);
  rate.reset(60000);
  assert.equal(rate.sample(61000), null);
});

function page(t, origin, fetchThermal) {
  const document = new EventTarget();
  const settings = {textContent: ""};
  const debug = {textContent: ""};
  document.hidden = false;
  document.getElementById = id => ({phoneDiagnostics: settings, debugPhone: debug})[id];
  for (const [name, value] of Object.entries({
    location: {origin}, document, window: new EventTarget(), fetch: fetchThermal,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true, writable: true});
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  t.mock.timers.enable({apis: ["setTimeout", "setInterval", "Date"], now: 0});
  t.mock.method(performance, "now", () => Date.now());
  return {settings, debug, document};
}

const nextTask = () => new Promise(resolve => setImmediate(resolve));

test("foreground thermal response changes the renderer without writing preferences", async t => {
  const requests = [];
  let status = 3;
  const ui = page(t, "http://appassets.androidplatform.net", async (url, options) => {
    requests.push({url, options});
    return {ok: true, json: async () => ({status})};
  });
  let preferred = "high";
  const applied = [];
  const diagnostics = startPhoneDiagnostics({
    getQuality: () => preferred,
    applyQuality: quality => applied.push(quality),
  });
  await nextTask();
  assert.deepEqual(applied, ["high", "low"]);
  assert.equal(diagnostics.effectiveQuality, "low");
  assert.equal(preferred, "high");
  assert.match(ui.settings.textContent, /발열 심각 · 적용 품질 낮음 \(발열 제한\)/);
  assert.match(ui.debug.textContent, /발열 심각/);
  assert.equal(requests[0].url, "/__tm/device/thermal");
  assert.equal(requests[0].options.mode, "same-origin");
  assert.equal(requests[0].options.headers["X-TM-Diagnostics"], "thermal");

  preferred = "medium";
  diagnostics.refreshQuality();
  assert.deepEqual(applied, ["high", "low"]);
  status = 0;
  for (let i = 0; i < 13; i++) {
    t.mock.timers.tick(5000);
    await nextTask();
  }
  assert.equal(diagnostics.effectiveQuality, "medium");
  assert.deepEqual(applied, ["high", "low", "medium"]);
  assert.doesNotMatch(ui.settings.textContent, /발열 제한/);
});

test("thermal limits affect custom effects even when the user already selected low", async t => {
  let status = 2;
  const ui = page(t, "http://appassets.androidplatform.net", async () => ({
    ok: true, json: async () => ({status}),
  }));
  const applied = [];
  startPhoneDiagnostics({
    getQuality: () => "low",
    applyQuality: (quality, cap) => applied.push([quality, cap]),
  });
  await nextTask();
  status = 3;
  t.mock.timers.tick(5000);
  await nextTask();
  status = null;
  t.mock.timers.tick(5000);
  await nextTask();
  assert.deepEqual(applied, [["low", "high"], ["low", "medium"], ["low", "low"]]);
  assert.match(ui.settings.textContent, /발열 확인 불가 · 적용 품질 낮음/);
});

test("ordinary browsers skip native polling and report only scene frames", t => {
  const ui = page(t, "http://127.0.0.1:8080", () => assert.fail("Unexpected native poll"));
  const diagnostics = startPhoneDiagnostics({getQuality: () => "high", applyQuality() {}});
  assert.match(ui.settings.textContent, /– FPS · 휴대폰 발열 확인 불가/);
  for (let i = 0; i < 27; i++) diagnostics.frame();
  t.mock.timers.tick(1000);
  assert.match(ui.settings.textContent, /27\.0 FPS/);
  ui.document.hidden = true;
  ui.document.dispatchEvent(new Event("visibilitychange"));
  diagnostics.frame();
  t.mock.timers.tick(60000);
  ui.document.hidden = false;
  ui.document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(1000);
  assert.match(ui.settings.textContent, /– FPS/);
});

test("a late pre-background response cannot overwrite a fresh foreground reading", async t => {
  const requests = [];
  const ui = page(t, "http://appassets.androidplatform.net", (url, {signal}) =>
    new Promise(resolve => requests.push({signal, resolve})));
  const diagnostics = startPhoneDiagnostics({getQuality: () => "high", applyQuality() {}});
  ui.document.hidden = true;
  ui.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests[0].signal.aborted, true);
  ui.document.hidden = false;
  ui.document.dispatchEvent(new Event("visibilitychange"));
  requests[1].resolve({ok: true, json: async () => ({status: 0})});
  await nextTask();
  requests[0].resolve({ok: true, json: async () => ({status: 4})});
  await nextTask();
  assert.equal(diagnostics.effectiveQuality, "high");
  assert.match(ui.settings.textContent, /발열 정상/);
});
