const singleLeads = ["leadOne", "leadTwo", "leadLeft", "leadRight"];
const leadLists = ["leadsLeft", "leadsCenter", "leadsRight", "leadsLeft2", "leadsRight2", "leadsCutIn"];
const numericSources = ["front", "scc", "corner", "corner"];
const sourceNames = new Map([
  ["frontradar", "front"], ["front", "front"], ["scc", "scc"], ["corner", "corner"],
  ["corner235", "corner"], ["corner180", "corner"], ["corner430", "corner"],
]);

// Compact radarState uses metres (yRel positive left) and m/s. dPath follows
// the planned path, so a stationary car in a bend can have a large yRel.
export function roadsideStill(target) {
  return Math.abs(target.yRel) > 1.8
    && !(Number.isFinite(target.dPath) && Math.abs(target.dPath) <= 1.8)
    && Number.isFinite(target.vLead)
    && Math.abs(target.vLead) < 1.5
    && target.vRel < -3
    && !(target.modelProb >= 0.5);
}

function radarSource(value) {
  if (Number.isFinite(value)) {
    return numericSources[Math.max(0, Math.min(3, value))];
  }
  return sourceNames.get(String(value || "").toLowerCase()) || "front";
}

function near(first, second, longitudinal, lateral) {
  return Math.abs(first.xf - second.xf) < longitudinal && Math.abs(first.yl - second.yl) < lateral;
}

function sameTrack(first, second) {
  return first.trackId !== null && first.trackId === second.trackId;
}

function fusedSource(target) {
  if (!target.radar) return "vision";
  return target.vision ? "fusion" : "radar";
}

function readRadarLeads(state, vEgo, config) {
  const candidates = [];
  function add(target, key) {
    if (!target || target.status === false) return;
    const { dRel, yRel } = target;
    if (!Number.isFinite(dRel) || !Number.isFinite(yRel) || dRel < -30 || dRel > config.MAX_RANGE_M) return;

    const trackId = Number.isInteger(target.radarTrackId) && target.radarTrackId >= 0 ? target.radarTrackId : null;
    const vRel = Number.isFinite(target.vRel) ? target.vRel
      : Number.isFinite(target.vLead) ? target.vLead - vEgo : 0;
    const modelProb = Number.isFinite(target.modelProb) ? target.modelProb : 0;
    const dPath = Number.isFinite(target.dPath) ? target.dPath : 0;
    const vLat = Number.isFinite(target.vLat) ? target.vLat : 0;
    candidates.push({
      xf: dRel, yl: yRel, trackId, vRel, vLead: Number.isFinite(target.vLead) ? target.vLead : vEgo + vRel,
      id: trackId === null ? null : `r${trackId}`,
      onPath: !!target.radar && (trackId === 0 || trackId === null)
        && yRel === 0 && dPath === 0 && vLat === 0,
      lead: key === "leadOne" ? 1 : key === "leadTwo" ? 2 : 0,
      radar: !!target.radar, vision: modelProb >= config.MODEL_LEAD_MIN_PROB, modelProb,
      hasSpeed: Number.isFinite(target.vLead) || Number.isFinite(target.vRel),
      roadside: roadsideStill(target),
    });
  }
  if (state) {
    for (const key of singleLeads) add(state[key], key);
    for (const key of leadLists) {
      if (Array.isArray(state[key])) for (const target of state[key]) add(target, key);
    }
  }
  return candidates;
}

// A radar measures speed along the line to the object. A post beside a fast car is
// seen at an angle, so it seems to move with the car: at 30 m/s and 27 degrees by
// 3 m/s. Up to this speed over ground a return may just as well be standing.
export function stillBelow(xf, yl, vEgo) {
  const range = Math.hypot(xf, yl);
  return range > 0 ? 1.5 + Math.max(0, vEgo) * (1 - Math.abs(xf) / range) : Infinity;
}

function projectLiveTracks(points, age) {
  if (!Array.isArray(points)) return [];
  return points.filter(point => Number.isFinite(point?.dRel) && Number.isFinite(point.yRel)
      && Number.isFinite(point.vRel) && point.measured !== false).map(point => {
    const vRel = point.vRel;
    const source = radarSource(point.radarSource);
    return {
      xf: point.dRel + vRel * age, yl: point.yRel,
      trackId: Number.isInteger(point.trackId) && point.trackId >= 0 ? point.trackId : null,
      source, scc: source === "scc", vRel, measured: point.measured,
    };
  });
}

// CarrotPilot can publish a synthetic, centred SCC copy of a measured return.
// Transfer its lead rank to the closest matching observation before classifying
// side traffic. A measured leadOne must survive even when stopped on a curve.
function associateScc(candidates, tracks, twin) {
  function closest(target, observations, eligible) {
    let best = null, left = -Infinity, right = Infinity;
    for (const observation of observations) {
      if (!eligible(observation) || !twin(observation, target)) continue;
      // Two returns in different lanes with similar range and speed are
      // ambiguous. Keep the centred SCC observation instead of picking a side.
      left = Math.max(left, observation.yl);
      right = Math.min(right, observation.yl);
      if (left - right > 1.8) return false;
      if (!best || Math.abs(observation.xf - target.xf) < Math.abs(best.xf - target.xf)) best = observation;
    }
    return best;
  }
  for (const copy of candidates) {
    if (!copy.onPath) continue;
    const other = closest(copy, candidates, target => !target.onPath);
    if (other === false) continue;
    if (other) {
      if (copy.lead && (!other.lead || copy.lead < other.lead)) other.lead = copy.lead;
      other.vision ||= copy.vision;
      other.modelProb = Math.max(other.modelProb, copy.modelProb);
      if (copy.modelProb >= 0.5) other.roadside = false;
      copy.gone = true;
      continue;
    }
    const point = closest(copy, tracks, track => !track.scc && track.trackId !== null);
    if (point) {
      copy.trackId = point.trackId;
      copy.id = `r${point.trackId}`;
      copy.yl = point.yl;
      copy.onPath = false;
    }
  }
}

export function selectRadarTargets({ radarState, liveTracks = null, tracksAgeS = 0, vEgo = 0 }, config) {
  const twin = (a, b) => Math.abs(a.xf - b.xf) < config.NOISE.sccTwinRangeM
    && Math.abs(a.vRel - b.vRel) < config.NOISE.sccTwinSpeedMps;
  const candidates = readRadarLeads(radarState, vEgo, config);
  const tracks = tracksAgeS >= 0 && tracksAgeS * 1000 < (config.TRACKS_MAX_AGE_MS ?? 300)
    ? projectLiveTracks(liveTracks?.points, tracksAgeS) : [];
  associateScc(candidates, tracks, twin);

  const selected = [];
  const rejected = [];
  for (const target of candidates) {
    if (target.gone) continue;
    if (target.roadside && target.lead !== 1) {
      rejected.push(target);
      continue;
    }
    const previous = selected.find(other => sameTrack(target, other) || near(target, other, 2.5, 1));
    if (!previous) {
      selected.push(target);
      continue;
    }
    // A duplicated radar slot with incompatible coordinates must not confer
    // confirmation or a higher rank on the other observation.
    if (sameTrack(previous, target) && !near(previous, target, 4, 1.6)) continue;
    if (previous.trackId === null && target.trackId !== null) {
      previous.trackId = target.trackId;
      previous.id = target.id;
    }
    if (target.lead && (!previous.lead || target.lead < previous.lead)) previous.lead = target.lead;
    previous.radar ||= target.radar;
    previous.vision ||= target.vision;
    previous.modelProb = Math.max(previous.modelProb, target.modelProb);
  }

  const objects = selected.map(target => ({
    id: target.id, xf: target.xf, yl: target.yl, vRel: target.vRel,
    vLead: target.hasSpeed ? target.vLead : null, prob: target.modelProb, roadside: target.roadside,
    lead: target.lead, radar: target.radar, vision: target.vision, onPath: target.onPath, source: fusedSource(target),
  }));
  // Optional raw tracks do not carry dPath/modelProb. Use radarState to
  // exclude their known counterparts and keep unrelated raw observations.
  if (tracks.length) {
    const accounted = selected.concat(rejected);
    const ids = new Set(accounted.filter(target => target.trackId !== null).map(target => target.trackId));
    for (const track of tracks) {
      if (track.xf < -30 || track.xf > config.MAX_RANGE_M || ids.has(track.trackId)) continue;
      if (accounted.some(target => near(target, track, 2, 1))) continue;
      if (track.scc && (accounted.some(target => twin(target, track))
          || tracks.some(other => !other.scc && twin(other, track)))) continue;
      if (track.trackId !== null) ids.add(track.trackId);
      accounted.push(track);
      objects.push({
        id: track.trackId === null ? null : `r${track.trackId}`, xf: track.xf, yl: track.yl,
        vRel: track.vRel, lead: 0, radar: true, vision: false, source: track.source,
        measured: track.measured, onPath: track.scc, rawAgeMs: tracksAgeS * 1000,
        stillBelow: stillBelow(track.xf, track.yl, vEgo),
      });
    }
  }

  const first = selected.find(target => target.lead === 1);
  const lead = first ? {
    distM: first.xf, yl: first.yl, vRel: first.vRel, vLead: first.vLead, source: fusedSource(first), id: first.id,
  } : null;
  return { objects, lead };
}
