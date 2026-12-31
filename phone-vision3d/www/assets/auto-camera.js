import { readManeuver } from './route-guidance.js';
// Nemesis AutoCamera / EgoBodyMotion. All angles are degrees and times are monotonic ms.
const neutral = { yaw: 0, pitch: 38, zoom: 0.41 };
const radians = Math.PI / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smoothstep = t => t * t * (3 - 2 * t);
const fresh = (age, limit) => Number.isFinite(age) && age >= 0 && age < limit;
const validSpeed = speed => Number.isFinite(speed) && speed >= 0 && speed < 100;
const wrap = angle => ((angle % 360) + 360) % 360;

function approach(from, to, maxStep, blend, epsilon) {
  const gap = to - from;
  if (Math.abs(gap) <= Math.min(epsilon, maxStep)) return to;
  return from + clamp(gap * blend, -maxStep, maxStep);
}

function quantize(value, deadband, step, cap) {
  if (!Number.isFinite(value) || Math.abs(value) < deadband) return 0;
  return clamp(Math.round(value / step) * step, -cap, cap);
}

function leftAt(xs, ys, x) {
  if (!xs || !ys || xs.length < 2 || xs.length !== ys.length || !(xs[0] <= x)) return NaN;
  for (let i = 1; i < xs.length; i++) {
    const step = xs[i] - xs[i - 1];
    if (!(step > 0) || !Number.isFinite(step)) return NaN;
    if (xs[i] >= x) {
      if (step > 10) return NaN;
      return ys[i - 1] + (ys[i] - ys[i - 1]) * ((x - xs[i - 1]) / step);
    }
  }
  return NaN;
}

export function pathCurvature(xs, ys, forwardOffset = 0, leftSign = 1) {
  const a = leftAt(xs, ys, 3 + forwardOffset) * leftSign;
  const b = leftAt(xs, ys, 9 + forwardOffset) * leftSign;
  const c = leftAt(xs, ys, 15 + forwardOffset) * leftSign;
  const u = b - a, v = c - b, chord = c - a;
  return 12 * (v - u) / Math.sqrt((36 + u * u) * (36 + v * v) * (144 + chord * chord));
}

export class AutoCamera {
  constructor() {
    Object.assign(this, neutral);
    this.manualUntil = 0;
    this.touching = false;
    this.lastStep = -1;
    this.speedBand = -1;
    this.calmKph = -1;
  }

  manualInput(now, gesture) {
    if (gesture) this.touching = true;
    this.manualUntil = now + 10000;
  }

  endGesture(now) {
    if (this.touching) this.manualUntil = now + 10000;
    this.touching = false;
  }

  pause(now) {
    this.endGesture(now);
    this.lastStep = -1;
    this.speedBand = -1;
  }

  sample(active, frame, fallbackKph, now) {
    if (!active || this.touching || now < this.manualUntil || this.lastStep < 0 || now < this.lastStep) {
      this.lastStep = now;
      return false;
    }
    const elapsed = now - this.lastStep;
    if (elapsed < 80) return false;
    this.lastStep = now;
    const measured = frame?.speedKph >= 0 ? frame.speedKph : fallbackKph;
    if (!Number.isFinite(measured) || measured < 0) {
      this.speedBand = -1;
    } else {
      const speed = clamp(Math.round(measured), 30, 80);
      if (this.speedBand < 0 || Math.abs(speed - this.speedBand) >= 5) {
        this.speedBand = Math.floor((speed + 2) / 5) * 5;
      }
    }

    if (this.street) return this.steady(measured, now, elapsed);

    let pitch = neutral.pitch, zoom = neutral.zoom;
    const distance = frame?.displayTurnM >= 0 ? frame.displayTurnM : frame?.turnM;
    let turn = 0;
    if (frame?.turnM > 0 && distance > 0 && distance <= 300) {
      const side = frame.turnSide === -1 || frame.turnSide === 1 ? frame.turnSide : 0;
      turn = side * (0.08 + 0.92 * smoothstep(Math.min(1, (300 - distance) / 280)));
    }
    let yaw = 22 * turn;
    if (this.speedBand >= 0) {
      const t = smoothstep((this.speedBand - 30) / 50);
      pitch = 30 - 9 * t;
      zoom = 0.51 - 0.15 * t;
      if (frame?.freshVision && frame.motionSpeedMps > 3) {
        const lateral = frame.curvature * frame.motionSpeedMps ** 2;
        yaw = clamp(yaw + quantize(-3 * lateral, 1.8, 1.5, 9), -22, 22);
      }
      const accel = frame?.motionAccelMps2;
      if (accel >= -15 && accel <= 15) zoom *= 1 - 0.03 * quantize(accel, 0.5, 0.5, 0.07 / 0.03);
    }
    pitch -= 5 * Math.abs(turn);
    if (this.speedBand >= 0) pitch = Math.max(16, pitch);
    if (this.yaw === yaw && this.pitch === pitch && this.zoom === zoom) return false;
    const seconds = Math.min(elapsed, 300) / 1000;
    const blend = 1 - Math.exp(-seconds / 0.38);
    const fromYaw = yaw + wrap(this.yaw - yaw + 180) - 180;
    this.yaw = approach(fromYaw, yaw, 16 * seconds, blend, 0.08);
    this.pitch = approach(this.pitch, pitch, 12 * seconds, blend, 0.04);
    this.zoom = approach(this.zoom, zoom, 0.13 * seconds, blend, 0.0004);
    return true;
  }

  // The drive screen: still for as long as the speed stays in one range. Bends,
  // braking and small speed changes do not move the picture. Only a lasting
  // change of speed makes it glide, once and slowly, to the matching view.
  steady(measured, now, elapsed) {
    const known = Number.isFinite(measured) && measured >= 0;
    const speed = known ? clamp(measured, 30, 80) : -1;
    if (!known) this.leftAt = null;
    else if (this.calmKph < 0) this.calmKph = speed;
    else if (Math.abs(speed - this.calmKph) < 12) this.leftAt = null;
    else {
      this.leftAt ??= now;
      if (now - this.leftAt >= 1500) {
        this.calmKph = Math.round(speed / 10) * 10;
        this.leftAt = null;
      }
    }
    if (this.calmKph < 0) return false;
    // Keep the road horizon visible at a standstill and preserve the
    // steeper, wider portrait view. Gestures still operate on the real pose.
    const t = smoothstep((this.calmKph - 30) / 50);
    const pitch = 21.6 - 2.55*t + this.portrait*(7.9 - 5.95*t);
    const zoom = .556 - .137*t - this.portrait*(.06 - .01*t);
    const yaw = wrap(this.yaw + 180) - 180;
    if (yaw === 0 && this.pitch === pitch && this.zoom === zoom) return false;
    const seconds = Math.min(elapsed, 300) / 1000;
    const blend = 1 - Math.exp(-seconds / 1.1);
    this.yaw = approach(yaw, 0, 40 * seconds, 1 - Math.exp(-seconds / .38), .08);
    this.pitch = approach(this.pitch, pitch, 5 * seconds, blend, .02);
    this.zoom = approach(this.zoom, zoom, .05 * seconds, blend, .0004);
    return true;
  }
}

function phoneTurn(nav, navAge, man, manAge, speed, displayManM) {
  const turn = readManeuver(nav, navAge, man, manAge);
  if (!turn || ![1, 2, 3, 4].includes(turn.code)) return null;
  const side = [1, 3].includes(turn.code) ? -1 : 1;
  const adjusted = turn.source === 'relay' && Number.isFinite(displayManM)
    ? displayManM : turn.distM - (Number.isFinite(speed) ? speed * turn.age / 1000 : 0);
  return { turnSide: side, turnM: turn.distM, displayTurnM: Math.max(0, Math.round(adjusted)) };
}

function validView(view) {
  return view && Number.isFinite(view.yaw) && view.pitch >= 10 && view.pitch <= 82 &&
    Number.isFinite(view.pitch) && view.zoom >= 0.28 && view.zoom <= 2.2 && Number.isFinite(view.zoom);
}

// World -Z is forward and +X is right. Keep the ego pivot in the lower part of the
// viewport, as in OrbitRenderer, before the stock HUD/keyboard view offset is applied.
export function applyDriveOrbit(pose, camera, rig, fov) {
  const drive = 1 - pose.b;
  if (drive <= 0) return;
  const yaw = camera.yaw * radians, pitch = camera.pitch * radians;
  const distance = 8.4 / camera.zoom;
  const horizontal = distance * Math.cos(pitch);
  const eyeX = rig.camX - horizontal * Math.sin(yaw);
  const eyeY = 0.72 + distance * Math.sin(pitch);
  const eyeZ = rig.centerZ + horizontal * Math.cos(yaw);
  const start = camera.street ? .57 - .16*camera.portrait : .41;
  const centered = Math.max(clamp((camera.zoom - start) / 0.30, 0, 1),
    clamp((camera.pitch - 38) / 34, 0, 1));
  const offset = 0.48 - 0.26 * centered;
  const tilt = pitch - Math.atan(offset * Math.tan(fov * radians / 2));
  const ahead = distance * Math.cos(tilt);
  pose.px += drive * (eyeX - pose.px);
  pose.py += drive * (eyeY - pose.py);
  pose.pz += drive * (eyeZ - pose.pz);
  pose.tx += drive * (eyeX + ahead * Math.sin(yaw) + rig.lookX - rig.camX - pose.tx);
  pose.ty += drive * (eyeY - distance * Math.sin(tilt) - pose.ty);
  pose.tz += drive * (eyeZ - ahead * Math.cos(yaw) - pose.tz);
}

export class PhoneOrbitCamera extends AutoCamera {
  constructor(canvas, { savedView, saveView = () => {}, street=false } = {}) {
    super();
    this.canvas = canvas;
    this.street=street;
    this.portrait=0;
    this.saveView = saveView;
    this.pointers = new Map();
    this.driving = false;
    this.hasView = false;
    this.savedView = null;
    this.reset(0);
    if (validView(savedView)) {
      this.yaw = wrap(savedView.yaw);
      this.pitch = savedView.pitch;
      this.zoom = savedView.zoom;
      this.hasView = true;
      this.savedView = { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom };
      this.manualInput(performance.now(), false);
    }
    this.bindGestures();
  }

  update({ driving, automatic = true, car, carAge, model, modelAge, nav, navAge,
    man, manAge, displayManM, now }) {
    if (this.driving && !driving) this.pause(now);
    this.driving = driving;
    if (this.automatic && !automatic && this.savedView) Object.assign(this, this.savedView);
    this.automatic = automatic;
    const observedId = model?.frameId ?? model;
    if (observedId != null && observedId !== this.modelId && Number.isFinite(modelAge)) {
      this.modelId = observedId;
      this.modelAt = now - modelAge;
      this.modelPath = model.position;
      this.curvature = undefined;
    }
    if (!driving || !automatic || this.touching || now < this.manualUntil ||
        this.lastStep < 0 || now < this.lastStep) return this.sample(false, null, -1, now);
    if (now - this.lastStep < 80) return false;
    const motionSpeed = fresh(carAge, 1000) && validSpeed(car?.vEgo) ? car.vEgo : NaN;
    const cluster = validSpeed(car?.vEgoCluster) && car.vEgoCluster > 0.05 ? car.vEgoCluster : car?.vEgo;
    const speedKph = fresh(carAge, 2000) && validSpeed(cluster) ? Math.round(cluster * 3.6) : -1;
    const freshVision = fresh(modelAge, 1250) && fresh(now - this.modelAt, 1250);
    if (freshVision && this.curvature === undefined) {
      // Compact model X is camera-relative and model Y points right.
      this.curvature = pathCurvature(this.modelPath?.x, this.modelPath?.y, 1.52, -1);
    }
    // Duplicate generation heartbeats cannot keep a maneuver alive indefinitely.
    // A fresh explicit cancellation still suppresses the secondary service.
    if (fresh(navAge, 1500) && nav?.connected && nav.generation > 0) {
      if (nav.sessionId !== this.navSession || nav.generation !== this.navGeneration) {
        this.navSession = nav.sessionId;
        this.navGeneration = nav.generation;
        this.navAt = now - navAge;
      }
      if (nav.navigationStatus?.guidanceActive && !nav.navigationStatus?.offRoute) {
        navAge = Math.max(navAge, now - this.navAt);
      }
    }
    const fallback = fresh(navAge, 1500) && nav?.connected && nav.vehicle?.present &&
      Number.isFinite(nav.vehicle.speedKph) ? nav.vehicle.speedKph : -1;
    const turn = phoneTurn(nav, navAge, man, manAge, motionSpeed, displayManM);
    return this.sample(true, { speedKph, motionSpeedMps: motionSpeed,
      motionAccelMps2: fresh(carAge, 600) ? car?.aEgo : NaN,
      freshVision, curvature: this.curvature, ...turn }, fallback, now);
  }

  apply(pose, rig, fov) {
    this.portrait = smoothstep(clamp((fov-45)/34,0,1));
    if (this.automatic || this.hasView) {
      applyDriveOrbit(pose, this, rig, fov);
    } else if (this.driving && pose.b === 0) {
      // Start the first manual gesture at the stock chase camera's actual eye position.
      const height = pose.py - 0.72, back = pose.pz - rig.centerZ;
      this.yaw = 0;
      this.pitch = clamp(Math.atan2(height, back) / radians, 10, 82);
      this.zoom = clamp(8.4 / Math.hypot(height, back), 0.28, 2.2);
    }
  }

  save() {
    this.hasView = true;
    this.savedView = { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom };
    this.saveView(this.savedView);
  }

  pause(now) {
    if (this.touching) this.save();
    super.pause(now);
    this.pointers.clear();
    this.driving = false;
  }

  reset(now) {
    this.pause(now);
    this.navSession = null;
    this.navGeneration = -1;
    this.navAt = -Infinity;
    this.modelId = null;
    this.modelAt = -Infinity;
    this.modelPath = null;
    this.curvature = undefined;
  }

  bindGestures() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', event => {
      if (!this.driving || event.button !== 0 || this.pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    canvas.addEventListener('pointermove', event => {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      const x = event.clientX, y = event.clientY;
      const dx = x - previous.x, dy = y - previous.y;
      if (!this.touching && Math.hypot(dx, dy) < 3) return;
      if (this.pointers.size === 2) {
        const other = [...this.pointers.values()].find(point => point !== previous);
        const before = Math.hypot(previous.x - other.x, previous.y - other.y);
        if (before > 1) this.zoom = clamp(this.zoom * Math.hypot(x - other.x, y - other.y) / before, 0.28, 2.2);
      } else {
        this.yaw = wrap(this.yaw - dx * 300 / Math.max(1, canvas.clientWidth));
        this.pitch = clamp(this.pitch + dy * 100 / Math.max(1, canvas.clientHeight), 10, 82);
      }
      previous.x = x;
      previous.y = y;
      this.hasView = true;
      this.manualInput(performance.now(), true);
    });
    const release = event => {
      if (!this.pointers.delete(event.pointerId) || this.pointers.size || !this.touching) return;
      this.endGesture(performance.now());
      this.save();
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('wheel', event => {
      if (!this.driving || !event.deltaY) return;
      event.preventDefault();
      this.zoom = clamp(this.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08), 0.28, 2.2);
      this.manualInput(performance.now(), false);
      this.save();
    }, { passive: false });
  }
}
