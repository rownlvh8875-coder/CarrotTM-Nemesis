import test from "node:test";
import assert from "node:assert/strict";
import { SmallWindow } from "../www/assets/small-window.mjs";

const part = () => ({ hidden: false, checked: false, on: {}, addEventListener(name, run) { this.on[name] = run; } });
function setup({ host = {}, stored = null } = {}) {
  const calls = [], classes = new Set(), kept = { value: stored };
  const parts = { row: part(), box: part(), button: part(),
    root: { classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } } };
  const small = new SmallWindow({ ...parts, onOpen: () => calls.push("opened"),
    host: host && { supportsSmallWindow: () => true, openSmallWindow: () => calls.push("open"), autoSmallWindow: on => calls.push(on), ...host },
    storage: { getItem: () => kept.value, setItem: (_, value) => { kept.value = value; } } });
  return { small, calls, classes, kept, ...parts };
}

test("follows to another app only while something is shown, and tells the phone once", () => {
  const { small, calls } = setup();
  for (const showing of [false, false, true, true, false]) small.update(showing);
  assert.deepEqual(calls, [false, true, false]);
});

test("the switch is on at first, is kept and stops the following", () => {
  const { small, calls, box, kept } = setup();
  assert.equal(box.checked, true);
  small.update(true);
  box.checked = false; box.on.change();
  small.update(true);
  assert.deepEqual(calls, [true, false]);
  assert.equal(kept.value, "0");
  assert.equal(setup({ stored: "0" }).box.checked, false);
});

test("the button opens it, and the page knows its size", () => {
  const { small, calls, button, classes } = setup();
  button.on.click();
  small.changed(true);
  assert.ok(classes.has("is-pip"));
  small.changed(false);
  assert.ok(!classes.has("is-pip"));
  assert.deepEqual(calls, ["open", "opened"]);
});

test("no row and no calls where the phone has no small window, also with an older app", () => {
  const none = setup({ host: { supportsSmallWindow: () => false } });
  assert.equal(none.row.hidden, true);
  none.small.update(true);
  assert.deepEqual(none.calls, [false]);
  assert.equal(setup({ host: null }).row.hidden, true);
  setup({ host: { autoSmallWindow: undefined } }).small.update(true);
});
