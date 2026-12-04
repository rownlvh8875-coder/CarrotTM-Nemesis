const crossSections = [6, 12, 20, 28];
const laneWidth = { min: 2.65, max: 4.35 };
const edgeStdLimit = 0.85;
const minLineProbability = 0.63;
const confirmMs = 450;
const maxSampleGapMs = 275;
const maxModelAgeMs = 250;
const adjacentLaneFit = { min: 0.76, max: 1.27 };
const roadMargin = { min: -0.25, max: 1.25 };

function lateralAt(line, distance) {
  const x = line?.xf;
  const y = line?.yl;
  if (!x || !y || x.length !== y.length || x.length < 2 ||
      distance < x[0] || distance > x.at(-1)) return null;
  for (let i = 1; i < x.length; i++) {
    if (distance > x[i]) continue;
    const step = x[i] - x[i - 1];
    if (!(step > 0) || !Number.isFinite(y[i]) || !Number.isFinite(y[i - 1])) return null;
    return y[i - 1] + (y[i] - y[i - 1]) * (distance - x[i - 1]) / step;
  }
  return null;
}

function visibleLine(line) {
  return Number.isFinite(line?.prob) && line.prob >= minLineProbability ? line : null;
}

function reliableEdge(line) {
  return Number.isFinite(line?.std) && line.std >= 0 && line.std <= edgeStdLimit ? line : null;
}

function sideCount(edgeGap, dividerGap, width) {
  if (edgeGap < roadMargin.min) return null;

  // Count an adjacent lane only when the camera also sees its outer divider.
  // Once that divider is visible, the remaining width gives an estimate of farther lanes.
  const hasDivider = dividerGap !== null && dividerGap <= edgeGap + 0.25;
  if (!hasDivider) return edgeGap <= roadMargin.max ? 0 : null;

  const ratio = dividerGap / width;
  if (ratio < adjacentLaneFit.min || ratio > adjacentLaneFit.max) return null;
  const sideWidth = (width + dividerGap) / 2;
  for (let lanes = 1; lanes <= 3; lanes++) {
    const margin = edgeGap - dividerGap - (lanes - 1) * sideWidth;
    if (margin >= roadMargin.min && margin <= roadMargin.max) return lanes;
  }
  return null;
}

function oncomingInRoad(traffic, leftEdge, rightEdge) {
  return traffic.some(({xf, yl, vAbs}) => {
    if (xf < 4 || xf > 65 || !(vAbs < -3) || !Number.isFinite(yl)) return false;
    const left = lateralAt(leftEdge, xf);
    const right = lateralAt(rightEdge, xf);
    return left !== null && right !== null && yl > right + 0.35 && yl < left - 0.35;
  });
}

export function estimateRoadLanes(geo) {
  const left = visibleLine(geo?.lanes?.[1]);
  const right = visibleLine(geo?.lanes?.[2]);
  const outerLeft = visibleLine(geo?.lanes?.[0]);
  const outerRight = visibleLine(geo?.lanes?.[3]);
  const leftEdge = reliableEdge(geo?.edges?.[0]);
  const rightEdge = reliableEdge(geo?.edges?.[1]);
  if (!left || !right || !leftEdge || !rightEdge) return null;

  let counts = null;
  let narrowest = Infinity;
  let widest = 0;
  for (const distance of crossSections) {
    const leftY = lateralAt(left, distance);
    const rightY = lateralAt(right, distance);
    const leftEdgeY = lateralAt(leftEdge, distance);
    const rightEdgeY = lateralAt(rightEdge, distance);
    const leftBefore = lateralAt(left, distance - 2);
    const leftAfter = lateralAt(left, distance + 2);
    const rightBefore = lateralAt(right, distance - 2);
    const rightAfter = lateralAt(right, distance + 2);
    if ([leftY, rightY, leftEdgeY, rightEdgeY, leftBefore, leftAfter,
         rightBefore, rightAfter].some(y => y === null)) return null;

    const slope = (leftAfter + rightAfter - leftBefore - rightBefore) / 8;
    if (Math.abs(slope) > 0.65) return null;
    const normalScale = 1 / Math.hypot(1, slope);
    const width = (leftY - rightY) * normalScale;
    if (width < laneWidth.min || width > laneWidth.max) return null;
    narrowest = Math.min(narrowest, width);
    widest = Math.max(widest, width);

    const leftDividerY = lateralAt(outerLeft, distance);
    const rightDividerY = lateralAt(outerRight, distance);
    const leftExtra = sideCount((leftEdgeY - leftY) * normalScale,
      leftDividerY === null ? null : (leftDividerY - leftY) * normalScale, width);
    const rightExtra = sideCount((rightY - rightEdgeY) * normalScale,
      rightDividerY === null ? null : (rightY - rightDividerY) * normalScale, width);
    if (leftExtra === null || rightExtra === null) return null;
    if (counts && (counts.left !== leftExtra || counts.right !== rightExtra)) return null;
    counts = { left: leftExtra, right: rightExtra };
  }
  if (widest - narrowest > 0.45) return null;

  const nearLeft = lateralAt(left, 0.5);
  const nearRight = lateralAt(right, 0.5);
  const clearOfLaneLines = nearLeft !== null && nearRight !== null &&
    nearLeft > 0.42 && nearRight < -0.42;
  return {
    count: counts.left + counts.right + 1,
    position: clearOfLaneLines ? counts.left + 1 : null,
  };
}

export function navigationLaneCount(nav, ageMs) {
  const status = nav?.navigationStatus;
  const lane = nav?.laneCurrent;
  if (!(ageMs >= 0 && ageMs < 1500) || !nav?.connected || !status?.guidanceActive ||
      status.offRoute || !lane?.present || !lane.visible ||
      !(lane.distanceM > 0 && lane.distanceM <= 40) ||
      !Number.isInteger(lane.count) || lane.count < 2 || lane.count > 10) return null;
  return lane.count;
}

function confirm(previous, value, at) {
  if (value === null) return null;
  if (previous?.value === value && at >= previous.last && at - previous.last <= maxSampleGapMs) {
    return { value, since: previous.since, last: at,
      samples: previous.samples + Number(at > previous.last) };
  }
  return { value, since: at, last: at, samples: 1 };
}

function confirmed(state) {
  return state && state.samples >= 4 && state.last - state.since >= confirmMs ? state.value : null;
}

export class RoadLaneStatus {
  constructor(element) {
    this.element = element;
    this.total = element.querySelector('[data-lane-total]');
    this.position = element.querySelector('[data-lane-position]');
    this.reset();
  }

  clearCandidates() {
    this.totalCandidate = null;
    this.positionCandidate = null;
  }

  reset() {
    this.clearCandidates();
    this.lastModelAt = -Infinity;
    this.edges = null;
    this.estimate = null;
    this.paint('', '');
  }

  observe(geo, modelAt, changingLanes) {
    this.lastModelAt = modelAt;
    this.edges = geo?.edges;
    const estimate = estimateRoadLanes(geo);
    this.totalCandidate = confirm(this.totalCandidate, estimate?.count ?? null, modelAt);
    this.positionCandidate = confirm(this.positionCandidate,
      changingLanes || estimate?.position == null ? null : estimate.count + '/' + estimate.position, modelAt);
  }

  update({ traffic, changingLanes, now, driving, nav, navAge }) {
    if (!driving) {
      this.reset();
      return;
    }

    if (now - this.lastModelAt > maxModelAgeMs ||
        oncomingInRoad(traffic, this.edges?.[0], this.edges?.[1])) this.clearCandidates();
    if (changingLanes) this.positionCandidate = null;

    const total = confirmed(this.totalCandidate);
    const position = confirmed(this.positionCandidate);
    const guideCount = navigationLaneCount(nav, navAge);
    if (total !== null) {
      const index = position?.startsWith(total + '/') ? position.split('/')[1] : null;
      this.estimate = { count: total, position: index ? Number(index) : null };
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
