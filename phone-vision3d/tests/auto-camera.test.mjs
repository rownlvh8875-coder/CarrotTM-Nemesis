import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AutoCamera, PhoneOrbitCamera, applyDriveOrbit, pathCurvature } from '../www/assets/auto-camera.js';
import { Pu as PerspectiveCamera, W as Vector3 } from '../www/assets/three-runtime.js';

function near(actual, expected, label = '') {
  assert.ok(Math.abs(actual - expected) < 0.0001, label + ' (' + actual + ', expected ' + expected + ')');
}
function pose(camera) {
  return { yaw: camera.yaw, pitch: camera.pitch, zoom: camera.zoom };
}

const data = readFileSync(new URL('./fixtures/auto-camera.tsv', import.meta.url), 'utf8').trimEnd();
test('replays the archived Java camera, including each interval’s exact count of pose changes', () => {
  let previous, camera;
  for (const row of data.split('\n').slice(1)) {
    const [name, ...cells] = row.split('\t');
    const [from, to, step, active, speedKph, fallback, turnClass, turnM, displayTurnM, curve,
      freshVision, motionAccelMps2, , changes, yaw, pitch, zoom] = cells.map(Number);
    if (name !== previous) camera = new AutoCamera();
    previous = name;
    switch (cells[12]) {
      case 'drag359': camera.yaw = 359; camera.manualInput(from, true); break;
      case 'release': camera.endGesture(from); break;
      case 'dial45': camera.yaw = 45; camera.manualInput(from, false); break;
      case 'pause': camera.pause(from); break;
    }
    const xs = Array.from({ length: 25 }, (_, i) => i);
    const curvature = pathCurvature(xs, xs.map(x => 0.5 * curve * x * x));
    const turnSide = [1, 3].includes(turnClass) ? -1 : [2, 4].includes(turnClass) ? 1 : 0;
    const frame = { speedKph, turnSide, turnM, displayTurnM, motionSpeedMps: speedKph / 3.6,
      curvature, freshVision: Boolean(freshVision), motionAccelMps2 };
    let changed = 0;
    for (let now = from; now <= to; now += step) changed += +camera.sample(active, frame, fallback, now);
    assert.equal(changed, changes, name + ' ' + from);
    near(camera.yaw, yaw, name);
    near(camera.pitch, pitch, name);
    near(camera.zoom, zoom, name);
  }
});

test('settled cruise with ±2 km/h jitter and alternating accelerometer noise stays still for 55 seconds', () => {
  const noise = [0, 2, -1, 1, -2, 0, -1, 2, -2, 1];
  for (const center of [60, 63]) {
    const camera = new AutoCamera();
    let activeMs = 0;
    for (let now = 0; now <= 60000; now += 100) {
      const i = now / 100;
      const changed = camera.sample(true, { speedKph: center + noise[i % noise.length],
        motionAccelMps2: i % 2 ? -0.2 : 0.2 }, -1, now);
      if (changed) activeMs += 100;
      if (now > 5000) assert.equal(changed, false);
    }
    assert.ok(activeMs < 3000);
  }
});

class Canvas {
  clientWidth = 400;
  clientHeight = 800;
  listeners = new Map();
  setPointerCapture() {}
  addEventListener(type, listener) { this.listeners.set(type, listener); }
  fire(type, props = {}) { this.listeners.get(type)({ button: 0, pointerId: 1, ...props }); }
}
const xs = Array.from({ length: 25 }, (_, i) => i + 1.52);
function packet(now, extras = {}) {
  return { now, driving: true, car: { vEgo: 80 / 3.6, aEgo: 0 }, carAge: 0,
    model: { frameId: now, position: { x: xs, y: xs.map(x => 0.002 * (x - 1.52) ** 2) } },
    modelAge: 0, navAge: Infinity, manAge: Infinity, ...extras };
}
function run(camera, from, to, extra = {}) {
  for (let now = from; now <= to; now += 100) camera.update(packet(now, extra));
}
test('uses native model axis sign, carState freshness, repeated frame IDs and valid path gaps', () => {
  const camera = new PhoneOrbitCamera(new Canvas());
  run(camera, 0, 5000, { car: { vEgo: 80 / 3.6, aEgo: -2 } });
  near(camera.yaw, 6); near(camera.zoom, 0.3816);
  run(camera, 5100, 10000, { model: packet(5000).model, carAge: 700, car: { vEgo: 80 / 3.6, aEgo: -2 } });
  near(camera.yaw, 0); near(camera.zoom, 0.36);
  run(camera, 10100, 15000, { carAge: 2050 });
  near(camera.pitch, 38); near(camera.zoom, 0.41);
  assert.ok(Number.isNaN(pathCurvature([0, 15, 20], [0, 3, 5])));
});

test('gates current compact guidance, relay classes, distance zero, stale and off-route packets', () => {
  const camera = new PhoneOrbitCamera(new Canvas());
  const nav = { connected: true, navigationStatus: { guidanceActive: true },
    guidanceCurrent: { present: true, turnType: 112, distanceM: 10 } };
  const man = { xTurnInfo: 4, xDistToTurn: 12 };
  run(camera, 0, 5000, { nav, navAge: 0, man, manAge: 0, modelAge: 2000 });
  near(camera.yaw, -22);
  nav.navigationStatus.offRoute = true;
  run(camera, 5100, 10000, { nav, navAge: 0, man, manAge: 0, modelAge: 2000 });
  near(camera.yaw, 0);
  run(camera, 10100, 15000, { man, manAge: 0, modelAge: 2000 });
  near(camera.yaw, 22);
  run(camera, 15100, 20000, { man, manAge: 0, modelAge: 2000, displayManM: 0 });
  near(camera.yaw, 0);
  nav.navigationStatus.offRoute = false;
  run(camera, 20100, 25100, { nav: { ...nav, sessionId: 'a', generation: 5 }, navAge: 0, modelAge: 2000 });
  near(camera.yaw, 0);
  nav.guidanceCurrent = { present: true, mainText: '직진 · 좌회전로', distanceM: 50 };
  run(camera, 25200, 30000, { nav, navAge: 0, modelAge: 2000 });
  near(camera.yaw, 0);
});

test('maps drive pose onto the actual Three.js camera in portrait and landscape', () => {
  const rig = { camX: 0, lookX: 0, centerZ: 2.4 };
  for (const [w, h, fov] of [[412, 915, 85], [915, 412, 50]]) {
    for (const yaw of [-22, 0, 22]) {
      const values = { px: 0, py: 4.2, pz: 15.4, tx: 0, ty: 0, tz: -25, b: 0 };
      applyDriveOrbit(values, { yaw, pitch: 21, zoom: 0.36 }, rig, fov);
      const camera = new PerspectiveCamera(fov, w / h, 0.5, 420);
      camera.position.set(values.px, values.py, values.pz);
      camera.lookAt(values.tx, values.ty, values.tz);
      camera.updateMatrixWorld();
      const ego = new Vector3(0, 0.72, rig.centerZ).project(camera);
      near(ego.x, 0); near((1 - ego.y) / 2, 0.74);
      assert.ok(ego.z > -1 && ego.z < 1);
      const straight = new Vector3(0, 0.72, -35).project(camera);
      if (yaw) assert.equal(Math.sign(straight.x), -Math.sign(yaw));
    }
  }
  const parked = { px: 3, py: 1.55, pz: 2, tx: 0, ty: 0.62, tz: 2.4, b: 1 };
  const copy = { ...parked };
  applyDriveOrbit(copy, { yaw: 22, pitch: 16, zoom: 0.36 }, rig, 50);
  assert.deepEqual(copy, parked);
});

test('holds an active pointer, persists manual views on release only, and restores after returning to manual mode', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const canvas = new Canvas(), saves = [];
  const camera = new PhoneOrbitCamera(canvas, { saveView: view => saves.push(view) });
  run(camera, 0, 5000);
  assert.equal(saves.length, 0);
  now = 5100;
  canvas.fire('pointerdown', { clientX: 80, clientY: 70 });
  canvas.fire('pointermove', { clientX: 120, clientY: 90 });
  canvas.fire('pointerdown', { pointerId: 2, clientX: 180, clientY: 90 });
  canvas.fire('pointermove', { pointerId: 2, clientX: 220, clientY: 90 });
  canvas.fire('pointerup', { pointerId: 2 });
  const manual = pose(camera);
  run(camera, 5200, 20000);
  assert.deepEqual(pose(camera), manual);
  now = 20010;
  canvas.fire('pointerup');
  assert.deepEqual(saves, [manual]);
  run(camera, 20100, 30000);
  assert.deepEqual(pose(camera), manual);
  run(camera, 30100, 40000);
  assert.notDeepEqual(pose(camera), manual);
  camera.update(packet(40100, { automatic: false }));
  assert.deepEqual(pose(camera), manual);
  const reloaded = new PhoneOrbitCamera(new Canvas(), { savedView: saves[0] });
  near(reloaded.yaw, camera.yaw); near(reloaded.pitch, camera.pitch); near(reloaded.zoom, camera.zoom);
  now = 40500;
  camera.update(packet(now, { driving: false }));
  canvas.fire('wheel', { deltaY: 1, preventDefault() { throw Error('parked wheel'); } });
  assert.deepEqual(pose(camera), manual);
});
