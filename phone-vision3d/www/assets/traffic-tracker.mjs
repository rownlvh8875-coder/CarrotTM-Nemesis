import {lateralAt,passingRange,neighbourVelocity} from "./lateral-motion.mjs";
import { LeadCue } from "./lead-cue.mjs";

// Shared by live, recording, and simulator traffic display.
export const trafficDefaults = {
  MAX_RANGE_M: 170,
  MODEL_LEAD_MIN_PROB: 0.5,
  TRACKS_MAX_AGE_MS: 300,
  INTERP_DELAY_MS: 100,
  FADE_MS: 250,
  COAST_MS: 300,
  STATIONARY_ABS_SPEED: 1.5,
  MOVING_ABS_SPEED: 3,
  MOVING_CONFIRM: 3,
  NOISE: {
    default: "normal",
    levels: {
      low: {
        confirmMs: 0,
        oncoming: true,
        offRoadM: Infinity,
        maxOffsetM: Infinity,
        overlap: false,
        rangeM: Infinity,
        settleMs: 0,
        lingerMs: 0,
      },
      normal: {
        confirmMs: 350,
        oncoming: false,
        offRoadM: 1.2,
        maxOffsetM: 9.5,
        overlap: true,
        rangeM: 110,
        settleMs: 400,
        lingerMs: 500,
      },
      high: {
        confirmMs: 800,
        oncoming: false,
        offRoadM: 0.2,
        maxOffsetM: 5.6,
        overlap: true,
        rangeM: 90,
        settleMs: 800,
        lingerMs: 700,
      },
    },
    overlapXM: 4.2,
    overlapYM: 1.4,
    overlapWideYM: 2.4,
    overlapWideMps: 0.8,
    overlapHoldMs: 600,
    edgeMaxStd: 1.5,
    hysteresisM: 0.5,
    rangeHysteresisM: 8,
    lingerMarginM: 1.5,
    confirmRangeM: 60,
    postMaxOffsetM: 12,
    sccTwinRangeM: 1.5,
    sccTwinSpeedMps: 1,
    oncomingFadeM: 22,
    behindM: -7,
    coastMaxM: 3,
    keepOut: { sideM: 1.9, lookS: 0.3 },
  },
  SHOW_STATIONARY: false,
  ASSOC_GATE_X: 4,
  ASSOC_GATE_Y: 1.6,
  SPRING_OMEGA: 14,
  REF_MAX_M: 100,
  TURN_TAU_S: 0.6,
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mix = (a, b, t) => a + (b - a) * t;
const approach = (a, b, step) => a + clamp(b - a, -step, step);
const maxEvidenceGapMs = 180; // 20 Hz radarState and optional 10 Hz liveTracks

function reference(path, x, limit) {
  const y = path?.(Math.min(x, limit));
  return Number.isFinite(y) ? y : 0;
}

// With SCC alone there is no measured y. A sudden path change or loss
// of path coverage must not swap a previously tracked lead into another lane.
function centredPosition(point, tracks, path, now, cfg) {
  const target = path?.(Math.min(point.xf, cfg.REF_MAX_M));
  for (const track of tracks.values()) {
    if (track.lead !== 1 || point.lead !== 1 || now - track.lastRx > cfg.COAST_MS) continue;
    const dt = (now - track.t) / 1000;
    if (Math.abs(point.xf - track.x - track.vx * dt) >= cfg.ASSOC_GATE_X
        || Math.abs(point.vRel - track.vx) > cfg.MOVING_ABS_SPEED) continue;
    const prediction = track.y + track.vy * dt;
    return Number.isFinite(target) ? approach(prediction, target, Math.min(0.5, dt * 4)) : prediction;
  }
  return Number.isFinite(target) ? target : 0;
}

// The ID belongs to the radar slot. The renderer owns a separate identity.
// A sensor ID helps break a tie only after the observation fits the motion.
function matchCost(track, point, now, cfg) {
  if (now - track.lastRx > cfg.COAST_MS) return Infinity;
  const dt = (now - track.t) / 1000;
  const same = point.id != null && point.id === track.sensorId;
  const dx = (point.xf - track.x - track.vx * dt) / cfg.ASSOC_GATE_X;
  const dy = (point.y - track.y - track.vy * dt) / cfg.ASSOC_GATE_Y;
  const dv = (point.vRel - track.vx) / ((same ? 5 : 3) + 8 * dt);
  const distance = dx * dx + dy * dy;
  if (distance >= 1 || Math.abs(dv) > 1) return Infinity;
  return distance + 0.35 * dv * dv - (same ? 0.15 : 0);
}

function createTrack(id, point, now) {
  return {
    id, sensorId: point.id, created: point.at, lastRx: -Infinity, t: now,
    x: point.xf, y: point.y, vx: point.vRel, vy: 0, hist: [],
    px: point.xf, py: point.y, pvx: point.vRel, pvy: 0, turnV: 0,
    movingN: 0, movingSign: 0, everMoving: false, lastMotion: -Infinity,
    motionSince: null, sustainedAt: -Infinity, candidateSince: null, provisional: false,
    direction: Math.sign(point.vLead ?? 0), reverseSince: null,
    lastVision: -Infinity, evidenceStart: point.at, hits: 0, lastConfirmed: -Infinity,
    visionStart: null, uncertain: false, retired: false, postLeadSince: null,
    bodyBlend: 0, stoppedLead: null,
    outside: true, flipMs: 0, keptOut: false, overlapUntil: 0,
    opacity: 0, leadBlend: 0, everShown: false, initialized: false,
  };
}

// Start from the measured ego-relative position throughout. Applying a
// changing path to a delayed path-relative sample can shift every car at once.
function updateTrack(track, point, now, egoSpeed, cfg, firstPacket) {
  const dt = (now - track.t) / 1000;
  const gap = point.at - track.lastRx;
  // A distant, stationary slot can alternate between a post and the
  // primary for just one radar packet. Confirm only its new body.
  const samePost = track.marker && !track.everShown &&
    point.at - track.slotSince >= 350 && gap <= maxEvidenceGapMs &&
    point.id != null && track.sensorId === point.id && !track.raw;
  if (gap > maxEvidenceGapMs || track.sensorId !== point.id) track.postLeadSince = null;
  if (gap > maxEvidenceGapMs) {
    track.evidenceStart = point.at;
    track.hits = track.movingN = 0;
    track.visionStart = null;
    track.sustainedAt = -Infinity;
    track.motionSince = null;
    track.candidateSince = null;
    track.reverseSince = null;
  }
  track.hits++;
  if (dt > 0) {
    const step = clamp(dt, 0.02, 0.25);
    const predictedY = track.y + track.vy * dt;
    const sideError = point.y - predictedY;
    // Allow faster response to a cut-in than to small lateral radar jitter.
    const gain = clamp((Math.abs(sideError) - 0.12) / 0.55, 0, 1);
    const alpha = 1 - Math.exp(-step * mix(2.5, 9, gain));
    track.x = mix(track.x + track.vx * dt, point.xf, 1 - Math.exp(-5 * step));
    track.vx = mix(track.vx, point.vRel, 1 - Math.exp(-14 * step));
    track.y = predictedY + alpha * sideError;
    track.vy = clamp(track.vy * Math.exp(-step * (1 - gain) * 4)
      + 0.5 * alpha * alpha * sideError / step, -3.5, 3.5);
  }
  track.t = now;
  track.lastRx = point.at;
  if (!point.radar || point.rawAgeMs != null || !point.id || gap > maxEvidenceGapMs ||
      point.id !== track.sensorId || track.raw || !track.measuredRadar) {
    track.slotSince = point.at;
    track.lastCrawl = -Infinity;
  }
  track.sensorId = point.id;
  track.source = point.source;
  // A range-only badge can be fully opaque. Its opacity and elapsed
  // time are not side evidence when that car loses primary status.
  if (point.lead !== 1 && !track.everShown && (track.uncertain || track.provisional)) {
    track.opacity = 0;
    track.evidenceStart = point.at;
    track.hits = 1;
  }
  track.lead = point.lead || 0;
  track.retired = false;
  track.raw = point.rawAgeMs != null;
  track.measuredRadar = !!point.radar;
  track.roadside = !!point.roadside;
  track.vAbs = Number.isFinite(point.vLead) ? point.vLead
    : point.vLead === null ? 0 : egoSpeed + point.vRel;
  if (point.vision) {
    track.lastVision = point.at;
    track.visionStart ??= point.at;
  } else track.visionStart = null;
  track.vision = point.at - track.lastVision <= cfg.COAST_MS;
  // Retain the primary range even for a weak vision-only lead. A marginal
  // probability must persist before it earns a full 3D vehicle.
  // A new camera-only range can be a high-score, single-packet outlier.
  // Count independent sensor observations, never the frames drawn while
  // coasting. Close returns, measured radar and a live body are immediate.
  // Preserve immediate initial acquisition on a fresh feed or reset.
  const opticalStart = !firstPacket && !point.radar && point.vision && point.lead===1 &&
    !track.everShown && point.xf>=12 && point.at-track.lastConfirmed>cfg.COAST_MS &&
    point.at-track.visionStart < (point.xf>=45 ? 95 : 40);
  if ((point.radar && !track.raw && !point.roadside) || (point.prob >= 0.65 && !opticalStart)
      || (track.visionStart != null && point.at - track.visionStart >= 150)) {
    track.lastConfirmed = point.at;
  }
  track.uncertain = track.lead === 1 && point.at - track.lastConfirmed > cfg.COAST_MS;
  // A car already shown keeps its body in slow traffic. A new raw return has to move
  // faster than a post at this angle can seem to.
  track.stationary = Math.abs(track.vAbs) < Math.max(cfg.STATIONARY_ABS_SPEED,
    track.raw && !track.everShown ? point.stillBelow ?? 0 : 0);
  // A close, stationary optical lead can repeatedly cross the probability
  // threshold. Only retain a reference from a strong real observation.
  const stopped = track.lead === 1 && !point.radar && !track.raw && point.vision &&
    !point.roadside && Math.abs(egoSpeed)<.35 && Math.abs(track.vAbs)<.6 &&
    Math.abs(point.vRel)<.6 && point.xf>=3 && point.xf<12 && Math.abs(point.y)<.85;
  if (!stopped) track.stoppedLead=null;
  else if (point.prob>=.65 && !track.uncertain) {
    track.stoppedLead={x:point.xf,y:point.y,at:point.at};
  } else if (track.stoppedLead && (Math.abs(point.xf-track.stoppedLead.x)>1.6 ||
      Math.abs(point.y-track.stoppedLead.y)>.55)) track.stoppedLead=null;

  if (track.lead !== 1 || !track.stationary || !track.measuredRadar ||
      track.raw || track.vision || point.xf < 25 || point.prob >= .65) {
    track.postLeadSince = null;
  } else if (samePost) {
    track.postLeadSince = point.at;
  }
  if (track.postLeadSince != null) {
    if (point.at - track.postLeadSince < 95) track.uncertain = true;
    else track.postLeadSince = null;
  }
  const sign = Math.sign(track.vAbs);
  if (sign !== track.movingSign) {
    track.movingN = 0;
    track.motionSince = null;
  }
  track.movingSign = sign;
  if (!track.stationary) {
    track.motionSince ??= point.at;
    if (point.at - track.motionSince >= (track.raw ? 400 : 250))
      track.sustainedAt = point.at;
    if (++track.movingN >= cfg.MOVING_CONFIRM) {
      track.everMoving = true;
      if (sign > 0 && Math.abs(track.vAbs) > cfg.MOVING_ABS_SPEED) track.lastMotion = point.at;
    }
  } else {
    track.movingN = 0;
    track.motionSince = null;
  }
  // A single noisy vLead sample used to rotate a whole vehicle around its
  // bumper and displace its centre by a body length. Keep the raw speed for
  // motion estimation and debounce only the direction used by the mesh.
  const oncoming = track.vAbs < -cfg.MOVING_ABS_SPEED;
  if (!track.everShown || oncoming === (track.direction < 0)) {
    track.direction = oncoming ? -1 : 1;
    track.reverseSince = null;
  } else {
    track.reverseSince ??= point.at;
    if (point.at - track.reverseSince >= 200) {
      track.direction = oncoming ? -1 : 1;
      track.reverseSince = null;
    }
  }
  // An oncoming return or a brief velocity spike must not turn a stopped
  // unclassified point into a car indefinitely. Preserve observed queues.
  const knownVehicle = track.vision || (Number.isFinite(track.lastMotion)
    && (!track.raw || point.at - track.lastMotion < 1000));
  // In stop-and-go traffic a tracked vehicle can straddle 1.5 m/s.
  // Briefly retain its body only on the same measured slot. This does
  // not confirm a new contact or retain a stationary roadside object.
  if (!track.stationary && !track.marker && track.vAbs > 0) track.lastCrawl = point.at;
  const creeping = track.everShown && !track.raw && !track.roadside &&
    track.measuredRadar && track.sensorId != null && point.at - track.slotSince >= 350 &&
    track.vAbs >= 1 && point.at - track.lastCrawl <= 450;
  track.marker = track.stationary && !knownVehicle && !creeping && track.lead !== 1;
  // A track that became a stationary marker may still be everShown.
  // Its old opacity or history must not qualify a one-packet speed spike.
  if (track.marker) track.needsRestart = true;
  else if (track.vision || track.lead === 1 || (track.motionSince != null &&
      point.at - track.motionSince >= (track.raw ? 400 : 250))) track.needsRestart = false;
  track.hist.push({ t: now, x: track.x, y: track.y, vx: track.vx, vy: track.vy });
  if (track.hist.length > 8) track.hist.shift();
}

function interpolate(hist, at, cfg, neighbour) {
  const last = hist[hist.length - 1];
  if (at <= hist[0].t) return hist[0];
  if (at >= last.t) {
    const dt = Math.min(at - last.t, cfg.COAST_MS) / 1000;
    const max = cfg.NOISE.coastMaxM;
    // Keep normal 20 Hz motion intact. Ease lateral coasting to rest if observations stop.
    const tail = Math.max(0, dt - .1);
    const fraction = tail / Math.max(.001, cfg.COAST_MS / 1000 - .1);
    return { x: last.x + clamp(last.vx * dt, -max, max), y: last.y + last.vy * (dt - tail * fraction / 2),
      vx: Math.abs(last.vx * dt) < max ? last.vx : 0, vy: last.vy * (1 - fraction) };
  }
  let i = hist.length - 2;
  while (i > 0 && hist[i].t > at) i--;
  const a = hist[i], b = hist[i + 1], t = (at - a.t) / (b.t - a.t);
  return { x: neighbour ? passingRange(a,b,t) : mix(a.x, b.x, t), y: lateralAt(a.y,b.y,a.vy,b.vy,(b.t-a.t)/1000,t),
    vx: mix(a.vx, b.vx, t), vy: neighbour ? neighbourVelocity(a,b,t) : mix(a.vy, b.vy, t) };
}

// Exact critically damped response to constant target velocity over a draw
// interval. An Euler step can oscillate when a hot phone drops to 10–15 fps.
function smooth(track, target, dt, cfg) {
  if (!track.initialized) {
    track.px = target.x;
    track.py = target.y;
    track.pvx = target.vx;
    track.pvy = target.vy;
    track.initialized = true;
    return;
  }
  const w = cfg.SPRING_OMEGA;
  const decay = Math.exp(-w * dt);
  const dx = track.px - target.x + target.vx * dt;
  const dy = track.py - target.y + target.vy * dt;
  const ax = track.pvx - target.vx + w * dx;
  const ay = track.pvy - target.vy + w * dy;
  track.px = target.x + (dx + ax * dt) * decay;
  track.py = target.y + (dy + ay * dt) * decay;
  track.pvx = target.vx + (track.pvx - target.vx - w * ax * dt) * decay;
  track.pvy = target.vy + (track.pvy - target.vy - w * ay * dt) * decay;
  track.turnV = mix(track.turnV, track.pvy, 1 - Math.exp(-dt / cfg.TURN_TAU_S));
}

export class TrafficTracker {
  constructor(cfg = trafficDefaults) {
    this.cfg = cfg;
    this.showStationary = cfg.SHOW_STATIONARY;
    this.setNoise(cfg.NOISE.default);
    this.tracks = new Map();
    this.nextId = 1;
    this.reset();
  }

  reset() {
    this.tracks.clear();
    this.lastSampleAt = null;
    this.lastIngest = this.lastRawAt = -Infinity;
    this.bodyLead = null;
    this.cue = new LeadCue();
    this.stats = { overlapHidden: 0, edgeKept: 0, visible: 0, hiddenStationary: 0, filtered: 0, pending: 0, uncertain: 0,
      total: 0, relinked: 0, splits: 0 };
  }

  setNoise(level) {
    const { levels, default: fallback } = this.cfg.NOISE;
    this.noise = levels[level] ?? levels[fallback];
  }

  ingest(objects, now, egoSpeed, path = null) {
    if (!Number.isFinite(now) || !Number.isFinite(egoSpeed)) return;
    if (now < this.lastIngest) this.reset();
    if (now === this.lastIngest) return;
    const firstPacket = this.lastIngest === -Infinity;
    this.lastIngest = now;
    const cfg = this.cfg;
    const points = [];
    let rawAt = this.lastRawAt;
    this.expire(now);
    for (const o of objects) {
      if (!Number.isFinite(o.xf) || !Number.isFinite(o.yl) || !Number.isFinite(o.vRel)
          || o.xf < -30 || o.xf > cfg.MAX_RANGE_M || o.measured === false) continue;
      const at = now - (o.rawAgeMs ?? 0);
      if (o.rawAgeMs != null) {
        // liveTracks may be reused on several successive radarState frames.
        if (!(at > this.lastRawAt + 0.01) || o.rawAgeMs < 0 || o.rawAgeMs >= cfg.TRACKS_MAX_AGE_MS) continue;
        rawAt = Math.max(rawAt, at);
      }
      // Only a centred SCC copy lacks a lateral measurement.
      const y = o.onPath ? centredPosition(o, this.tracks, path, now, cfg) : o.yl;
      points.push({ ...o, at, y });
    }
    this.lastRawAt = rawAt;

    // Rank all plausible pairs before assigning any. A reused slot can swap
    // with a neighbour, and a measured target may become an anonymous vision lead.
    const pairs = [];
    const previousIds = new Set();
    for (const track of this.tracks.values()) {
      if (track.sensorId) previousIds.add(track.sensorId);
    }
    for (const point of points) {
      for (const track of this.tracks.values()) {
        const cost = matchCost(track, point, now, cfg);
        if (cost === Infinity) continue;
        // An older raw packet may first become visible when its fused
        // radarState counterpart drops out. It cannot start a second track.
        if (point.at <= track.lastRx) point.stale = true;
        else pairs.push({ track, point, cost });
      }
    }
    pairs.sort((a, b) => a.cost - b.cost);
    const used = new Set();
    for (const { point, track } of pairs) {
      if (point.stale || point.track || used.has(track)) continue;
      point.track = track;
      used.add(track);
      if (point.id !== track.sensorId) this.stats.relinked++;
    }

    let primary = null;
    for (const point of points) {
      if (point.stale) continue;
      let track = point.track;
      if (!track) {
        if (previousIds.has(point.id)) this.stats.splits++;
        track = createTrack("v" + this.nextId++, point, now);
        this.tracks.set(track.id, track);
      }
      updateTrack(track, point, now, egoSpeed, cfg, firstPacket);
      if (track.lead === 1) primary = track;
    }
    if (primary) {
      // leadOne sometimes alternates between a radar range and a very
      // different vision range for two frames. Keep the new distance live.
      // Confirm only the new *body*, never interpolate across identities.
      const old = this.bodyLead;
      const elapsed = old ? now - old.at : Infinity;
      const delta = old ? primary.x - old.x - old.vx * elapsed / 1000 : 0;
      // The display lags the sensor. The raw range can converge for a
      // single packet even as two screen positions remain metres apart.
      // Check both spaces and latch a conflict through small reversals.
      const prior = old && this.tracks.get(old.id);
      const drawnGap = prior?.initialized && primary.initialized
        ? Math.abs(prior.px - primary.px) : Math.abs(delta);
      // Two live, nearly collinear radar returns may exchange the lead
      // flag for a few packets. Both bodies already exist. Delay only
      // the accent on the farther one, never the measured numeric range.
      const dualReturn = prior && prior !== primary && prior.t === now &&
        !prior.retired && !prior.roadside && prior.measuredRadar && now-prior.lastVision<=550 &&
        primary.measuredRadar && primary.vision && prior.x > 0 &&
        primary.x - prior.x > 4 && Math.abs(primary.y-prior.y) < 1.35 &&
        prior.everShown && primary.everShown && now-prior.lastRx < 100;
      // A lead from vision alone sometimes alternates with a radar car
      // still present in the same corridor. Require that car to be freshly
      // measured in this packet. The new distance remains available.
      const visionConflict = prior && prior !== primary && prior.t === now &&
        !prior.raw && prior.measuredRadar && !prior.roadside && prior.everShown &&
        now - prior.lastVision <= 780 && now - prior.slotSince >= 300 &&
        primary.vision && !primary.measuredRadar && primary.x - prior.x > 5 &&
        prior.x > 0 && Math.abs(prior.y - primary.y) < 2.1;
      // A short camera-only return inside an established radar body can
      // blink on and off without crossing the usual four-metre switch gate.
      // Keep its live range and wait briefly before masking the radar car.
      const overlappingVision = prior && prior !== primary && prior.t === now &&
        prior.everShown && !prior.retired && prior.measuredRadar && !prior.raw &&
        !prior.roadside && now-prior.slotSince>=250 && now-prior.lastRx<=100 &&
        now-prior.lastVision<=550 && primary.vision && !primary.measuredRadar &&
        !primary.everShown && prior.x>0 && primary.x>0 &&
        Math.abs(primary.x-prior.x)<3.6 && Math.abs(primary.y-prior.y)<1.45;
      // A sideways swap between two simultaneously measured cars is
      // different from a new return straight ahead. Require the previous
      // car to be present in this packet and the candidate to remain off
      // the current path. A cut-in or loss of either constraint cancels it.
      const centre = prior && prior !== primary ? path?.(Math.min(primary.x, cfg.REF_MAX_M)) : null;
      const lateral = primary.y - centre;
      const crossLane = prior && prior !== primary && prior.t === now && prior.everShown &&
        prior.measuredRadar && !prior.raw && !prior.roadside && prior.x > 0 &&
        now - prior.lastVision <= 450 && primary.measuredRadar && !primary.raw &&
        !primary.roadside && primary.x > 0 && Number.isFinite(centre) &&
        Math.abs(primary.y - prior.y) > 1.45 && Math.abs(lateral) > 1.05 &&
        Math.sign(lateral) * primary.vy > -.65;
      // Several different distant predictions may split a single
      // handoff. Do not let the newest one inherit elapsed time from
      // any earlier candidate. Bound the total hold even during churn.
      const distantVision = visionConflict && primary.x > 60;
      const grace = visionConflict ? 780 : dualReturn ? 450 : cfg.COAST_MS;
      const switching = old && elapsed <= grace && old.id !== primary.id;
      const conflict = switching && (overlappingVision || Math.abs(delta) > 4 || drawnGap > 3.8 ||
        Math.abs(primary.y - old.y) > 2.3 ||
        (primary.candidateSince != null && Math.max(Math.abs(delta),drawnGap) > 2));
      const closerRadar = primary.measuredRadar && !primary.roadside && (delta < -4 ||
        (delta < 0 && prior?.initialized && primary.initialized && primary.px < prior.px-4));
      // A recently seen neighbour can still be the wrong lead. A single
      // far/vision switch must not teleport the highlight to that vehicle.
      // Keep the numeric range live. An on-path closer radar return wins immediately.
      if (conflict && (!closerRadar || crossLane)) primary.candidateSince ??= now;
      else primary.candidateSince = null;
      let confirmMs = primary.roadside || !primary.vision ? 195 : 135;
      if (overlappingVision) confirmMs = 175;
      if (crossLane) confirmMs = closerRadar ? 95 : 245;
      if (dualReturn || visionConflict) confirmMs = distantVision ? 575 : 415;
      primary.provisional = primary.candidateSince != null && now - primary.candidateSince < confirmMs;
      if (!primary.provisional && !primary.uncertain) {
        this.bodyLead = {id:primary.id,at:now,x:primary.x,y:primary.y,vx:primary.vx};
      }
      for (const track of this.tracks.values()) {
        if (track === primary) continue;
        track.candidateSince = null;
        // A provisional range that vanished must not flash a body while
        // its opacity decays. Require new side evidence after demotion.
        if (track.provisional && track.lead !== 1 && track.t === now) {
          if (!track.everShown) track.opacity = 0;
          track.provisional = false;
        }
        if (track.lead === 1) {
          track.lead = 0;
          track.retired = true;
        }
        track.leadBlend = track.bodyBlend = 0;
      }
    } else {
      for (const track of this.tracks.values()) {
        track.candidateSince = null;
        if (track.provisional && track.lead !== 1 && track.t === now) {
          if (!track.everShown) track.opacity = 0;
          track.provisional = false;
        }
      }
    }
  }

  expire(now) {
    const ttl = this.cfg.COAST_MS + this.cfg.FADE_MS;
    for (const track of this.tracks.values()) {
      if (now - track.lastRx >= ttl) this.tracks.delete(track.id);
    }
  }

  isNoise(track, path, edges, elapsed) {
    const cfg = this.cfg, noise = cfg.NOISE, level = this.noise;
    const x = track.px;
    const off = track.py - reference(path, x, cfg.REF_MAX_M);
    track.pending = false;
    if (track.lead === 1) {
      track.outside = track.keptOut = false;
      track.flipMs = 0;
      return false;
    }
    const margin = track.outside ? noise.hysteresisM : 0;
    const range = level.rangeM - (track.outside ? noise.rangeHysteresisM : 0);
    const width = track.marker ? Math.max(noise.postMaxOffsetM, level.maxOffsetM) : level.maxOffsetM;
    let outside = Math.abs(off) > width - margin || x > range;
    let far = Math.abs(off) > width + noise.lingerMarginM || x > level.rangeM + noise.rangeHysteresisM;
    if (!outside && !track.marker && edges && Number.isFinite(level.offRoadM)) {
      const edge = edges(x);
      if (edge) {
        // An unconfirmed return must clear the full entry margin. Give
        // a continuously measured, forward-moving car a little room at
        // the estimated boundary. Keep the strict preset and raw echoes
        // on their original thresholds.
        const offset = Math.max(off - (edge.left ?? Infinity), (edge.right ?? -Infinity) - off);
        const supported = level === noise.levels.normal && track.measuredRadar &&
          !track.raw && !track.roadside && track.sensorId != null && track.vAbs > cfg.MOVING_ABS_SPEED &&
          track.lastRx - track.slotSince >= 500 && track.lastRx - track.motionSince >= 500;
        const beyond = offset - (supported ? 1.35 : level.offRoadM);
        outside = beyond > (supported ? 0 : -margin);
        if (supported && !outside && offset > level.offRoadM - margin) this.stats.edgeKept++;
        far ||= beyond > noise.lingerMarginM;
      }
    }
    if (outside === track.outside) track.flipMs = 0;
    else {
      track.flipMs += elapsed;
      if (track.flipMs >= (outside ? level.lingerMs : level.settleMs) || (outside && far)) {
        track.outside = outside;
        track.flipMs = 0;
      }
    }
    if (level.confirmMs > 0 && track.source === "vision" && !track.vision) return true;
    if (level.confirmMs > 0 && track.needsRestart && !track.marker) {
      track.pending = true;
      return true;
    }
    if (level.confirmMs > 0 && !track.everShown) {
      const duration = level.confirmMs * (1 + Math.max(0, x) / noise.confirmRangeM);
      const span = track.lastRx - track.evidenceStart;
      // A roadside reflector may have a long stationary history. Its first
      // few nonzero velocity samples are not a sustained moving observation.
      // Raw radar can report several fast samples after a long stationary
      // echo. Do not reuse its old observation span to confirm a new car.
      // A short speed pulse can set lastMotion, then stop before the
      // first fade-in. Never start a new side body from that stationary
      // return. Preserve sustained motion, existing queues and live leads.
      const stoppedPulse = track.stationary && track.measuredRadar &&
        track.lastRx - track.sustainedAt > 1000;
      const needsMotion = !track.marker && !track.vision &&
        (track.raw || stoppedPulse || !Number.isFinite(track.lastMotion));
      const sustained = track.motionSince != null && track.lastRx - track.motionSince >=
        (track.raw ? 400 : 250);
      if (needsMotion && !sustained) {
        track.pending = true;
        return true;
      }
      // At the side of the car a slow, receding radar echo can clear
      // the entry threshold on its very last packet. Require evidence
      // through the pass, not merely another render tick while coasting.
      const passingEcho = track.measuredRadar && !track.vision && !track.raw &&
        !track.marker && x < 5 && Math.abs(off) > noise.keepOut.sideM &&
        track.vx < -3 && Math.abs(track.vAbs)<cfg.MOVING_ABS_SPEED;
      if ((passingEcho && span<500) || span < duration || track.hits < 3 || (track.raw && !track.marker && !track.vision
          && track.movingN < cfg.MOVING_CONFIRM)) {
        track.pending = true;
        return true;
      }
    }
    const keepOut = noise.keepOut;
    const near = Math.abs(track.py) < keepOut.sideM + (track.keptOut ? noise.hysteresisM : 0);
    if (near && x + Math.min(0, track.pvx) * keepOut.lookS < 0) track.keptOut = true;
    else if (x >= 0) track.keptOut = false;
    if (track.keptOut || track.outside) return true;
    if (track.marker) return false;
    if (!level.oncoming && track.vAbs < -cfg.STATIONARY_ABS_SPEED) return true;
    return x < (track.vAbs < -cfg.MOVING_ABS_SPEED ? noise.oncomingFadeM : noise.behindM);
  }

  suppressOverlaps(tracks, now) {
    const noise = this.cfg.NOISE;
    const kept = [];
    // A distance-only candidate has no body to overlap its neighbour.
    const candidates = tracks.filter(t => !t.lost && !t.noisy && !t.marker &&
      !t.uncertain && !(t.provisional && !t.everShown))
      .sort((a, b) => (b.lead === 1) - (a.lead === 1)
        || b.everShown - a.everShown
        // Among established neighbours, don't let an older, coasting echo
        // take priority and start a new suppression timer on a fresh car.
        || (now-a.lastRx>maxEvidenceGapMs) - (now-b.lastRx>maxEvidenceGapMs)
        || a.created - b.created);
    for (const t of candidates) {
      const overlaps = kept.some(o => Math.abs(o.px - t.px) < noise.overlapXM
        && (Math.abs(o.py - t.py) < noise.overlapYM ||
          (Math.abs(o.px - t.px) < 3.3 && Math.abs(o.py - t.py) < 1.55 &&
            o.lead !== 1 && Math.abs(o.vx - t.vx) < 1.5) || (!t.everShown
          && Math.abs(o.py - t.py) < noise.overlapWideYM
          && Math.abs(o.vx - t.vx) < noise.overlapWideMps)));
      if (overlaps) t.overlapUntil = now + noise.overlapHoldMs;
      if (t.lead !== 1 && now < t.overlapUntil) t.noisy = true;
      else kept.push(t);
    }
    // Fade the weaker *body* as the two drawn footprints converge. Use
    // the same priority order for active cars and residual fading echoes.
    // Never let a pending range or a hidden car mask a confirmed neighbour.
    const visible = [];
    for (const t of kept) {
      this.limitOverlap(t, visible, now);
      if (!t.uncertain && (!t.provisional || (t.everShown && t.opacity >= .45)) &&
          (t.lead === 1 || Math.min(t.opacity, t.bodyLimit) > .2))
        visible.push(t);
    }
    for (const t of tracks) {
      if (t.opacity > 0 && (t.lost || t.noisy)) this.limitOverlap(t, visible, now);
    }
  }

  limitOverlap(t, preferred, now) {
    if (t.marker || t.lead === 1 || t.uncertain) return;
    for (const other of preferred) {
      // Two camera ranges can alternate while both old meshes are still
      // fading. A drawn provisional lead may mask only its retired optical
      // echo, never a measured or independently observed neighbour.
      if (other.provisional && (!t.retired || t.measuredRadar || other.measuredRadar)) continue;
      const dx = Math.abs(other.px - t.px), dy = Math.abs(other.py - t.py);
      // A passenger car is about 1.8 m wide. Leave independent lanes
      // untouched. Use the larger clearance for a diagonal pass.
      if (dx >= 4.2 || dy >= 1.85) continue;
      // A camera lead can briefly borrow the radar slot of a neighbouring
      // return. Retire only the stale copy once that same slot is measured
      // on the established lead again. A reused ID alone is not evidence.
      if (t.retired && t.sensorId != null && t.sensorId===other.sensorId &&
          other.lead===1 && other.measuredRadar && !other.raw && !other.roadside &&
          other.everShown && other.lastRx>t.lastRx && dx<4 && dy<1.6) {
        t.bodyLimit=0;
        break;
      }
      // At low frame rates a one-sample lead can change again before
      // its first fade-in completes. Only mask a deep overlap until then.
      if (other.lead === 1 && other.opacity < .5 && (dx >= 3.2 || dy >= 1.4)) continue;
      const clearance = Math.max((dx - 3.3) / .9, (dy - 1.5) / .35, 0);
      // Two established tracks may be passing. Keep both identifiable
      // until an existing overlap decision or missed observations settle it.
      const stale = now-t.lastRx>maxEvidenceGapMs && other.everShown &&
        other.measuredRadar && !other.raw && now-other.lastRx<=100;
      const floor = !t.noisy && !t.lost && !stale && t.everShown ? .32 : 0;
      t.bodyLimit = Math.min(t.bodyLimit, Math.max(floor, clearance));
    }
    if (!t.bodyLimit && t.opacity > 0) this.stats.overlapHidden++;
  }

  sample(now, path = null, edges = null) {
    const cfg = this.cfg;
    const dt = this.lastSampleAt == null ? 1 / 60 : clamp((now - this.lastSampleAt) / 1000, 0, 0.1);
    this.lastSampleAt = now;
    this.expire(now);
    this.stats.overlapHidden = this.stats.edgeKept = 0;
    const tracks = Array.from(this.tracks.values());
    for (const t of tracks) {
      t.bodyLimit = 1;
      t.lost = t.retired || now - t.lastRx > cfg.COAST_MS;
      smooth(t, interpolate(t.hist, now - cfg.INTERP_DELAY_MS, cfg, !t.lead && !t.marker && !t.lost && t.direction>=0), dt, cfg);
      t.hidden = t.marker && !this.showStationary;
      t.noisy = this.isNoise(t, path, edges, dt * 1000);
      // Coasting can preserve a visible body. It must not introduce one
      // just as a delayed edge or overlap condition clears.
      if (!t.noisy && !t.everShown && !t.marker && t.lead !== 1 &&
          this.noise.confirmMs > 0 && now - t.lastRx > maxEvidenceGapMs) {
        t.noisy = t.pending = true;
      }
    }
    if (this.noise.overlap) this.suppressOverlaps(tracks, now);

    const result = [];
    const step = dt * 1000 / cfg.FADE_MS;
    const stats = this.stats;
    stats.visible = stats.hiddenStationary = stats.filtered = stats.pending = stats.uncertain = 0;
    for (const t of tracks) {
      const show = !t.lost && !t.hidden && !t.noisy;
      // Preserve an established body at its own position without an
      // accent while the next leader is still being confirmed.
      const handoff = t.provisional && this.noise.confirmMs > 0;
      const rangeOnly = (t.uncertain || (handoff && !t.everShown)) && this.noise.confirmMs > 0;
      t.opacity = Math.min(t.bodyLimit, approach(t.opacity, show ? 1 : 0, step));
      if (show && t.lead === 1) t.opacity = Math.max(t.opacity, 0.3);
      if (t.keptOut && t.px < 0) t.opacity = 0;
      if (t.needsRestart && !t.marker && t.pending) t.opacity = 0;
      if (t.opacity > 0.5 && !t.marker && !rangeOnly) t.everShown = true;
      t.leadBlend = approach(t.leadBlend, t.lead === 1 && !t.lost ? 1 : 0, step);
      if (show && t.lead === 1) t.leadBlend = Math.max(t.leadBlend, 0.3);
      // A pending change may already have a fully opaque numeric tag.
      // Start the highlight at its own target instead of transferring
      // full colour instantly when confirmation ends.
      t.bodyBlend = handoff || rangeOnly || t.lead !== 1 ? 0 :
        Math.min(t.leadBlend, Math.max(t.lost ? 0 : .3, t.bodyBlend + step));
      if (t.lost && t.opacity <= 0) this.tracks.delete(t.id);
      if (show && rangeOnly) stats.uncertain++;
      else if (show) stats.visible++;
      else if (!t.lost) {
        if (t.hidden) stats.hiddenStationary++;
        else if (t.pending) stats.pending++;
        else stats.filtered++;
      }
      if (t.opacity <= 0.001) continue;
      // Do not renew the track, transfer the last vehicle type to another
      // car or keep a stale accent. Only the rendered body fades out, while
      // the distance remains explicitly labelled as an estimate.
      const fade = rangeOnly && t.uncertain && t.everShown && t.stoppedLead &&
        show && !handoff && t.lead===1 && now-t.lastRx<=150
        ? 1-clamp((now-t.stoppedLead.at-cfg.COAST_MS)/180,0,1) : 0;
      const car={
        id: t.id, sensorId: t.sensorId, xf: t.px, yl: queueLateral(t), vyl: t.turnV, vAbs: t.vAbs,
        opacity: t.opacity, leadBlend: t.leadBlend, bodyBlend: t.bodyBlend, lead: t.lead,
        source: t.source, marker: t.marker, rangeOnly, handoff,
        oncoming: t.direction < 0,
        // Camera association uses time-stamped sensor positions, not the
        // deliberately delayed and spring-smoothed 3D coordinates.
        observation: {at:t.t, xf:t.x, yl:t.y, vx:t.vx, vy:t.vy, last:t.lastRx,
          raw:t.raw, vision:t.vision, radar:t.measuredRadar, lost:t.lost, roadside:t.roadside,
          slow:Math.abs(t.vAbs)<cfg.MOVING_ABS_SPEED},
      };
      if (fade>0) {
        car.fadingEstimate=true;
        car.rangeOnly=false;
        car.handoff=true;
        car.bodyBlend=0;
        car.opacity=t.opacity*fade;
        car.rangeOpacity=t.leadBlend*t.opacity;
      }
      result.push(car);
    }
    this.cue.apply(result, now);
    stats.total = this.tracks.size;
    return result.sort((a, b) => a.xf - b.xf);
  }

  traffic(path = null) {
    const cars = [];
    for (const t of this.tracks.values()) {
      if (t.lost || !t.initialized || !t.everMoving || t.marker
          || t.lastRx - t.created < (this.cfg.CENTRE?.seenMs ?? 500)) continue;
      cars.push({ xf: t.px, yl: t.py, off: t.py - reference(path, t.px, this.cfg.REF_MAX_M), vAbs: t.vAbs });
    }
    return cars;
  }
}

// A small, bounded dead zone for stopped bodies only. Never pin moving
// traffic, and never feed the display coordinate back into the association.
export function queueLateral(t) {
  const y=t.py;
  if (!Number.isFinite(y) || !t.stationary || Math.abs(t.vAbs)>.45 ||
      Math.abs(t.pvy)>.16 || t.lost || t.marker || !t.measuredRadar) {
    t.restY=undefined;
    return y;
  }
  const delta=y-t.restY;
  if (!Number.isFinite(delta) || Math.abs(delta)>.12) t.restY=y;
  else if(Math.abs(delta)>.035) t.restY=y-Math.sign(delta)*.035;
  return t.restY;
}
