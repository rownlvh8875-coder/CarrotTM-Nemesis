import {relocation} from "./live-depth.mjs";
// One steady position for the map. The comma can supply two that disagree by
// metres and degrees; changing between them moves every building at once.
// Latitude and longitude follow the drawn point: tunnels start from them.
const moved = (pose, x, y) => ({ ...pose, x, y, lon: pose.lon + (x - pose.x) / 111320, lat: pose.lat + (y - pose.y) * pose.scale / 111320 });
const forward = (pose, metres) => {
  const units = metres / pose.scale;
  return moved(pose, pose.x + Math.sin(pose.course) * units, pose.y + Math.cos(pose.course) * units);
};
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export const STEADY = { switchAfterMs: 2500, bridgeMs: 1500, parkedHoldMs: 6000, settleS: 1.2, snapM: 30, stopMps: .3 };

export class SteadyPose {
  constructor() { this.reset(); }

  reset() {
    this.pendingJump=null;
    this.shown = null;
    this.wasMoving = false;
    this.source = null;
    this.at = this.freshAt = -Infinity;
    this.otherSince = null;
  }

  // candidates: poses in order of preference, null where a source has none.
  update(candidates, speed, now, yaw=NaN) {
    if (!Number.isFinite(now)) return null;
    const dt = Math.min(.25, Math.max(0, (now - this.at) / 1000));
    // Rendering can pause while the vehicle still travels. A later stop
    // must not pin the last moving position beyond the prediction window.
    if (now < this.at || now - this.at > (this.wasMoving ? STEADY.bridgeMs : 5000)) this.reset();
    this.wasMoving = Number.isFinite(speed) && Math.abs(speed) >= STEADY.stopMps;
    this.at = now;
    const usable = candidates.filter(Boolean);
    const moving = !(Math.abs(speed) < STEADY.stopMps);
    if (!this.shown) {
      if (!usable.length) return null;
      this.source = usable[0].source;
      this.freshAt = now;
      return this.shown = usable[0];
    }
    const own = usable.find(pose => pose.source === this.source);
    if (usable.length) this.freshAt = Math.max(this.freshAt, own || !moving ? now : this.freshAt);

    // Standing still, nothing outside the car moves either.
    if (!moving && !this.pendingJump) {
      if (now - this.freshAt > STEADY.parkedHoldMs) {
        this.reset();
        return null;
      }
      return this.shown;
    }

    // A better or a remaining source has to last before it takes over.
    const best = usable[0], wanted = best && best.source !== this.source ? best : null;
    if (!wanted) this.otherSince = null;
    else this.otherSince ??= now;
    let target = own;
    if (wanted && now - this.otherSince >= (own ? STEADY.switchAfterMs : STEADY.bridgeMs)) {
      this.source = wanted.source;
      this.otherSince = null;
      target = wanted;
    }
    if (target) this.freshAt = now;
    else if (now - this.freshAt > STEADY.bridgeMs) {
      const next = usable[0];
      this.reset();
      this.at = now;
      if (next) this.source = next.source, this.freshAt = now, this.shown = next;
      return this.shown;
    }

    const step = Math.max(0, Number.isFinite(speed) ? speed : 0) * dt;
    // Integrate only as far as the same position source confirms the turn.
    // Use its midpoint for translation, including turns across north.
    const delta = target ? turn(target.course - this.shown.course) : 0;
    const advance = speed >= 2 && dt <= .1 && target?.source === this.shown.source &&
      Math.abs(yaw) <= 1.2 && delta * yaw > 0 && Math.abs(delta) < .6
        ? Math.sign(delta) * Math.min(Math.abs(delta), Math.abs(yaw) * dt) : 0;
    const carried = forward(advance ? { ...this.shown, course:this.shown.course + advance/2 } : this.shown, step);
    carried.course += advance/2;
    if (!target) {
      this.shown=carried;
      return this.pendingJump ? null : carried;
    }
    const off = Math.hypot(target.x - carried.x, target.y - carried.y) * target.scale;
    if (off > STEADY.snapM) {
      this.pendingJump=relocation(this.pendingJump,target,now,Number.isFinite(speed)?Math.max(0,speed):0);
      if(this.pendingJump){this.shown=carried;return null;}
      return this.shown=target;
    }
    this.pendingJump=null;
    // Slide onto the measured position instead of stepping to it.
    const share = 1 - Math.exp(-dt / STEADY.settleS * (1 + Math.min(4, off / 4)));
    return this.shown = { ...moved(target, carried.x + (target.x - carried.x) * share, carried.y + (target.y - carried.y) * share),
      course: carried.course + turn(target.course - carried.course) * (1 - Math.exp(-dt / .45)) };
  }
}
