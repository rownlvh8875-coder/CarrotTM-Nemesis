import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compactDecoder } from '../www/assets/compact-decoder.js';

test('standalone and batched CVS1 records decode without executable code from the device', () => {
  const single = Uint8Array.from([67,86,83,49,4,0,1,0, 42,0,0,0]);
  const expected = {service:'peripheralState', sequence:1, decoded:{voltage:42}, byteLength:12};
  assert.deepEqual(compactDecoder.decodeFrames(single), [expected]);
  const batch = Uint8Array.from([67,86,66,49,1,0, 12,0,0,0, ...single]);
  assert.deepEqual(compactDecoder.decodeFrames(batch), [expected]);
  assert.throws(() => compactDecoder.decodeFrames(batch.slice(0,-1)), /truncated/);
});

test('carrotMan records from the older append-only schema retain navigation values', () => {
  const record = new Uint8Array(8 + 9*4);
  record.set([67,86,83,49,5,0,2,0]);
  const view = new DataView(record.buffer);
  view.setInt32(8+6*4, 2, true);
  view.setInt32(8+7*4, 150, true);
  const [{decoded}] = compactDecoder.decodeFrames(record);
  assert.equal(decoded.xTurnInfo,2);
  assert.equal(decoded.xDistToTurn,150);
  assert.equal(decoded.vehicleNaviJunctionType,undefined);
});

test('the phone release upgrades the prototype and displays its packaged version', async () => {
  const manifest = await readFile(new URL('../android/AndroidManifest.xml', import.meta.url), 'utf8');
  const source = await readFile(new URL('../www/assets/drive-app.js', import.meta.url), 'utf8');
  const versionCode = Number(/android:versionCode="(\d+)"/.exec(manifest)[1]);
  assert.ok(versionCode >= 23, 'the phone release must upgrade the versionCode 22 prototype');
  const version = /android:versionName="([^"]+)"/.exec(manifest)[1];
  assert.ok(source.includes('const appVersion = "' + version + '"'));
});
