import test from 'node:test';
import assert from 'node:assert/strict';
import { allowsNavigationSpeech, NavigationVoice, speedAdvice } from '../www/assets/navigation-voice.js';

test('camera approach overrides a road limit only in 1–300 m', () => {
  const speed = { roadLimitValid: true, roadLimitKph: 60, sdiPresent: true,
    sdiType: 1, sdiDistanceM: 800, sdiSpeedLimitKph: 30 };
  const get = distance => speedAdvice({ connected: true, speed: { ...speed, sdiDistanceM: distance } }, 0, null, 0);
  for (const m of [0, 301, 800]) assert.deepEqual(get(m), { camera: null, limit: 60 });
  assert.equal(get(300).limit, 30);
  assert.equal(get(1).camera.distance, 1);
  const relay = { nRoadLimitSpeed: 60, xSpdType: 1, xSpdDist: 250, xSpdLimit: 29 };
  assert.equal(speedAdvice(null, Infinity, relay, 0).limit, 60);
  assert.deepEqual(speedAdvice(null, Infinity, relay, 1500), { camera: null, limit: null });
});

test('verified active section limit, even beyond 300 m; suspended sections do not override', () => {
  const speed = { roadLimitValid: true, roadLimitKph: 80, sectionPresent: true,
    sectionActive: true, sectionRemainingDistanceM: 900, sectionSpeedLimitKph: 60 };
  const get = flags => speedAdvice({ connected: true, speed: { ...speed, ...flags } }, 0, null, 0);
  assert.deepEqual(get(), { camera: { key: 'section', section: true }, limit: 60 });
  assert.equal(get({ sectionSuspended: true }).limit, 80);
  assert.equal(get({ sectionOffRoute: true }).camera, null);
});

test('500 m, 150 m and imminent turn stages play once across packet changes', () => {
  const voice = new NavigationVoice();
  const at = (now, turnM, source) => voice.update({ now, maneuver: { code: 1, source }, turnM });
  assert.equal(at(0, 501), null);
  assert.match(at(500, 500, 'native'), /500미터 앞에서 좌회전/);
  assert.equal(at(5000, 400, 'relay'), null);
  assert.match(at(10000, 150), /150미터 앞에서 좌회전/);
  assert.match(at(20000, 15), /곧 좌회전/);
  assert.equal(at(25000, 0), null);
  assert.match(at(29000, 480), /480미터 앞에서 좌회전/);
});

test('camera announces once and overspeed needs a sustained crossing and recovery', () => {
  const voice = new NavigationVoice();
  const at = (now, speedKph, camera, limit = 60) => voice.update({ now, speedKph, limit, camera });
  assert.match(at(0, 59, { key: 'native:1', distance: 300 }), /단속 카메라/);
  assert.equal(at(4100, 61, { key: 'native:1', distance: 200 }), null);
  assert.equal(at(5000, 62), null);
  assert.match(at(6900, 63), /60킬로미터를 초과/);
  assert.equal(at(10000, 63, null, 0), null);
  assert.equal(at(13000, 63), null);
  assert.equal(at(15000, 59), null);
  assert.equal(at(18000, 63), null);
  assert.match(at(20000, 64), /초과/);
});


test('near turn wins over camera while camera wins over 500 m turn and overspeed', () => {
  const voice = new NavigationVoice();
  const camera = { key: 'native:1', distance: 200 };
  const guidance = { maneuver: { code: 2 }, camera, speedKph: 85, limit: 60 };
  assert.match(voice.update({ ...guidance, now: 0, turnM: 450 }), /단속 카메라/);
  assert.match(voice.update({ ...guidance, now: 3100, turnM: 390 }), /우회전/);
  voice.reset();
  assert.match(voice.update({ ...guidance, now: 0, turnM: 145 }), /우회전/);
  assert.match(voice.update({ ...guidance, now: 3100, turnM: 60 }), /단속 카메라/);
  assert.match(voice.update({ ...guidance, now: 6200, turnM: 8 }), /곧 우회전/);
  assert.match(voice.update({ ...guidance, now: 9400, turnM: 0 }), /속도를 초과|킬로미터를 초과/);
});

test('a busy speaker does not mark the next cue as announced', () => {
  const voice = new NavigationVoice();
  const guidance = { maneuver: { code: 1 }, turnM: 18 };
  assert.equal(voice.update({ ...guidance, now: 0 }, () => false), null);
  assert.match(voice.update({ ...guidance, now: 200 }, () => true), /곧 좌회전/);
  assert.equal(voice.update({ ...guidance, now: 5000 }, () => assert.fail('duplicate speech')), null);
});

test('small-window speech requires a separate opt-in, enabled voice and audible volume', () => {
  assert.ok(allowsNavigationSpeech(true, 70, false, undefined));
  assert.equal(allowsNavigationSpeech(true, 70, true, undefined), false);
  assert.equal(allowsNavigationSpeech(true, 70, true, false), false);
  assert.ok(allowsNavigationSpeech(true, 70, true, true));
  assert.equal(allowsNavigationSpeech(false, 70, true, true), false);
  assert.equal(allowsNavigationSpeech(true, 0, true, true), false);
});
