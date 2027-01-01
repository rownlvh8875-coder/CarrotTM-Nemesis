// A car beside that is measurably moving into the own lane, and the way it is heading.
import { Vo as Basic, $o as Mesh, co as Geometry, qa as Attribute, J as Color, W as Vector } from "./three-runtime.js";

const rules = { near: 1, far: 60, lane: 1.4, from: 1.6, out: 4.6, rate: .4, sureMs: 350, within: 2.4, moved: .3, calmMs: 500, longest: 6000 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class CutIn {
  constructor() { this.seen = new Map(); this.here = new Set(); this.reset(); }

  reset() {
    this.seen.clear();
    this.here.clear();
    this.shown = null;
  }

  /**
   * `cars` come from the traffic tracker, `centre` gives the middle of the own way at a
   * distance. While the own car changes lanes itself nothing can be told: `steady` is false.
   * Returns { id, side, time } or null. side: 1 comes from the left, -1 from the right.
   */
  update(cars, centre, { speed, steady }, now) {
    if (!centre || !steady || !(speed > 3)) {
      this.reset();
      return null;
    }
    let first = null;
    const here = this.here;
    here.clear();
    for (const car of cars) {
      const seen = car.observation;
      if (!seen?.radar || seen.lost || seen.roadside || car.oncoming || car.rangeOnly || car.marker ||
          !(car.xf > rules.near && car.xf < rules.far) || !(car.vAbs > 3)) continue;
      const middle = centre(car.xf);
      if (!Number.isFinite(middle)) continue;
      // Beside the own way, not across the road: a bend moves neither.
      const off = car.yl - middle, away = Math.abs(off);
      here.add(car.id);
      let t = this.seen.get(car.id);
      const dt = t ? (now - t.now) / 1000 : 0;
      if (!t || dt < 0 || dt > .5 || Math.abs(off - t.off) > .8) {
        this.seen.set(car.id, { now, off, rate: 0, widest: away, since: null, calm: null });
        if (this.shown?.id === car.id) this.shown = null;
        continue;
      }
      if (dt > 0) t.rate += ((off - t.off) / dt - t.rate) * (1 - Math.exp(-dt / .3));
      t.now = now;
      t.off = off;
      const inward = -Math.sign(off) * t.rate, time = (away - rules.lane) / inward;
      if (inward < .1) t.widest = away;
      t.widest = Math.max(t.widest, away);
      if (this.shown?.id === car.id) {
        t.calm = inward < .15 ? t.calm ?? now : null;
        // It has arrived, stays where it is after all, or has been told long enough.
        if (away < .7 || t.calm !== null && now - t.calm > rules.calmMs || now - this.shown.from > rules.longest) {
          this.shown = null;
          t.since = null;
          t.done = now;
        }
        continue;
      }
      const comes = car.lead !== 1 && away > rules.from && away < rules.out && inward > rules.rate &&
        time < rules.within && t.widest - away > rules.moved && !(t.done && now - t.done < 3000);
      t.since = comes ? t.since ?? now : null;
      if (t.since !== null && now - t.since >= rules.sureMs && (!first || car.xf < first.xf))
        first = { id: car.id, side: Math.sign(off), xf: car.xf, from: now };
    }
    for (const id of this.seen.keys()) if (!here.has(id)) this.seen.delete(id);
    if (this.shown && !here.has(this.shown.id)) this.shown = null;
    if (!this.shown && first) this.shown = first;
    return this.shown;
  }
}

/** The way from beside into the own lane: 0 at the car, 1 where it will have arrived. */
export function mergeLine(car, middle, part, length, offset = car.yl - middle(car.xf)) {
  const x = car.xf + part * length, s = part * part * (3 - 2 * part);
  return [x, part === 0 ? car.yl : middle(x) + offset * (1 - s)];
}

const steps = 18;

export class CutInWay {
  constructor(scene, colour) {
    this.pos = new Float32Array((steps + 1) * 6);
    const col = new Float32Array((steps + 1) * 8), index = [];
    this.fade = new Attribute(col, 4);
    this.geometry = new Geometry();
    this.geometry.setAttribute("position", new Attribute(this.pos, 3));
    this.geometry.setAttribute("color", this.fade);
    for (let i = 0; i < steps; i++) index.push(2*i, 2*i+1, 2*i+2, 2*i+1, 2*i+3, 2*i+2);
    this.geometry.setIndex(index);
    this.material = new Basic({ vertexColors: true, transparent: true, depthWrite: false, side: 2, forceSinglePass: true, opacity: 0 });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    this.at = new Vector();
    scene.add(this.mesh);
    this.setColour(colour);
  }

  setColour(colour) {
    const c = new Color(colour);
    for (let i = 0; i <= steps; i++) for (let k = 0; k < 2; k++) {
      const part = i / steps;
      this.fade.setXYZW(2*i+k, c.r, c.g, c.b, .8 * Math.min(1, part * 8) * (1 - part) ** .7);
    }
    this.fade.needsUpdate = true;
  }

  /** `place(forward, left, target)` puts a point of the road into the scene. */
  update(car, middle, speed, dt, place) {
    // Never leave a frozen path behind a lost track or transfer its opacity to a new one.
    if (!car || !middle || this.lastId !== car.id) this.material.opacity = 0;
    this.lastId = car?.id;
    const goal = car && middle ? car.opacity : 0;
    this.material.opacity += clamp(goal - this.material.opacity, -dt * 3.5, dt * 5);
    this.mesh.visible = this.material.opacity > .01;
    if (!car || !this.mesh.visible || !middle) return;
    const length = clamp(speed * 1.6, 14, 34);
    const offset = car.yl - middle(car.xf);
    const nose = { xf: car.xf + 4.2, yl: middle(car.xf + 4.2) + offset };
    for (let i = 0; i <= steps; i++) {
      const [x, y] = mergeLine(nose, middle, i / steps, length, offset);
      if (!Number.isFinite(y)) { this.mesh.visible = false; return; }
      for (let k = 0; k < 2; k++) {
        const p = place(x, y + (k ? -.85 : .85), this.at);
        const offset=(2*i+k)*3;
        this.pos[offset]=p.x;
        this.pos[offset+1]=p.y;
        this.pos[offset+2]=p.z;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
  }
}
