// The car ahead has driven off while the own car still stands. Says only that: the
// comma does not tell whether the way is clear, so it never says to go.

const limits = { standing: .3, reach: 12, waitMs: 3000, gone: 2.5, moving: .8, sureMs: 300, showMs: 6000 };

export class LeadAway {
  constructor() { this.reset(); }

  reset() {
    this.since = this.nearest = this.leaving = this.shownAt = this.seenAt = null;
    this.told = false;
  }

  /**
   * True while the message should be on the screen. `lead` is leadOne of radarState,
   * `age` its age in ms, `ready` means a forward gear and a fresh own speed.
   */
  update({ speed, ready, lead, age }, now) {
    if (!ready || !(Math.abs(speed) < limits.standing)) {
      this.reset();
      return false;
    }
    if (this.shownAt !== null) {
      if (now - this.shownAt < limits.showMs) return true;
      this.shownAt = null;
    }
    const seen = lead?.status && lead.radar === true && age >= 0 && age < 400 && Number.isFinite(lead.dRel);
    if (!seen) {
      // Radars lose a car for single samples, not for longer.
      if (this.seenAt === null || now - this.seenAt > 700) this.since = this.nearest = this.leaving = null;
      return false;
    }
    // Another car in its place, or the radar slipped to the one in front of it.
    const jumped = this.last !== undefined && this.seenAt !== null &&
      Math.abs(lead.dRel - this.last) > 1.5 + (now - this.seenAt) * .012;
    this.seenAt = now;
    this.last = lead.dRel;
    if (jumped) this.since = this.nearest = this.leaving = null;
    const v = Number.isFinite(lead.vLeadK) ? lead.vLeadK : lead.vLead;
    if (Math.abs(v) < limits.standing && lead.dRel < limits.reach) {
      // It stands, so a next departure may be told again.
      if (this.since === null) this.since = now, this.nearest = lead.dRel;
      this.nearest = Math.min(this.nearest, lead.dRel);
      this.leaving = null;
      this.stoodAt = now;
      this.told = false;
      return false;
    }
    if (this.since === null || this.told) return false;
    if (v > limits.moving && lead.dRel - this.nearest > limits.gone) {
      this.leaving ??= now;
      if (now - this.leaving >= limits.sureMs) {
        const waited = this.stoodAt - this.since;
        this.since = this.nearest = this.leaving = null;
        if (waited < limits.waitMs) return false;
        this.told = true;
        this.shownAt = now;
        return true;
      }
    } else this.leaving = null;
    return false;
  }
}

/** Two soft rising notes. The volume is that of the phone's media. */
export class Chime {
  play() {
    try {
      const audio = this.audio ??= new AudioContext();
      if (audio.state === "suspended") void audio.resume();
      [[660, 0], [880, .16]].forEach(([pitch, delay]) => {
        const at = audio.currentTime + .03 + delay, tone = audio.createOscillator(), level = audio.createGain();
        tone.frequency.value = pitch;
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(.22, at + .02);
        level.gain.exponentialRampToValueAtTime(.001, at + .42);
        tone.connect(level).connect(audio.destination);
        tone.start(at);
        tone.stop(at + .45);
      });
      // An open audio channel costs power while nothing sounds.
      clearTimeout(this.rest);
      this.rest = setTimeout(() => void audio.suspend(), 1500);
    } catch {
      // The message on the screen is enough.
    }
  }
}
