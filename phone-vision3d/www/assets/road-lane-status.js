import { LaneEstimator, laneMatchConfidence } from './lane-estimator.js';

function fuseMap(camera, map) {
  if (!map?.current_lane) return camera;
  if (map.total_lanes === null && camera.confidence < 0.55) return camera;
  const total = map.total_lanes ?? camera.total_lanes;
  if (!(total >= map.current_lane && total <= 6)) return camera;
  // A conflict between strong vision and a surveyed number stays visible as
  // uncertainty. The map result never feeds back into the alias decision.
  if (camera.confidence >= laneMatchConfidence && (camera.total_lanes !== total
      || camera.current_lane && camera.current_lane !== map.current_lane)) {
    return { ...camera, confidence: 0.5 };
  }
  return { total_lanes: total, current_lane: map.current_lane,
    confidence: map.total_lanes ? 0.94 : Math.max(camera.confidence, map.leftBoundary ? 0.76 : 0.73) };
}

const showAfterMs = 1500, keepMs = 3000;

export class RoadLaneStatus {
  constructor(element) {
    this.element = element;
    this.total = element.querySelector('[data-lane-total]');
    this.position = element.querySelector('[data-lane-position]');
    this.estimator = new LaneEstimator();
    this.reset();
  }

  reset() {
    this.estimator.reset();
    this.estimate = null;
    this.result = null;
    this.diagnostics = '';
    this.clearSteady();
    this.paint('', '');
  }

  display({ now, driving, changing, guideCount }, map) {
    if (!driving) {
      this.reset();
      return;
    }
    const camera = this.estimator.estimate(now, changing);
    const value = changing ? camera : fuseMap(camera, map?.matched ? map.laneInfo : null);
    this.result = value;
    const { total_lanes: total, current_lane: index, confidence } = value;
    this.diagnostics = '추정 차로 ' + (index ?? '–') + '/' + (total ?? '–')
      + ' · 신뢰도 ' + Math.round(confidence * 100) + '%'
      + (value !== camera && confidence >= 0.55 ? ' · 정밀지도' : '');
    const seen = total !== null && confidence >= 0.55 ? { count: total, position: index } : null;
    this.estimate = seen;
    const shown = this.steady(seen, now, changing);
    if (shown) this.paint('편도 ' + shown.count + '차로 추정', shown.position ? '왼쪽에서 ' + shown.position + '번째' : '');
    else this.paint(guideCount === null ? '' : '내비 안내 ' + guideCount + '차로', '');
  }

  // Lane marks fade in and out many times a minute. Show a count once it has
  // been the same for a while, and keep it through short gaps.
  steady(seen, now, changing) {
    if (!Number.isFinite(now) || now < this.steadyAt || now - this.steadyAt > 5000) this.clearSteady();
    this.steadyAt = now;
    const key = value => value.count * 10 + (value.position ?? 0);
    if (seen) {
      if (!this.candidate || key(this.candidate) !== key(seen)) {
        this.candidateSince = now;
        this.candidate = seen;
      }
      this.candidateAt = now;
      if (now - this.candidateSince >= showAfterMs) this.held = seen;
      if (this.held && key(this.held) === key(seen)) this.heldAt = now;
    } else if (this.candidate && now - this.candidateAt > 400) this.candidate = null;
    // After a lane change the old position is wrong at once.
    if (this.held && (changing && this.held.position || now - this.heldAt > keepMs)) this.held = null;
    return this.held;
  }

  clearSteady() {
    this.candidate = this.held = null;
    this.candidateAt = this.candidateSince = this.heldAt = this.steadyAt = -Infinity;
  }

  paint(total, position) {
    if (this.total.textContent !== total) this.total.textContent = total;
    if (this.position.textContent !== position) this.position.textContent = position;
    this.position.hidden = !position;
    this.element.hidden = !total;
  }
}
