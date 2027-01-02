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

// Painted arrows, only where the map lists them for exactly the lanes seen here.
const arrowPaths = { through: 'M8 17V3M5 6l3-3 3 3', left: 'M9 17v-6q0-3-3-3H3M5.500 5.500L3 8l2.500 2.500',
  right: 'M7 17v-6q0-3 3-3h3M10.500 5.500L13 8l-2.500 2.500', reverse: 'M11 17V7q0-3-3-3T5 7v5M2.500 9.500L5 12l2.500-2.500' };
function arrowIcon(kinds) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 16 19');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', kinds.map(kind => arrowPaths[kind]).join(''));
  icon.append(path);
  return icon;
}

const showAfterMs = 1500, keepMs = 3000;
// Below this one road edge was only estimated: the count is shown, the own lane is not.
const positionConfidence = 0.7;

export class RoadLaneStatus {
  constructor(element) {
    this.element = element;
    this.total = element.querySelector('[data-lane-total]');
    this.position = element.querySelector('[data-lane-position]');
    this.bars = element.querySelector('[data-lane-bars]');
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

  display({ now, driving, changing, guideCount, demo = null, arrows = null, bus = null }, map) {
    this.bus = bus;
    this.arrows = arrows;
    if (!driving) {
      this.reset();
      return null;
    }
    if(demo){
      this.arrows=demo.arrows;
      this.bus=null;
      this.paint(demo.position+'차로','편도 3차로',{position:demo.position,count:3});
      return null;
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
    const sure = seen && confidence >= positionConfidence ? seen : seen && { ...seen, position: null };
    // A manoeuvre or a strong camera/map disagreement invalidates prior
    // evidence. Ordinary missing samples still receive the short hold.
    const invalid = changing || (value !== camera && !seen);
    if (invalid) this.clearSteady();
    const shown = invalid ? null : this.steady(sure, now);
    if (shown?.position) this.paint(shown.position + '차로', '편도 ' + shown.count + '차로', shown);
    else if (shown) this.paint('편도 ' + shown.count + '차로', '', shown);
    else this.paint(guideCount === null ? '' : '내비 안내 ' + guideCount + '차로', '');
    // Only a usable map may replace the camera stripes in the 3D scene.
    return invalid ? null : map;
  }

  // Lane marks fade in and out many times a minute. Show a count once it has
  // been the same for a while, and keep it through short gaps.
  steady(seen, now) {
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
    if (this.held && now - this.heldAt > keepMs) this.held = null;
    return this.held;
  }

  clearSteady() {
    this.candidate = this.held = null;
    this.candidateAt = this.candidateSince = this.heldAt = this.steadyAt = -Infinity;
  }

  paint(total, position, lanes = null) {
    const arrows = lanes && this.arrows?.length === lanes.count ? this.arrows : null;
    const bus = lanes && this.bus?.length === lanes.count ? this.bus : null;
    const key = lanes ? (bus?.join('') || '') + ':' + lanes.count + '/' + (lanes.position ?? 0) + (arrows ? '/' + arrows.join('|') : '') : '';
    if (this.bars?.replaceChildren && this.key !== key) {
      this.key = key;
      this.bars.replaceChildren(...Array.from({ length: lanes?.count ?? 0 }, (_, i) => {
        const bar = document.createElement('i');
        bar.classList.toggle('on', i + 1 === lanes.position);
        if (bus?.[i]) {
          bar.classList.add('bus');
          bar.setAttribute('aria-label','지도상 버스 지정 차로');
          bar.textContent='B';
        } else if (arrows) {
          bar.classList.add('arrow');
          bar.append(arrowIcon(arrows[i]));
        }
        return bar;
      }));
    }
    if (this.total.textContent !== total) this.total.textContent = total;
    if (this.position.textContent !== position) this.position.textContent = position;
    if (this.position.hidden !== !position) this.position.hidden = !position;
    if (this.element.hidden !== !total) this.element.hidden = !total;
  }
}
