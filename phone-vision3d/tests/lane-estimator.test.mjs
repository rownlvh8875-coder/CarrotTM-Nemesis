import assert from 'node:assert/strict';
import test from 'node:test';
import { LaneEstimator, navigationLaneCount } from '../www/assets/lane-estimator.js';
import { RoadLaneStatus } from '../www/assets/road-lane-status.js';
import { LaneTrialDiagnostics } from '../www/assets/lane-trial-diagnostics.js';

// Geometry equivalents of the public NOA system tests. Coordinates are metres,
// left-positive, as produced by the phone's modelV2 adapter.
function road(left, right, options = {}) {
  const width = options.width ?? 3.5;
  const xf = Array.from({ length: 15 }, (_, i) => i * 4 - 2);
  const line = (lateral, prob = 0.96) => ({ xf, prob, std: 0.24,
    yl: xf.map(x => lateral + (options.curve ?? 0) * x * x) });
  return {
    lanes: [(options.leftNeighbor ?? (left > 0)) ? line(1.5 * width) : null, line(width / 2),
      line(-width / 2), (options.rightNeighbor ?? (right > 0)) ? line(-1.5 * width) : null],
    edges: [options.missingLeft ? null : line(options.leftEdge ?? (left + 0.5) * width + 0.15),
      options.missingRight ? null : line(-(options.rightEdge ?? (right + 0.5) * width + 0.15))],
  };
}
const radar = (xf, yl, vRel) => ({ xf, yl, vRel, radar: true });
const observe = (estimator, geometry, now, rest = {}) => estimator.observe({ geometry, now, speed: 25, ...rest });

test('second of four lanes shifts by one measured lane width after completion', () => {
  const estimator = new LaneEstimator();
  observe(estimator, road(1, 2, { leftEdge: 5.2, rightEdge: 8.8 }), 0);
  assert.equal(estimator.estimate(0).current_lane, 2);
  estimator.laneChange(2, 2, 25);
  estimator.laneChange(3, 2, 50);
  estimator.laneChange(0, 0, 75);
  const shiftedLeft = estimator.left;
  assert.ok(Math.abs(shiftedLeft - 8.7) < 1e-9);
  observe(estimator, road(2, 1, { leftEdge: 8.7, rightEdge: 5.3 }), 100);
  assert.deepEqual(estimator.estimate(100), { total_lanes: 4, current_lane: 3, confidence: 0.86 });
  const left = estimator.left;
  estimator.laneChange(2, 1, 125);
  estimator.laneChange(0, 0, 150);
  estimator.laneChange(0, 0, 175);
  assert.equal(estimator.left, left, 'cancellation and repeated off never shift the distances');
  estimator.laneChange(3, 1, 200);
  estimator.laneChange(0, 0, 500);
  assert.equal(estimator.left, left, 'stale finishing event cannot move the estimate');
});

test('fifteen consecutive unique candidate frames are required after EMA settles', () => {
  const estimator = new LaneEstimator();
  observe(estimator, road(1, 1), 0);
  const wider = road(1, 2);
  let now = 0;
  while (estimator.candidate !== 42 && now < 600) {
    now += 50;
    observe(estimator, wider, now);
  }
  assert.equal(estimator.candidate, 42);
  assert.equal(estimator.samples, 1);
  for (let i = 0; i < 20; i++) observe(estimator, wider, now);
  assert.equal(estimator.samples, 1);
  for (let i = 2; i <= 14; i++) observe(estimator, wider, now += 50);
  assert.equal(estimator.estimate(now).total_lanes, 3);
  assert.equal(estimator.mapPrior(now), null);
  observe(estimator, wider, now += 50);
  assert.equal(estimator.estimate(now).total_lanes, 4);
  assert.equal(estimator.mapPrior(now).current_lane, 2);
  observe(estimator, null, now += 50);
  assert.equal(estimator.estimate(now).total_lanes, 4);
  assert.ok(estimator.estimate(now).confidence < 0.5);
  assert.equal(estimator.mapPrior(now), null);
  assert.equal(estimator.estimate(now + 250).total_lanes, null);
});

test('sparse radar only supports adjacent geometry and excludes static and opposite vehicles', () => {
  const geometry = road(0, 0, { leftNeighbor: true, leftEdge: 1.8, rightEdge: 1.8 });
  const estimator = new LaneEstimator();
  observe(estimator, geometry, 0, { tracks: [radar(30, 3.45, -2), radar(40, -7, -40)] });
  assert.equal(estimator.estimate(0).current_lane, 2);
  assert.equal(estimator.estimate(0).total_lanes, 2);
  assert.ok(estimator.estimate(0).confidence < 0.8);
  estimator.reset();
  observe(estimator, geometry, 0, { speed: null, tracks: [radar(30, 3.45, 8)] });
  assert.equal(estimator.estimate(0).total_lanes, null, 'missing ego speed cannot make radar confirm a lane');
  const straight = road(0, 0, { leftEdge: 1.8, rightEdge: 1.8 });
  for (const [track, speed] of [[radar(20, 3.5, -2.5), 2.5], [radar(20, -7, -40), 25]]) {
    estimator.reset();
    observe(estimator, straight, 0, { tracks: [track], speed });
    assert.equal(estimator.estimate(0).total_lanes, 1);
  }
});

test('forward same-lane radar on a curve does not invent a lane, and a truck does not shorten a measured road', () => {
  const estimator = new LaneEstimator();
  observe(estimator, road(0, 0, { curve: 0.002 }), 0, { tracks: [radar(40, 3.2, 0)] });
  assert.equal(estimator.estimate(0).total_lanes, 1);
  estimator.reset();
  observe(estimator, road(1, 2, { leftEdge: 5.2, rightEdge: 8.8 }), 0);
  for (let i = 1; i <= 22; i++) observe(estimator, road(1, 2, { leftEdge: 5.2, rightEdge: 2.2 }),
    i * 50, { tracks: [radar(12, -3.2, -1)] });
  assert.equal(estimator.estimate(1100).total_lanes, 4);
  assert.ok(estimator.estimate(1100).confidence < 0.8);
});

test('nearby lane guidance complements one missing edge without becoming a map prior', () => {
  const group = { present: true, visible: true, distanceM: 35, count: 4, available: [0, 1] };
  const connected = { connected: true, navigationStatus: { guidanceActive: true }, laneAhead: [group] };
  assert.equal(navigationLaneCount(connected, 100, null, Infinity), 4);
  const relay = { activeCarrot: 2, laneCurrent: group };
  assert.equal(navigationLaneCount(null, Infinity, relay, 100), 4);
  assert.equal(navigationLaneCount(null, Infinity, { activeCarrot: 2, naviPaths: '1' }, 100), null);
  assert.equal(navigationLaneCount(connected, 1500, relay, 1500), null);
  assert.equal(navigationLaneCount({ ...connected, navigationStatus: { offRoute: true } }, 0, relay, 0), null);
  const estimator = new LaneEstimator();
  observe(estimator, road(1, 2, { missingRight: true }), 0, { guideCount: 4 });
  assert.equal(estimator.estimate(0).current_lane, 2);
  assert.equal(estimator.estimate(0).total_lanes, 4);
  assert.equal(estimator.mapPrior(0), null);
});

test('survey can refine weaker evidence without feeding back into the independent map prior', () => {
  const status = new RoadLaneStatus({ querySelector: () => ({}) });
  const map = { matched: true, laneInfo: { total_lanes: 4, current_lane: 3, leftBoundary: null } };
  observe(status.estimator, road(1, 2, { missingRight: true }), 0, { guideCount: 4 });
  status.display({ now: 0, driving: true, changing: false, guideCount: 4 }, map);
  assert.deepEqual(status.result, { total_lanes: 4, current_lane: 3, confidence: 0.94 });
  assert.equal(status.estimator.estimate(0).current_lane, 2);
  assert.equal(status.estimator.mapPrior(0), null);
  status.reset();
  observe(status.estimator, road(1, 2), 0);
  status.display({ now: 0, driving: true, changing: false, guideCount: null }, map);
  assert.deepEqual(status.result, { total_lanes: 4, current_lane: 2, confidence: 0.5 });
  assert.equal(status.estimate, null);
});

test('trial counts each displayed model update once and clears counts for a new source', () => {
  const trial = new LaneTrialDiagnostics(), live = {};
  const prior = { total_lanes: 4, current_lane: 2, confidence: 0.86 };
  trial.selectSource(live);
  trial.observe(0, prior, { status: 'ambiguous' });
  trial.observe(1, prior, { status: 'off' });
  trial.observe(1, prior, { status: 'ambiguous' });
  trial.observe(2, null, { status: 'ambiguous' });
  trial.observe(3, prior, { status: 'matched', resolvedByLane: true });
  trial.observe(4, null, { status: 'no_pose' });
  trial.observe(5, null, { status: 'mismatch' });
  trial.selectSource(live);
  assert.equal(trial.frames, 5);
  assert.equal(trial.trusted, 2);
  assert.match(trial.hdSummary(), /맞춤 1\/4 · 추정으로 해결 1 · 복수 후보 1 · 형상 불일치 1 · 위치 대기 1/);
  trial.selectSource({});
  assert.equal(trial.frames, 0);
  assert.equal(trial.hdSummary(), '');
});
