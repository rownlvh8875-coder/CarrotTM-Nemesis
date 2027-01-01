import { laneMatchConfidence } from "../lane-estimator.js";
import { fitHdLanes, unavailable } from "./match.mjs";
import { TileStore } from "./storage.mjs";

const maxAge = 600;
// Beyond about 5 m the next lane could fit just as well, so the receiver itself
// has to report clearly less than that.
const gpsAccuracy = 3;
// GPS coordinates belong to the fix, not to the later camera frame. Avoid projecting
// paint from a different part of a bend. Keep navigation and tunnel poses independent.
export function alignedGps(gps, receipt, speed) {
  if (!validPose(gps) || !Number.isFinite(gps.accuracy) || gps.accuracy <= 0 ||
      gps.accuracy > gpsAccuracy || !fresh(gps.receipt, receipt)) return false;
  return !Number.isFinite(speed) || Math.abs(speed) * (receipt - gps.receipt) <= 4000;
}
const noVision = unavailable("no_vision"), noPose = unavailable("no_pose"), noTile = unavailable("no_tile");
const off = unavailable("off");
const fresh = (receipt, now) => Number.isFinite(receipt) && now >= receipt && now - receipt < maxAge;
const validPose = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.heading)
  && Math.abs(p.lat) < 90 && Math.abs(p.lon) <= 180 && p.heading >= 0 && p.heading < 360;

// Read decoder values directly. Generic road geometry also cleans invalid points
// and clamps confidence, which would conceal evidence needed for this fit.
export function cameraLanes(model, radarToCamera) {
  return Array.from({ length: 4 }, (_, i) => {
    const line = model?.laneLines?.[i];
    if (!Array.isArray(line?.x) || !Array.isArray(line?.y) || line.x.length !== line.y.length || line.x.length > 512) return null;
    return {
      x: Float32Array.from(line.x, x => Number.isFinite(x) ? x - radarToCamera : NaN),
      y: Float32Array.from(line.y, y => Number.isFinite(y) ? -y : NaN),
      prob: model.laneLineProbs?.[i],
    };
  });
}

function equalCamera(a, b) {
  return a.every((lane, i) => {
    const other = b[i];
    if (!lane || !other) return lane === other;
    return Object.is(lane.prob, other.prob) && lane.x.length === other.x.length
      && lane.x.every((x, j) => Object.is(x, other.x[j]) && Object.is(lane.y[j], other.y[j]));
  });
}

function withinErrorBudget(a, b, result) {
  if (a.lat === b.lat && a.lon === b.lon && a.heading === b.heading) return true;
  if (!result.matched) return false;
  const east = (b.lon - a.lon) * 111320 * Math.cos(b.lat * Math.PI / 180);
  const north = (b.lat - a.lat) * 111320;
  const turn = ((b.heading - a.heading + 540) % 360 - 180) * Math.PI / 180;
  return Math.hypot(east, north) + 30 * Math.abs(turn) + result.error <= 0.5;
}

export class HdOverlay {
  constructor(tiles = new TileStore()) {
    this.tiles = tiles;
    this.reset();
  }
  reset() {
    this.model = this.navFix = this.vehicleFix = this.gpsFix = this.last = null;
    this.navId = this.vehicleId = null;
  }
  // The comma's own GPS position belongs to the camera frame it arrived with, so
  // a newer position never blanks the lanes between two frames.
  observe(model, receipt, offset, gps, speed) {
    const id = model?.frameId;
    if (!Number.isInteger(id) || id < 0 || id > 0xffffffff || !Number.isFinite(receipt)) {
      this.model = this.last = null;
      return;
    }
    const lanes = cameraLanes(model, offset);
    if (id === this.model?.id) {
      // A duplicate cannot restart freshness or supply a contradictory fit.
      if (this.model.lanes && !equalCamera(lanes, this.model.lanes)) this.model.lanes = null;
      return;
    }
    this.model = { id, lanes, receipt };
    this.gpsFix = alignedGps(gps, receipt, speed) ? { ...gps } : null;
    this.last = null;
  }
  navigation(nav, receipt) {
    const v = nav?.vehicle;
    const pose = { lat: v?.latitude, lon: v?.longitude, heading: v?.headingDeg };
    if (!nav?.connected || !v?.present || v.headingValid === false || !validPose(pose)) {
      this.navFix = null;
      return;
    }
    const publication = nav.publishMonoTimeNanos;
    // Some older recordings omit publication time. Repetition of an identical
    // position and heading cannot extend such a fix indefinitely.
    const id = JSON.stringify([nav.sessionId, publication > 0 ? publication : [pose.lat, pose.lon, pose.heading]]);
    if (id !== this.navId) {
      this.navFix = { ...pose, receipt };
      this.navId = id;
    }
  }
  vehicle(data, receipt) {
    const bearing = data?.xPosAngle;
    const pose = { lat: data?.xPosLat, lon: data?.xPosLon, heading: bearing === 360 ? 0 : bearing };
    if (data?.connected === false || data?.positionHeadingValid === false || !Number.isFinite(receipt)
        || !validPose(pose) || Math.abs(pose.lat) >= 85 || (pose.lat === 0 && pose.lon === 0)) {
      this.vehicleFix = null;
      return;
    }
    // GRT service 5 has no fix timestamp. Other fields (including speed and
    // guidance) may change while xPos is frozen; only a changed pose renews it.
    const id = JSON.stringify([pose.lat, pose.lon, pose.heading]);
    if (id !== this.vehicleId) {
      this.vehicleId = id;
      this.vehicleFix = { ...pose, receipt };
    }
  }
  sample(active, now, passage, laneHint) {
    if (!active) return off;
    const model = this.model;
    if (!model?.lanes || !fresh(model.receipt, now)) return noVision;
    if (passage?.held || passage?.recovering) return noPose;
    let pose, source;
    if (passage?.estimated) {
      if (!passage.confirmedInside || !Number.isFinite(passage.lossStart) || model.receipt <= passage.lossStart || !validPose(passage)) return noPose;
      pose = passage;
      source = "passage";
    } else {
      const aligned = fix => fix && fresh(fix.receipt, now) && Math.abs(model.receipt - fix.receipt) < maxAge;
      if (aligned(this.navFix)) {
        pose = this.navFix; source = "carrotNavi";
      } else if (aligned(this.vehicleFix)) {
        pose = this.vehicleFix; source = "carrotMan";
      } else if (aligned(this.gpsFix)) {
        pose = this.gpsFix; source = "gps";
      } else return noPose;
    }

    const tile = this.tiles.at(pose.lat, pose.lon, now);
    if (!tile) return noTile;
    const hint = laneHint?.confidence >= laneMatchConfidence && laneHint.current_lane
      ? laneHint.total_lanes * 100 + laneHint.current_lane : null;
    if (this.last) {
      if (source !== this.last.source || tile !== this.last.tile || !withinErrorBudget(this.last.pose, pose, this.last.result)) return noVision;
      if (this.last.result.resolvedByLane && this.last.hint !== hint) return unavailable("ambiguous");
      if (this.last.result.status !== "ambiguous" || this.last.hint === hint) return this.last.result;
    }
    const result = fitHdLanes(tile, pose, model.lanes, laneHint);
    this.last = { tile, source, hint, pose: { lat: pose.lat, lon: pose.lon, heading: pose.heading }, result };
    return result;
  }
}
