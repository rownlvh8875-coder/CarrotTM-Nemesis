// Framing and lead readout of the drive screen. Presentation only: distances
// arrive from the tracker and nothing here feeds back into it.
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = t => t * t * (3 - 2 * t);

export const TALL = { from: .8, full: .5, zoom: 1.28, rise: .15 };

// A tall screen used to give its upper half to empty sky. Magnify the drive
// view there and move it up. Wide and square windows keep the earlier framing,
// as do the parked and reverse views (drive = 0).
export function driveFrame(width, height, drive = 1) {
  if (!(width > 0) || !(height > 0)) return { zoom: 1, rise: 0 };
  const tall = smooth(clamp01((TALL.from - width / height) / (TALL.from - TALL.full)));
  const share = tall * clamp01(drive);
  return { zoom: 1 + (TALL.zoom - 1) * share, rise: height * TALL.rise * share };
}

// Whole metres from 10 m on, so the large number does not flicker. A change is
// taken only once the distance has clearly left the number being shown.
export class LeadReadout {
  constructor() { this.shown = null; }

  reset() { this.shown = null; }

  value(metres) {
    if (!Number.isFinite(metres) || metres < 0) { this.reset(); return "–"; }
    const fine = this.shown?.fine ? metres < 10.3 : metres < 9.8;
    const step = fine ? .1 : 1;
    if (!this.shown || this.shown.fine !== fine ||
        Math.abs(metres - this.shown.at) > step * .7) {
      this.shown = { fine, at: Math.round(metres / step) * step };
    }
    return this.shown.at.toFixed(fine ? 1 : 0);
  }
}

// The exact wording, kept for screen readers and tests.
export function leadLabel(metres, rangeOnly, name) {
  const prefix = rangeOnly ? "추정 " : name ? `${name} · ` : "";
  return `${prefix}${metres >= 100 ? metres.toFixed(0) : metres.toFixed(1)} m`;
}
