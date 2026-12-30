import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { bindUpdates, updateAllowed } from "../www/assets/phone-updates.mjs";

test("updates require fresh stationary evidence during a live session", () => {
  assert.equal(updateAllowed("live", "live", 0, 100), true);
  for (const [speed, age, paused] of [[.26, 20], [-1, 20], [null, 10], [0, 500], [0, -1], [0, 2, true]])
    assert.equal(updateAllowed("live", "live", speed, age, paused), false);
  assert.equal(updateAllowed("live", "offline", 12, 4000), false);
  assert.equal(updateAllowed("live", "idle", undefined, Infinity), true);
  assert.equal(updateAllowed("sim", "live", 20, 10), true);
});

test("only a metadata check runs automatically, and each later step needs an explicit action", () => {
  const requests = [];
  let stopped = false;
  const host = { CarrotNative: { supportsUpdates: () => true, requestUpdate: s => requests.push(s) } };
  const button = { hidden: true, addEventListener(k, listener) { this[k] = listener; } };
  const settings = { toggleAttribute(k, v) { this[k] = v; }, setAttribute() {} };
  const doc = { getElementById: id => id === "appUpdate" ? button : settings,
    addEventListener(k, listener) { this[k] = listener; } };
  bindUpdates(() => stopped, host, doc);
  assert.equal(button.hidden, false);
  host.__cvUpdate("available", "2.33", 42000001);
  assert.equal(settings["data-update"], true);
  assert.match(button.textContent, /2.33.*43 MB/);
  button.click();
  assert.deepEqual(requests, ["auto"]);
  assert.match(button.textContent, /정차/);
  stopped = true;
  button.click();
  host.__cvUpdate("downloading", "2.33", 42000001);
  button.click();
  doc.visibilitychange();
  host.__cvUpdate("ready", "2.33", 42000001);
  doc.visibilitychange();
  assert.deepEqual(requests, ["auto", "available"]);
  button.click();
  host.__cvUpdate("permission", "2.33", 42000001);
  doc.visibilitychange();
  assert.deepEqual(requests, ["auto", "available", "ready"]);
  button.click();
  host.__cvUpdate("current");
  assert.equal(settings["data-update"], false);
  assert.deepEqual(requests, ["auto", "available", "ready", "permission"]);
});

test("web and trial builds leave the control hidden", () => {
  bindUpdates(() => true, {}, {});
  bindUpdates(() => true, { CarrotNative: { supportsUpdates: () => false } }, {});
});

test("the build, updater and manifest agree on one package and certificate", async () => {
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const main = await read("android/AndroidManifest.xml");
  const trial = await read("android/AndroidManifest.trial.xml");
  const updater = await read("android/com/carrotvision3d/app/PhoneRelease.java");
  const script = await read("tools/build_apk.py");
  const [, app] = main.match(/package="([^"]+)"/);
  const [, cert] = script.match(/CERTIFICATE = "([a-f0-9]{64})"/);
  assert.ok(updater.includes('APP = "' + app + '"'));
  assert.ok(updater.includes('CERT = "' + cert + '"'));
  assert.ok(main.includes('android:authorities="' + app + '.updates" android:exported="false"'));
  assert.match(main, /android.permission.REQUEST_INSTALL_PACKAGES/);
  assert.doesNotMatch(trial, /REQUEST_INSTALL_PACKAGES|UpdateProvider/);
});
