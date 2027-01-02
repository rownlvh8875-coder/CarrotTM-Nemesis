// The brake light of the car ahead. The comma does not see the lamp itself, it measures
// how the car slows down: only a clear, lasting, measured deceleration lights it.
import { bo as SpriteMaterial, Po as Sprite, Vo as Basic, $o as Mesh, bl as Plane, aa as Group } from "./three-runtime.js";

const on = { below: -1.2, ms: 250 }, off = { above: -.5, ms: 250 };

export class LeadBrake {
  constructor() { this.reset(); }

  reset() {
    this.last = null;
    this.lit = false;
    this.since = null;
    this.level = 0;
  }

  /** Distance of the car the level belongs to, or null. */
  get distance() { return this.last?.dRel ?? null; }

  // Radars lose a car for single samples. What was known stays for a moment, never longer.
  gap(now) {
    if (!this.last || now < this.last.now || now - this.last.now > 300) this.reset();
    return this.level;
  }

  /** How strongly the lamp glows, 0 to 1. `lead` is leadOne of radarState, `age` its age in ms. */
  update(lead, age, now) {
    const a = lead?.aLeadK;
    if (!lead?.status || lead.radar !== true || !(age >= 0 && age < 400) || !Number.isFinite(lead.dRel) ||
        !Number.isFinite(a) || Math.abs(a) > 12 || !(lead.vLeadK > 0 || lead.vLead > 0)) {
      return this.gap(now);
    }
    // Another car, or a slip to the next one for a moment.
    const last = this.last, dt = last ? now - last.now : 0;
    if (last && (dt < 0 || Math.abs(lead.dRel - last.dRel) > 3 + dt * .04)) {
      const level = this.gap(now);
      if (this.last) return level;
    }
    const received = now - age;
    if (!last || received-last.received>180 || received<last.received) this.since=null;
    this.last = { now, received, dRel: lead.dRel };
    const changes = this.lit ? a > off.above : a < on.below;
    if (!changes) this.since = null;
    else {
      this.since ??= received;
      if (received - this.since >= (this.lit ? off.ms : on.ms)) this.lit = !this.lit, this.since = null;
    }
    const step = Math.max(0, Math.min(100, dt)) / (this.lit ? 110 : 190);
    this.level = this.lit ? Math.min(1, this.level + step) : Math.max(0, this.level - step);
    return this.level;
  }
}

/** Middle of the lamp on each side, from the shape of the tail lights. */
export function lampSpots(position) {
  if (!position?.count) return null;
  let wide = 0, back = -Infinity, y = 0;
  for (let i = 0; i < position.count; i++) {
    wide = Math.max(wide, Math.abs(position.getX(i)));
    back = Math.max(back, position.getZ(i));
    y += position.getY(i) / position.count;
  }
  return { x: wide * .8, y, z: back };
}

/** Lit lamps, a soft halo and their red shine on the road, for one car. */
export class LeadBrakeGlow {
  constructor(scene, map) {
    const light = { map, color: 0xff1c12, blending: 2, transparent: true, opacity: 0, depthWrite: false };
    this.group = new Group();
    this.group.visible = false;
    this.lampMat = new Basic({ color: 0xff3b2e, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // Added light vanishes on a white body, so the halo covers it instead.
    this.haloMat = new SpriteMaterial({ ...light, blending: 1 });
    this.roadMat = new Basic(light);
    this.halos = [-1, 1].map(() => new Sprite(this.haloMat));
    const plane = new Plane(3.8, 6.4, 1, 5);
    plane.rotateX(-Math.PI / 2);
    this.road = new Mesh(plane, this.roadMat);
    this.road.position.set(0, .035, 1.5);
    this.road.renderOrder = 3;
    for (const halo of this.halos) halo.renderOrder = 7;
    this.group.add(this.road, ...this.halos);
    scene.add(this.group);
    this.spots = new WeakMap();
  }

  /** `place` puts the group at the rear bumper, `shape` is the tail light of that very car. */
  update(level, car, shape, night, place, wet=0) {
    const strength = car && !car.rangeOnly && !car.handoff && !car.oncoming && !car.observation?.lost ? level * car.opacity : 0;
    if (this.group.visible !== strength > .01) this.group.visible = strength > .01;
    if (!this.group.visible) return;
    place(this.group.position);
    this.group.rotation.y = car.yaw;
    if (shape && this.shape !== shape) {
      this.shape = shape;
      if (this.lamp) this.group.remove(this.lamp);
      this.lamp = new Mesh(shape, this.lampMat);
      this.lamp.renderOrder = 6;
      this.group.add(this.lamp);
    }
    if (this.lamp) this.lamp.visible=!!shape;
    if (shape && !this.spots.has(shape)) this.spots.set(shape, lampSpots(shape.attributes.position));
    const spot = this.spots.get(shape) ?? { x: .7, y: .8, z: 0 };
    // A lamp far ahead still catches the eye: its halo shrinks less than the car.
    const size = Math.max(1, Math.min(2.4, car.xf / 16));
    this.halos.forEach((halo, i) => {
      halo.position.set((i ? 1 : -1) * spot.x, spot.y, spot.z + .06);
      halo.scale.set(.95 * size, .7 * size, 1);
    });
    this.lampMat.opacity = strength;
    this.haloMat.opacity = brakeBloom(strength,night);
    const streak=reflectionLength(wet);
    this.road.scale.x=reflectionWidth(spot.x,wet);
    this.road.scale.z=streak;
    this.road.position.z=1.5*streak;
    this.roadMat.opacity = (night ? .74 : .52) * strength / Math.sqrt(streak*this.road.scale.x);
  }
}

// Preserve the red core. Bleed only around the brighter part of a pulse.
export const brakeBloom=(strength,night)=>strength*(.42+strength*(night ? .46 : .25));

export function reflectionWidth(half,wet){
  const amount=Number.isFinite(wet)?Math.min(1,Math.max(0,wet)):0;
  const spread=Number.isFinite(half)?Math.max(.68,Math.min(1,.46+.42*half)):.8;
  return 1-amount*(1-spread);
}

export function reflectionLength(wet){
  return 1+.42*Math.min(1,Math.max(0,Number.isFinite(wet)?wet:0));
}
