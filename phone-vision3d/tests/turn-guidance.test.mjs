import test from 'node:test';
import assert from 'node:assert/strict';
import { readManeuver, turnProgress } from '../www/assets/route-guidance.js';

const relay = { xDistToTurn: 140, xTurnInfo: 4 };
const native = {
  connected: true,
  navigationStatus: { guidanceActive: true, offRoute: false },
  guidanceCurrent: { present: true, turnType: 112, distanceM: 130, mainText: '좌회전' },
};

test('native and relay maneuvers use their own code tables', () => {
  assert.deepEqual(readManeuver(native, 300, relay, 0), {
    code: 1, distM: 130, age: 300, text: '좌회전', source: 'native',
  });
  assert.equal(readManeuver(native, 1500, relay, 0).code, 4);
  assert.equal(readManeuver(null, Infinity, { ...relay, xTurnInfo: 0 }, 0), null);
  assert.equal(readManeuver(null, Infinity, relay, 1500), null);
});

test('a fresh cancel, off-route update, or cleared turn hides guidance', () => {
  for (const nav of [
    { ...native, navigationStatus: { guidanceActive: false } },
    { ...native, navigationStatus: { guidanceActive: true, offRoute: true } },
    { ...native, guidanceCurrent: { ...native.guidanceCurrent, distanceM: 0 } },
  ]) assert.equal(readManeuver(nav, 0, relay, 0), null);
});

test('the distance bar appears at 300 m and fills through the maneuver', () => {
  assert.equal(turnProgress(301), null);
  assert.equal(turnProgress(300), 0);
  assert.equal(turnProgress(150), 150);
  assert.equal(turnProgress(0), 300);
  assert.equal(turnProgress(-1), null);
  assert.equal(turnProgress(null), null);
});
