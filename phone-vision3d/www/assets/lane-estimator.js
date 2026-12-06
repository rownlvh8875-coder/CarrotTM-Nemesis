// Adapted from KINGBEAKSUU/openpilot, noa f8a4395, gv80_noa/lane_estimator.py.
// Copyright (c) 2018, Comma.ai, Inc. MIT, see licenses/openpilot-gv80-noa-MIT.txt.
const stations = [6, 12, 20, 28];
const defaultWidth = 3.2;
const maxLanes = 6;
const retainFrames = 15;
const maxGapMs = 275;
const maxAgeMs = 250;
export const laneMatchConfidence = 0.8;
const unknown = Object.freeze({ total_lanes: null, current_lane: null, confidence: 0 });

function at(line, distance) {
  const { xf, yl } = line ?? {};
  if (!xf || xf.length < 2 || yl?.length !== xf.length || distance < xf[0] || distance > xf.at(-1)) return null;
  for (let i = 1; i < xf.length; i++) {
    if (distance > xf[i]) continue;
    const step = xf[i] - xf[i - 1];
    if (!(step > 0 && step <= 15) || !Number.isFinite(yl[i - 1]) || !Number.isFinite(yl[i])) return null;
    return yl[i - 1] + (yl[i] - yl[i - 1]) * (distance - xf[i - 1]) / step;
  }
  return null;
}

const lane = value => value?.prob >= 0.63 && value.prob <= 1 ? value : null;
const edge = value => value?.std >= 0 && value.std <= 0.85 ? value : null;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function measure(geometry) {
  const left = lane(geometry?.lanes?.[1]), right = lane(geometry?.lanes?.[2]);
  if (!left || !right) return null;
  const outerLeft = lane(geometry.lanes[0]), outerRight = lane(geometry.lanes[3]);
  const leftEdge = edge(geometry.edges?.[0]), rightEdge = edge(geometry.edges?.[1]);
  const widths = [], leftDistances = [], rightDistances = [];
  let neighborLeft = true, neighborRight = true;
  for (const x of stations) {
    const l = at(left, x), r = at(right, x);
    const l0 = at(left, x - 2), r0 = at(right, x - 2);
    const l1 = at(left, x + 2), r1 = at(right, x + 2);
    if ([l, r, l0, r0, l1, r1].includes(null)) return null;
    const slope = (l1 + r1 - l0 - r0) / 8;
    if (Math.abs(slope) > 0.65) return null;
    const scale = 1 / Math.hypot(1, slope);
    const width = (l - r) * scale;
    if (width < 2.6 || width > 4.35) return null;
    widths.push(width);
    const lEdge = at(leftEdge, x), rEdge = at(rightEdge, x);
    if (lEdge !== null) leftDistances.push((lEdge - l) * scale + width / 2);
    if (rEdge !== null) rightDistances.push((r - rEdge) * scale + width / 2);
    const lNext = at(outerLeft, x), rNext = at(outerRight, x);
    neighborLeft &&= lNext !== null && (lNext - l) * scale / width >= 0.76 && (lNext - l) * scale / width <= 1.27;
    neighborRight &&= rNext !== null && (r - rNext) * scale / width >= 0.76 && (r - rNext) * scale / width <= 1.27;
  }
  if (Math.max(...widths) - Math.min(...widths) > 0.45) return null;
  const distance = values => values.length === stations.length && Math.max(...values) - Math.min(...values) <= 1.1
    && values.every(value => value >= 1 && value <= 22) ? mean(values) : null;
  return { width: mean(widths), left: distance(leftDistances), right: distance(rightDistances),
    neighborLeft, neighborRight, leftLine: left, rightLine: right, leftEdge, rightEdge,
    centered: at(left, 0.5) > 0.42 && at(right, 0.5) < -0.42 };
}

// Radar can support a lower bound. Passing objects, parked returns and
// extrapolations outside the camera's longitudinal range do not add lanes.
function radarMinimum(tracks, speed, vision) {
  const result = { left: 0, right: 0, nearLeft: false, nearRight: false, oncoming: false };
  if (!Number.isFinite(speed) || speed < 0 || speed >= 100) return result;
  for (const track of tracks ?? []) {
    const { xf, yl, vRel, radar, onPath } = track;
    if (radar !== true || onPath || !(xf >= 4 && xf <= 50) || !Number.isFinite(yl) || !Number.isFinite(vRel)) continue;
    const left = at(vision.leftLine, xf), right = at(vision.rightLine, xf);
    if (left === null || right === null) continue;
    const absoluteSpeed = speed + vRel;
    if (absoluteSpeed < -3) {
      const l = at(vision.leftEdge, xf), r = at(vision.rightEdge, xf);
      if (l !== null && r !== null && yl > r + 0.35 && yl < l - 0.35) result.oncoming = true;
      continue;
    }
    if (absoluteSpeed < Math.max(3, 0.35 * speed)) continue;
    const relative = yl - (left + right) / 2;
    const gap = Math.abs(relative), w = vision.width;
    if (gap < w * 0.65 || gap > 8.5) continue;
    const side = relative > 0 ? 'left' : 'right';
    result[side] = Math.max(result[side], gap >= 1.75 * w ? 2 : 1);
    if (xf <= 25 && gap <= w * 1.3) result[side === 'left' ? 'nearLeft' : 'nearRight'] = true;
  }
  return result;
}

function sideCount(distance, width, hasDivider, radar) {
  if (distance === null) return null;
  const gap = distance - width / 2;
  const base = Math.max(0, Math.round((gap - 0.25) / width));
  const margin = gap - base * width;
  if (margin < -0.35 || margin > 1.25) return null;
  if (hasDivider && radar > base) return { value: radar, approximate: true };
  if (hasDivider && base === 0) return null;
  if (base > 0 && !hasDivider && !radar) return null;
  return { value: base, approximate: base > 0 && !hasDivider };
}

export function navigationLaneCount(nav, age, relay, relayAge) {
  const nearby = sample => sample?.present && sample.visible && sample.distanceM > 0 && sample.distanceM <= 40
    && Number.isInteger(sample.count) && sample.count >= 1 && sample.count <= maxLanes ? sample.count : null;
  const status = nav?.navigationStatus;
  if (age >= 0 && age < 1500 && nav?.connected) {
    if (status?.offRoute || status?.guidanceActive === false) return null;
    if (status?.guidanceActive) {
      const count = nearby(nav.laneCurrent);
      if (count !== null) return count;
      if (Array.isArray(nav.laneAhead)) {
        const upcoming = nav.laneAhead.filter(group => nearby(group) !== null)
          .reduce((best, group) => best === null || group.distanceM < best.distanceM ? group : best, null);
        if (upcoming) return upcoming.count;
      }
    }
  }
  // Current compact service 5 has no lane group. Accept explicit structured
  // lane guidance if supplied by a compatible sender or recording.
  return relayAge >= 0 && relayAge < 1500 && relay?.activeCarrot > 1 ? nearby(relay.laneCurrent) : null;
}

export class LaneEstimator {
  constructor() { this.reset(); }

  reset() {
    this.left = this.right = null;
    this.width = defaultWidth;
    this.at = -Infinity;
    this.committed = unknown;
    this.candidate = null;
    this.samples = 0;
    this.confidence = 0;
    this.centered = false;
    this.afterChange = false;
    this.change = null;
  }

  // Compact lateralPlan uses off=0, starting=2, finishing=3, left=1, right=2.
  laneChange(state, direction, now) {
    const previous = this.change;
    if (!Number.isFinite(now) || (previous && now < previous.at)) return;
    const consecutive = previous && now - previous.at <= maxGapMs;
    const side = direction === 1 || direction === 2 ? direction
      : consecutive && previous.state >= 2 ? previous.side : 0;
    if (state === 0 && consecutive && previous.state === 3 && previous.side) {
      this.shift(previous.side === 1 ? -1 : 1);
    }
    this.change = { state, side, at: now };
  }

  shift(step) {
    const width = Math.min(4.2, this.width);
    if (this.left !== null) this.left = Math.min(22, Math.max(width / 2, this.left + step * width));
    if (this.right !== null) this.right = Math.min(22, Math.max(width / 2, this.right - step * width));
    this.afterChange = true;
    this.candidate = null;
    this.samples = 0;
    this.centered = false;
    this.confidence = Math.min(0.5, this.confidence);
  }

  observe({ geometry, tracks, speed, guideCount, now, changing }) {
    if (!Number.isFinite(now) || now <= this.at) return;
    if (Number.isFinite(this.at) && now - this.at > maxGapMs) {
      const change = this.change;
      this.reset();
      this.change = change;
    }
    this.at = now;
    const vision = measure(geometry);
    this.centered = !!vision?.centered && !changing;
    if (!vision || changing) {
      this.reject(vision ? 0.4 : 0.2);
      return;
    }
    this.width = vision.width;
    const radar = radarMinimum(tracks, speed, vision);
    if (radar.oncoming) {
      this.reject(0.2);
      return;
    }
    const blocked = (distance, previous, divider, movingTarget) =>
      distance !== null && previous !== null && previous - distance > 2.5
      && distance < vision.width * 0.83 && divider && movingTarget;
    const leftBlocked = blocked(vision.left, this.left, vision.neighborLeft, radar.nearLeft);
    const rightBlocked = blocked(vision.right, this.right, vision.neighborRight, radar.nearRight);
    const ema = (value, last) => value === null ? last : last === null ? value
      : last + (value - last) * (value < vision.width * 0.72 ? 0.45 : 0.18);
    if (!leftBlocked) this.left = ema(vision.left, this.left);
    if (!rightBlocked) this.right = ema(vision.right, this.right);
    const left = sideCount(vision.left === null ? null : this.left, vision.width, vision.neighborLeft, radar.left);
    const right = sideCount(vision.right === null ? null : this.right, vision.width, vision.neighborRight, radar.right);
    let total = left && right ? left.value + right.value + 1 : null;
    let side = left?.value ?? null;
    let confidence = left && right ? (left.approximate || right.approximate ? 0.64 : 0.86) : 0.44;
    if (total === null && guideCount && (left || right)) {
      const known = left ?? right;
      const minimum = left ? radar.right : radar.left;
      if (guideCount > known.value + minimum) {
        total = guideCount;
        side = left?.value ?? guideCount - 1 - right.value;
        confidence = 0.59;
      }
    } else if (guideCount && total !== null) {
      confidence += total === guideCount ? 0.07 : -0.24;
    }
    if (!total || total > maxLanes || side === null) {
      this.reject(0.4);
      return;
    }
    if (leftBlocked || rightBlocked) confidence = Math.min(confidence, 0.72);
    const position = side + 1;
    const key = total * 10 + position;
    this.samples = key === this.candidate ? Math.min(retainFrames, this.samples + 1) : 1;
    this.candidate = key;
    if (!this.committed.total_lanes || this.afterChange || this.samples >= retainFrames) {
      this.committed = { total_lanes: total, current_lane: position };
      this.afterChange = false;
    }
    this.confidence = this.committed.current_lane === position && this.committed.total_lanes === total
      ? confidence : Math.min(0.66, confidence);
  }

  reject(confidence) {
    this.candidate = null;
    this.samples = 0;
    this.confidence = confidence;
  }

  mapPrior(now, changing) {
    const value = this.estimate(now, changing);
    return this.samples >= retainFrames && value.confidence >= laneMatchConfidence && value.current_lane ? value : null;
  }

  estimate(now, changing = false) {
    if (!(now >= this.at && now - this.at < maxAgeMs) || !this.committed.total_lanes) return unknown;
    return {
      total_lanes: this.committed.total_lanes,
      current_lane: this.centered && !changing ? this.committed.current_lane : null,
      confidence: changing || !this.centered ? Math.min(0.45, this.confidence) : this.confidence,
    };
  }
}
