import * as geometry from './generated/passage.js';
import { passageKinds } from './passage-tags.js';

const kindNames = {4: '터널', 5: '지하차도', 6: '절개지'};

// Distance is integrated from both received carState endpoints, independently of render FPS.
export class PassageMotion {
  constructor() { this.reset(); }
  reset() {
    this.epoch = (this.epoch || 0) + 1;
    this.last = null;
  }
  observe(speed, now) {
    if (!Number.isFinite(speed) || speed < 0 || speed > 50) {
      this.reset();
      return;
    }
    const dt = now - this.last?.at;
    if (!(dt >= 0 && dt < 1000)) this.reset();
    const metres = this.last ? this.last.metres + (this.last.speed + speed) * .0005 * dt : 0;
    this.last = {speed, at: now, epoch: this.epoch, metres};
  }
  at(now) {
    return this.last && now >= this.last.at && now - this.last.at < 1000 ? this.last : null;
  }
}

export function passageYawRate(pose, age) {
  if (!(age >= 0 && age < 250 && pose?.inputsOK && pose.posenetOK && pose.sensorsOK)) return NaN;
  const tilt = pose.orientationNED;
  const gyro = pose.angularVelocityDevice;
  if (!tilt?.valid || !gyro?.valid || !(Math.abs(tilt.x) <= .6 && Math.abs(tilt.y) <= .6)) return NaN;
  if (![tilt.xStd, tilt.yStd, gyro.yStd, gyro.zStd].every(s => s >= 0 && s <= .12 && Number.isFinite(s))) return NaN;
  const yaw = (gyro.y * Math.sin(tilt.x) + gyro.z * Math.cos(tilt.x)) / Math.cos(tilt.y);
  return Math.abs(yaw) <= 1.2 ? yaw : NaN;
}

export class PassageLayer {
  constructor(engine, scene) {
    this.badge = document.getElementById('passageStatus');
    this.material = new engine.BasicMaterial({color: '#758998', transparent: true, side: 2});
    const shape = new engine.Geometry();
    this.positions = new engine.Attribute(new Float32Array(1100 * 3), 3);
    shape.setAttribute('position', this.positions);
    shape.setDrawRange(0, 0);
    this.mesh = new engine.Mesh(shape, this.material);
    this.mesh.name = "mapped-road-passage";
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.reset();
  }

  use(ways) {
    geometry.clearMap();
    for (const way of ways ?? []) {
      geometry.addWay(passageKinds[way.kind], way.name, way.width, way.lanes,
        way.points.map(p => p[1]), way.points.map(p => p[0]));
    }
    geometry.finishMap();
    this.hasWays = Boolean(ways?.length);
    this.reset();
  }

  reset() {
    geometry.resetPassage();
    this.revision = -1;
    this.state = null;
    this.active = false;
    this.independent = false;
    this.mesh.visible = false;
    this.badge.hidden = true;
  }

  update(enabled, pose, motion, yawRate, now, theme) {
    if (!enabled || !this.hasWays) {
      if (this.active) this.reset();
      return null;
    }
    this.active = true;
    // Service 5 can repeat an extrapolated position after an independent provider drops.
    const fixed = !!pose && (!this.independent || pose.source !== 'carrotMan');
    const kind = geometry.updatePassage(fixed, pose?.lat ?? NaN, pose?.lon ?? NaN,
      pose?.heading ?? NaN, motion?.speed ?? NaN, yawRate, now, motion?.epoch ?? 0, motion?.metres ?? NaN);
    if (!kind || !geometry.hasTrack()) {
      if (fixed) this.independent = false;
      this.state = null;
      this.badge.hidden = true;
      this.mesh.visible = false;
      return null;
    }
    const estimated = geometry.passageEstimated();
    const held = geometry.passageHeld();
    const recovering = geometry.passageRecovering();
    const entry = geometry.passageEntry();
    const exit = geometry.passageExit();
    const inside = kind !== passageKinds.cutting && entry < 0 && exit > 0;
    // This flag describes the last confirmed interior and persists across the bounded gap.
    const confirmedInside = fixed && !recovering && !estimated ? inside : !!this.state?.confirmedInside;
    if (fixed && !recovering && !estimated) this.independent = inside && pose.source !== 'carrotMan';
    const lossMs = geometry.passageLossMs();
    const lossStart = !fixed ? now - lossMs : recovering ? this.state?.lossStart ?? null : null;
    const state = {kind, name: geometry.passageName(), entry, exit, estimated, held, recovering,
      confirmedInside, lat: geometry.passageLat(), lon: geometry.passageLon(), heading: geometry.passageHeading(),
      alpha: geometry.passageAlpha(), lossStart};
    this.state = state;
    const revision = geometry.sceneRevision();
    if (revision !== this.revision) {
      this.draw(kind, entry, exit);
      this.revision = revision;
    }
    this.material.color.set(theme === 'light' ? '#7f888b' : '#577081');
    this.material.opacity = state.alpha;
    this.mesh.visible = state.alpha > 0;
    const label = state.name || kindNames[kind];
    const distance = entry > 0 ? '입구 ' + Math.round(entry) + ' m' : '출구까지 ' + Math.max(0, Math.round(exit)) + ' m';
    const tracking = recovering ? ' · 위치 복귀 중' : held ? ' · 위치 고정' : estimated ? ' · 위치 추정' : '';
    const text = label + ' · ' + distance + tracking + (lossMs > 0 ? ' · 신호 끊김 ' + Math.floor(lossMs / 1000) + '초' : '');
    if (this.badge.textContent !== text) this.badge.textContent = text;
    // A cutting is only drawn. A tunnel is named once it is near enough to matter.
    this.badge.hidden = kind === passageKinds.cutting || entry > 600;
    return state;
  }

  // An open cross-section keeps the car, path and detected vehicles in view.
  // The cap and walls share the projected centreline and measured OSM width.
  draw(kind, entry, exit) {
    const start = Math.max(-24, entry);
    const end = Math.min(126, exit);
    const width = geometry.widthMetres() / 2;
    const covered = kind !== passageKinds.cutting;
    const height = covered ? 4.7 : 2.4;
    let i = 0;
    const writeQuad = (a, b, c, d) => {
      for (const v of [a, b, c, a, c, d]) this.positions.setXYZ(i++, ...v);
    };
    const cross = x => {
      const center = -geometry.centerLeft(x);
      const floor = geometry.floorHeight(x);
      const lip = covered ? 0 : 1.4;
      return [[center-width, floor, -x], [center-width-lip, floor+height, -x],
        [center+width+lip, floor+height, -x], [center+width, floor, -x]];
    };
    if (start < end) {
      let a = cross(start);
      for (let x = start; x < end; x += 5) {
        const b = cross(Math.min(end, x + 5));
        writeQuad(a[0], a[1], b[1], b[0]);
        writeQuad(a[2], a[3], b[3], b[2]);
        a = b;
      }
      if (covered) for (const x of [entry, exit]) {
        if (x < -24 || x > 126) continue;
        const a = cross(x);
        const b = cross(x + (x === entry ? .8 : -.8));
        writeQuad(a[1], a[2], b[2], b[1]);
        const lip = p => [p[0], p[1]+.42, p[2]];
        writeQuad(a[1], lip(a[1]), lip(a[2]), a[2]);
      }
    }
    this.positions.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, i);
  }
}
