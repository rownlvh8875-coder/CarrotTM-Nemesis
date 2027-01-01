// How often the picture is drawn. Many phones show 120 pictures a second: drawing them all makes
// the phone hot and looks no smoother than 60 for a road. Where little moves, 30 are enough.
const full = 60, calm = 30;

/**
 * How old data is for a picture. The clock of a picture stands at its start, so data that came in
 * since then would be "from the future": it is new, not invalid.
 */
export const ageAt = (arrived, now) => arrived ? Math.max(0, now - arrived) : Infinity;

export class FramePace {
  constructor() {
    this.gaps = new Float64Array(40);
    this.samples = 0;
    this.period = 1000 / 60;
    this.last = null;
    this.drawn = null;
    this.touched = -Infinity;
  }

  /** A finger on the screen turns the view: never calm then. */
  touch(now) { this.touched = now; }

  // The refresh of the display is its shortest usual gap: a busy moment only makes some longer.
  measure(now) {
    const gap = now - this.last;
    if (this.last === null || gap > 500) {
      this.starting = true;
      this.samples = 0;
      this.last = now;
      return;
    }
    this.last = now;
    if (!(gap > 4 && gap < 60)) return;
    this.gaps[this.samples++] = gap;
    // Settle quickly after start/resume, then use longer windows against jitter.
    if (this.samples === 8 && this.starting) {
      this.period = this.gaps.subarray(0,8).sort()[2];
      this.starting = false;
    }
    if (this.samples < this.gaps.length) return;
    this.period = this.gaps.sort()[10];
    this.samples = 0;
  }

  /** limit: pictures a second the quality allows, 0 for no limit. */
  due(now, { limit = 0, quiet = false, warm = false } = {}) {
    this.measure(now);
    const wanted = quiet && now - this.touched > 1500 ? Math.min(calm, limit || full) : limit || full;
    // Whole steps of the display only, so that every picture stays equally long.
    // A warm 90 Hz phone can present 45 evenly spaced frames; 144 Hz can
    // present 48. Tolerate clock jitter near an integral refresh ratio.
    const ratio = 1000 / this.period / wanted;
    const steps = Math.max(1, warm ? Math.ceil(ratio-.10) : Math.floor(ratio+.15));
    this.relaxed = 1000 / this.period / steps < 50;
    if (this.drawn !== null && now > this.drawn && now - this.drawn < (steps - .35) * this.period) return false;
    this.drawn = now;
    return true;
  }
}
