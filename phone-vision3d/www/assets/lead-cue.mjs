// Presentation only. Keep a newly selected, closer radar distance readable
// independently of the two fades (body visibility and accent) in the scene.
import { ageAt } from "./frame-pace.mjs";

export class LeadCue {
  reset() {
    this.previous = null;
    this.since = null;
  }

  apply(cars, now) {
    const car = cars.find(c => c.lead === 1);
    if (!car || car.marker || car.rangeOnly || car.handoff || car.observation?.lost ||
        !(car.xf > 0) || !Number.isFinite(now)) {
      this.reset();
      return;
    }
    const prior = this.previous;
    const obs = car.observation;
    const age = ageAt(obs?.last, now);
    const fresh = obs?.radar && !obs.raw && !obs.roadside && age >= 0 && age <= 150;
    if (!prior || now < prior.at || now - prior.at > 160 || !fresh) {
      this.since = null;
    } else if (prior.id !== car.id) {
      this.since = prior.xf - car.xf > 4 ? now : null;
    }
    this.previous = {id:car.id, xf:car.xf, at:now};
    if (this.since == null) return;
    const phase = Math.min(1, (now - this.since) / 210);
    // A single observation cannot carry the old highlight into the new
    // position. Do not interpolate a position between two distinct cars.
    const ease = phase * phase * (3 - 2 * phase);
    car.bodyBlend = Math.min(car.bodyBlend, .12 + .88 * ease);
    car.rangeOpacity = Math.max(.7, car.leadBlend * car.opacity);
    if (phase === 1) this.since = null;
  }
}
