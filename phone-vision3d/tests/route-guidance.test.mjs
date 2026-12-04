import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRoute, readRelayRoute } from '../www/assets/route-guidance.js';

// Synthetic northbound approach onto an eastbound road, serialized exactly as carrot_serv.py.
const rightTurn = '0.00,0.00,0.00;10.00,0.00,10.00;20.00,0.00,20.00;20.00,10.00,30.00';
const path = readRelayRoute(rightTurn);

test('relay route coordinates are metres with source right mapped to scene left-negative', () => {
  assert.deepEqual(path.map(p => [p.xf, p.yl || 0]), [[0, 0], [10, 0], [20, 0], [20, -10]]);
  assert.equal(readRelayRoute(rightTurn.replaceAll(',10.00,30.00', ',-10.00,30.00')).at(-1).yl, 10);
});

test('rejects partial, malformed, geographic and physically inconsistent routes', () => {
  for (const text of ['', '35.10,127.10,0.00;35.11,127.11,10.00', '0.00,0.00,0.00;30.00,0.00,10.00',
    '0.00,0.00,0.00;2.00,0.00,30.00', rightTurn + ';broken', rightTurn.repeat(400)]) {
    assert.equal(readRelayRoute(text), null);
  }
});

test('native route preference, relay expiry and explicit stop or recalculation', () => {
  const relayOnly = { relay: path, relayAge: 100, navAge: Infinity };
  assert.deepEqual(chooseRoute(relayOnly), { path, age: 100, fromRelay: true });
  assert.equal(chooseRoute({ ...relayOnly, relayAge: 1500 }), null);
  const native = { ...relayOnly, navAge: 20, nav: { connected: true, navigationStatus: { guidanceActive: true } }, routed: {} };
  assert.equal(chooseRoute(native).fromRelay, false);
  assert.equal(chooseRoute({ ...native, routed: null }).fromRelay, true);
  for (const state of [{ offRoute: true }, { guidanceActive: false }]) {
    assert.equal(chooseRoute({ ...native, nav: { connected: true, navigationStatus: state } }), null);
  }
});
