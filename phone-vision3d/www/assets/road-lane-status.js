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
    if (total !== null && confidence >= 0.55) {
      this.estimate = { count: total, position: index };
      this.paint('편도 ' + total + '차로 추정', index ? '왼쪽에서 ' + index + '번째' : '');
    } else {
      this.estimate = null;
      this.paint(guideCount === null ? '' : '내비 안내 ' + guideCount + '차로', '');
    }
  }

  paint(total, position) {
    if (this.total.textContent !== total) this.total.textContent = total;
    if (this.position.textContent !== position) this.position.textContent = position;
    this.position.hidden = !position;
    this.element.hidden = !total;
  }
}
