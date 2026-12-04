import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRoute, readRelayRoute, RelayRouteDiagnostics } from '../www/assets/route-guidance.js';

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


test('route diagnostics distinguish no route, malformed data, receipt and one expiry per gap', () => {
  const diagnostics = new RelayRouteDiagnostics();
  assert.match(diagnostics.summary(), /대기 중/);
  diagnostics.receive('', false, 0);
  diagnostics.receive('wrong axes', false, 100);
  diagnostics.receive(rightTurn, true, 200);
  diagnostics.receive(rightTurn, true, 300);
  diagnostics.advance(1799);
  assert.equal(diagnostics.expired, 0);
  diagnostics.advance(1800);
  diagnostics.advance(2600);
  assert.match(diagnostics.summary(), /수신 만료 · 정상 2 · 빈 값 1 · 형식 불일치 1 · 만료 1/);
  diagnostics.receive(rightTurn, true, 2700);
  diagnostics.receive(null, false, 2750);
  diagnostics.advance(4500);
  assert.match(diagnostics.summary(), /빈 경로 · 정상 3 · 빈 값 2 · 형식 불일치 1 · 만료 1/);
  diagnostics.reset();
  assert.match(diagnostics.summary(), /대기 중 · 정상 0 · 빈 값 0 · 형식 불일치 0 · 만료 0/);
});
