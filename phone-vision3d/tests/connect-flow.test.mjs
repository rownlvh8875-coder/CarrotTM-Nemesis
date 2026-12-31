import test from "node:test";
import assert from "node:assert/strict";
import { connectKind, pickHost, scanDue, longPress, mayOpenPanel } from "../www/assets/connect-flow.mjs";

const base = { now: 1000, since: 0, connected: false, hosts: [], host: "", canFind: true };

test("searching shows one line for twenty seconds, then asks for the address", () => {
  assert.equal(connectKind(base), "searching");
  assert.equal(connectKind({ ...base, now: 19999 }), "searching");
  assert.equal(connectKind({ ...base, now: 20000 }), "manual");
  assert.equal(connectKind({ ...base, now: 90000, connected: true }), null);
});

test("a browser that cannot search asks at once unless it knows an address", () => {
  assert.equal(connectKind({ ...base, canFind: false }), "manual");
  assert.equal(connectKind({ ...base, canFind: false, host: "10.0.0.5" }), "searching");
});

test("a choice appears only for several unknown commas", () => {
  const hosts = ["10.0.0.5", "10.0.0.6"];
  assert.equal(connectKind({ ...base, hosts }), "many");
  assert.equal(connectKind({ ...base, hosts, host: "10.0.0.6" }), "searching");
  assert.equal(pickHost(hosts, ""), "");
  assert.equal(pickHost(hosts, "10.0.0.6"), "10.0.0.6");
});

test("a changed address replaces the saved one when one comma answers", () => {
  assert.equal(pickHost(["10.0.0.9"], "10.0.0.5"), "10.0.0.9");
  assert.equal(pickHost([], "10.0.0.5"), "");
});

test("the hotspot is searched at once, not after the saved address has failed", () => {
  const scan = { now: 10, last: -Infinity, downSince: 10, misses: 0, everLive: false };
  assert.equal(scanDue(scan), true);
  assert.equal(scanDue({ ...scan, everLive: true }), false);
  assert.equal(scanDue({ ...scan, everLive: true, now: 1510 }), true);
});

test("searching repeats while the comma is still starting, never slower than 20 s", () => {
  const scan = { downSince: 0, last: 0, misses: 1, everLive: false };
  assert.equal(scanDue({ ...scan, now: 5999 }), false);
  assert.equal(scanDue({ ...scan, now: 6000 }), true);
  assert.equal(scanDue({ ...scan, misses: 30, now: 20000 }), true);
});

test("the panel opens only while standing, or once the car has been silent", () => {
  assert.equal(mayOpenPanel("live", 0, 100), true);
  assert.equal(mayOpenPanel("live", 12, 100), false);
  assert.equal(mayOpenPanel("live", 12, 2000), false);
  assert.equal(mayOpenPanel("live", 12, 5000), true);
  assert.equal(mayOpenPanel("live", undefined, Infinity), true);
  assert.equal(mayOpenPanel("sim", 20, 50), true);
});

function surface() {
  const on = {}, timers = [];
  let opened = 0;
  longPress({ addEventListener: (name, f) => { on[name] = f; } }, () => { opened++; },
    { set: f => timers.push(f), clear: id => { timers[id - 1] = null; } });
  const at = (x, y, extra) => ({ clientX: x, clientY: y, button: 0, isPrimary: true, target: { closest: () => null }, preventDefault() {}, ...extra });
  return { on, at, fire: () => timers.forEach(f => f?.()), get opened() { return opened; } };
}

test("a still finger opens the panel; a drag, a second finger or a button does not", () => {
  let s = surface();
  s.on.pointerdown(s.at(50, 50)); s.on.pointermove(s.at(54, 53)); s.fire();
  assert.equal(s.opened, 1);
  s = surface();
  s.on.pointerdown(s.at(50, 50)); s.on.pointermove(s.at(70, 50)); s.fire();
  assert.equal(s.opened, 0);
  s = surface();
  s.on.pointerdown(s.at(50, 50)); s.on.pointerdown(s.at(90, 50, { isPrimary: false })); s.fire();
  assert.equal(s.opened, 0);
  s = surface();
  s.on.pointerdown(s.at(50, 50, { target: { closest: () => ({}) } })); s.fire();
  assert.equal(s.opened, 0);
  s = surface();
  s.on.pointerdown(s.at(50, 50)); s.on.pointerup(s.at(50, 50)); s.fire();
  assert.equal(s.opened, 0);
});
