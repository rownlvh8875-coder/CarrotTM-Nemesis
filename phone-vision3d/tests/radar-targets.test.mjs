import assert from "node:assert/strict";
import { compactDecoder } from "../www/assets/compact-decoder.js";
import test from "node:test";
import { roadsideStill, selectRadarTargets } from "../www/assets/radar-targets.mjs";

const config = {
  MAX_RANGE_M: 170, MODEL_LEAD_MIN_PROB: 0.5, NOISE: { sccTwinRangeM: 1.5, sccTwinSpeedMps: 1 },
};

function target(yRel, dPath, vLead, vRel, modelProb) {
  return { dRel: 30, yRel, dPath, vLead, vRel, modelProb, vLat: 0, status: true, radar: true, radarTrackId: 9 };
}

// Inputs and expectations from archive/nemesis radar-tests/RadarTargetsTest.java, roadsideStill().
const cases = [
  ["guardrail or pole while driving", 4, 4, 0.2, -22, 0, true],
  ["moving neighbour", 3.5, 3.5, 20, -2, 0, false],
  ["adjacent stopped queue while ego is stopped", 3.5, 3.5, 0, 0, 0, false],
  ["stopped car in ego lane", 0.3, 0.3, 0, -15, 0, false],
  ["stopped car in ego lane on a curve", 5, 0.4, 0, -15, 0, false],
  ["vision-confirmed stopped vehicle", 3.5, 3.5, 0, -15, 0.8, false],
  ["older layout without speed", 4, 4, NaN, -22, 0, false],
];

for (const [name, yRel, dPath, vLead, vRel, probability, exclude] of cases) {
  test(name, () => {
    const observation = target(yRel, dPath, vLead, vRel, probability);
    assert.equal(roadsideStill(observation), exclude);
    const { objects } = selectRadarTargets({ radarState: { leadsLeft: [observation] } }, config);
    assert.deepEqual(objects.map(object => object.id), exclude ? [] : ["r9"]);
  });
}

test("absolute lateral and ground speeds, strict boundaries and unknown values", () => {
  const still = target(-2, -2, -1.49, -3.01, 0.49);
  assert.equal(roadsideStill(still), true);
  for (const patch of [{ yRel: -1.8 }, { dPath: -1.8 }, { vLead: -1.5 }, { vLead: Infinity },
    { vRel: -3 }, { modelProb: 0.5 }, { vLead: null }, { vLead: undefined }]) {
    assert.equal(roadsideStill({ ...still, ...patch }), false);
  }
  assert.equal(roadsideStill({ ...still, dPath: NaN, modelProb: NaN }), true);
});

test("the primary lead and its measured SCC twin keep the phone's lead rank and position", () => {
  const side = target(4, 4, 0.2, -22, 0);
  const single = selectRadarTargets({ radarState: { leadOne: side, leadsLeft: [side] } }, config);
  assert.equal(single.lead.id, "r9");
  assert.deepEqual(single.objects.map(object => [object.id, object.lead]), [["r9", 1]]);

  const scc = { ...side, dRel: 30.15, yRel: 0, dPath: 0, radarTrackId: 0 };
  const twin = selectRadarTargets({ radarState: { leadOne: scc, leadsLeft: [side] } }, config);
  assert.deepEqual(twin, single);
});

test("a confirmed duplicate supplies the measured position regardless of list order", () => {
  const roadside = target(-4, -4, 0.2, -22, 0);
  const confirmed = { ...roadside, dRel: 31.5, modelProb: 0.5 };
  for (const leadsRight of [[roadside, confirmed], [confirmed, roadside]]) {
    const { objects } = selectRadarTargets({ radarState: { leadsRight } }, config);
    assert.deepEqual(objects.map(object => [object.id, object.xf, object.yl]), [["r9", 31.5, -4]]);
  }
});

test("optional live tracks cannot restore a rejected track by ID, position or SCC twin", () => {
  const side = target(4, 4, 0.2, -22, 0);
  const point = { dRel: 32.2, yRel: 4, vRel: -22, radarSource: "front", measured: true };
  const liveTracks = { points: [
    { ...point, trackId: 9, dRel: 60 },
    { ...point, trackId: 10 },
    { ...point, trackId: 0, yRel: 0, radarSource: "scc" },
    { ...point, trackId: 11, dRel: 77, radarSource: "corner235" },
  ] };
  const result = selectRadarTargets({ radarState: { leadLeft: side }, liveTracks, tracksAgeS: 0.1 }, config);
  assert.deepEqual(result.objects.map(object => [object.id, object.source, object.measured]), [["r11", "corner", true]]);
  assert.equal(result.lead, null);
});

test("an older layout with an absent vLead field keeps its original fallback speed", () => {
  const side = target(4, 4, undefined, -22, 0);
  delete side.vLead;
  const { objects, lead } = selectRadarTargets({ radarState: { leadOne: side }, vEgo: 22 }, config);
  assert.equal(objects[0].id, "r9");
  assert.equal(lead.vLead, 0);
});

// CarrotPilot service 13 lead-only fixture from the same Java test. Inject
// one side observation in its existing 63-byte leadRight slot, then decode
// with the phone APK's compact decoder before exercising the normal selector.
const leadOnlyHex =
  "435653310d0003000000f041cdcc4c3e000080bf000000000000204100000000cdcc4c3e9a99993e00002041"
  + "0000000000010000c03f6666663f0105000000000000000000803f0000000000000000000080bf0000000000"
  + "00204100000000000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000"
  + "803f0000000000000000000080bf000000000000204100000000000000009a99993e00002041000000000000"
  + "0000c03f6666663f00ffffffff000000000000803f0000000000000000000080bf0000000000002041000000"
  + "00000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000803f00000000"
  + "0000";

test("phone compact decoder feeds the roadside rule and preserves the primary lead", () => {
  const packet = Buffer.from(leadOnlyHex, "hex");
  const right = 8 + 2 * 63;
  packet.copy(packet, right, 8, 8 + 63);
  packet.writeFloatLE(-4, right + 4);      // yRel
  packet.writeFloatLE(-22, right + 8);     // vRel
  packet.writeFloatLE(0.2, right + 16);    // vLead
  packet.writeFloatLE(-4, right + 24);     // dPath
  packet.writeFloatLE(0, right + 46);      // modelProb
  packet.writeInt32LE(99, right + 51);     // radarTrackId
  const select = () => {
    const frame = compactDecoder.decodeFrame(packet);
    assert.equal(frame.service, "radarState");
    return selectRadarTargets({ radarState: frame.decoded }, config);
  };
  const first = select();
  assert.deepEqual(first.objects.map(object => object.id), ["r5"]);
  assert.equal(first.lead.distM, 30);
  packet.writeFloatLE(0.4, right + 24);
  const curved = select();
  assert.deepEqual(curved.objects.map(object => object.id), ["r5", "r99"]);
  assert.deepEqual(curved.lead, first.lead);
});

test("an actual centred radar return keeps its lane beside a car with the same speed and range", () => {
  const center = { ...target(0, 0, 20, -2, 0.9), radarTrackId: 15 };
  const side = target(3.6, 3.6, 20, -2, 0.4);
  const { objects, lead } = selectRadarTargets({ radarState: { leadOne: center, leadLeft: side } }, config);
  assert.equal(lead.yl, 0);
  assert.equal(lead.id, "r15");
  assert.deepEqual(objects.map(o => o.id), ["r15", "r9"]);
});

test("a centred SCC copy is not assigned arbitrarily to one of two adjacent lanes", () => {
  const scc = { ...target(0, 0, 20, -2, 0), radarTrackId: 0 };
  const left = target(3.5, 3.5, 20, -2, 0.4);
  const right = { ...left, yRel: -3.5, dPath: -3.5, radarTrackId: 10 };
  for (const leadsCenter of [[left, right], [right, left]]) {
    const { objects, lead } = selectRadarTargets({ radarState: { leadOne: scc, leadsCenter } }, config);
    assert.equal(lead.id, "r0");
    assert.equal(lead.yl, 0);
    assert.equal(objects.length, 3);
  }
});

test("predicted, stale and duplicated raw returns do not become new cars or displace the SCC lead", () => {
  const scc = { ...target(0, 0, 20, -2, 0), radarTrackId: 0 };
  const raw = { trackId: 7, dRel: 28, yRel: 3, vRel: -2, measured: true };
  const liveTracks = { points: [
    { ...raw, measured: false, dRel: 30, trackId: 6 },
    { ...raw, vRel: NaN, dRel: 30, trackId: 8 },
    raw, { ...raw, dRel: 50 }, { ...raw, trackId: 9 },
  ] };
  const result = selectRadarTargets({ radarState: { leadOne: scc }, liveTracks, tracksAgeS: 0.1 }, config);
  assert.equal(result.lead.id, "r0");
  assert.deepEqual(result.objects.map(o => o.id), ["r0", "r7"]);
  assert.equal(result.objects[1].rawAgeMs, 100);
  for (const tracksAgeS of [-0.01, NaN, 0.3, Infinity]) {
    assert.deepEqual(selectRadarTargets({ liveTracks, tracksAgeS }, config).objects, []);
  }
});

test("a distant duplicate cannot lend vision confirmation to a stray echo", () => {
  const echo = target(3.5, 3.5, 3, 0, 0);
  const distant = { ...echo, dRel: 91, modelProb: 0.94 };
  const { objects } = selectRadarTargets({ radarState: { leadsLeft: [echo, distant] } }, config);
  assert.equal(objects.length, 1);
  assert.equal(objects[0].vision, false);
  assert.equal(objects[0].vLead, 3);
});
