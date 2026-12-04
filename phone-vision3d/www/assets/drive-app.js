import { startPhoneDiagnostics } from "./phone-diagnostics.js";
import { PhoneOrbitCamera } from './auto-camera.js';
import { HdOverlay } from "./hd-lanes/overlay.mjs";
import { HdPaint } from "./hd-lanes/paint.mjs";
import { compactDecoder } from './compact-decoder.js';
import { selectRadarTargets } from './radar-targets.mjs';
import {
  wr,
  U,
  ui,
  W,
  Di,
  q,
  ia,
  aa,
  J,
  pa,
  ma,
  ka,
  qa,
  Xa,
  eo,
  co,
  bo,
  Po,
  Vo,
  $o,
  _s,
  Ts,
  ec,
  ic,
  ac,
  Fc,
  Ic,
  bl,
  xl,
  Cl,
  Pl,
  Il,
  Su,
  Pu,
  Ru,
  zu,
  Vu,
  kd,
  ym,
  sh,
  fh,
} from "./three-runtime.js";
import { T_ } from "./wake-runtime.js";
import { PassageMotion, passageYawRate } from "./passage-layer.js";
import { SimulationMap } from "./simulation-map.js";
import { SceneryMapLayer, mapPose, mapPosition, connectScenerySettings } from "./map-scenery.js";
import { connectNetworkMaps } from "./map-network.js";
import { NavigationRoadScene, readNavigationRoad, readVehicleJunction } from "./navigation-road.js";
import { LaneDisplay, ModelFrameClock } from "./lane-display.js";
import { RoadLaneStatus } from "./road-lane-status.js";
import { VehiclePreview } from "./vehicle-preview.js";
(function () {
  if (document.documentElement.hasAttribute("data-car-projection")) return;
  let e = document.createElement(`link`).relList;
  if (e && e.supports && e.supports(`modulepreload`)) return;
  for (let e of document.querySelectorAll(`link[rel="modulepreload"]`)) n(e);
  new MutationObserver((e) => {
    for (let t of e)
      if (t.type === `childList`)
        for (let e of t.addedNodes) e.tagName === `LINK` && e.rel === `modulepreload` && n(e);
  }).observe(document, { childList: !0, subtree: !0 });
  function t(e) {
    let t = {};
    return (
      e.integrity && (t.integrity = e.integrity),
      e.referrerPolicy && (t.referrerPolicy = e.referrerPolicy),
      (t.credentials =
        e.crossOrigin === `use-credentials`
          ? `include`
          : e.crossOrigin === `anonymous`
            ? `omit`
            : `same-origin`),
      t
    );
  }
  function n(e) {
    if (e.ep) return;
    e.ep = !0;
    let n = t(e);
    fetch(e.href, n);
  }
})();
var l = [];
var u = l.length > 0;
var d = {
  RADAR_TO_CAMERA_M: 1.52,
  MODEL_LEAD_MIN_PROB: 0.5,
  DEFAULT_CAMERA_HEIGHT_M: 1.22,
  GROUND_LIFT_M: 0.02,
  USE_MODEL_Z: !1,
  SERVICES: [
    `carState`,
    `selfdriveState`,
    `modelV2`,
    `lateralPlan`,
    `radarState`,
    `carrotMan`,
    `liveCalibration`,
  ],
  TRACK_SERVICE: `liveTracks`,
  OPTIONAL_SERVICES: [
    `livePose`,
    `carrotNavi`,
    `deviceState`,
    `peripheralState`,
    `liveParameters`,
    `longitudinalPlan`,
  ],
  INTERVALS: {
    carState: 0.016,
    selfdriveState: 0.2,
    modelV2: 0.05,
    lateralPlan: 0.05,
    radarState: 0.05,
    liveTracks: 0.1,
    carrotMan: 0.1,
    liveCalibration: 0.25,
    carrotNavi: 0.5,
    deviceState: 0.5,
    peripheralState: 0.5,
    liveParameters: 0.25,
  },
  LIVE_PORT: 7e3,
  RECONNECT_DELAYS_MS: [1e3, 2e3, 4e3, 8e3],
  WS_CONNECT_TIMEOUT_MS: 6e3,
  WS_IDLE_TIMEOUT_MS: 6e4,
  HIDDEN_DISCONNECT_MS: 5e3,
  MODEL_STALE_MS: 500,
  STALL: { showMs: 3e3, silenceMs: 900, tries: 3, tryMs: 700 },
  RADAR_STALE_MS: 1e3,
  TRACKS_MAX_AGE_MS: 300,
  INTERP_DELAY_MS: 100,
  FADE_MS: 250,
  COAST_MS: 300,
  STATIONARY_ABS_SPEED: 1.5,
  MOVING_ABS_SPEED: 3,
  MOVING_CONFIRM: 3,
  NOISE: {
    default: `normal`,
    levels: {
      low: {
        confirmMs: 0,
        oncoming: !0,
        offRoadM: 1 / 0,
        maxOffsetM: 1 / 0,
        overlap: !1,
        rangeM: 1 / 0,
        settleMs: 0,
        lingerMs: 0,
      },
      normal: {
        confirmMs: 350,
        oncoming: !1,
        offRoadM: 1.2,
        maxOffsetM: 9.5,
        overlap: !0,
        rangeM: 110,
        settleMs: 400,
        lingerMs: 500,
      },
      high: {
        confirmMs: 800,
        oncoming: !1,
        offRoadM: 0.2,
        maxOffsetM: 5.6,
        overlap: !0,
        rangeM: 90,
        settleMs: 800,
        lingerMs: 700,
      },
    },
    overlapXM: 4.2,
    overlapYM: 1.4,
    overlapWideYM: 2.4,
    overlapWideMps: 0.8,
    overlapHoldMs: 600,
    edgeMaxStd: 1.5,
    hysteresisM: 0.5,
    rangeHysteresisM: 8,
    lingerMarginM: 1.5,
    confirmRangeM: 60,
    postMaxOffsetM: 12,
    sccTwinRangeM: 1.5,
    sccTwinSpeedMps: 1,
    oncomingFadeM: 22,
    behindM: -7,
    coastMaxM: 3,
    keepOut: { sideM: 1.9, lookS: 0.3 },
  },
  SHOW_STATIONARY: !1,
  ASSOC_GATE_X: 4,
  ASSOC_GATE_Y: 1.6,
  JUMP_RESET_M: 6,
  FILTER_ALPHA_X: 0.2,
  FILTER_ALPHA_Y: 0.03,
  FILTER_BETA_Y: 5e-4,
  FILTER_ALPHA_Y_FAST: 0.22,
  FILTER_BETA_Y_FAST: 0.027,
  CUSUM_SLACK: 0.7,
  CUSUM_LIMIT: 6,
  CUSUM_FLOOR_M: 0.3,
  CUSUM_FLOOR_PER_M: 0.004,
  CUSUM_FLOOR_LIMIT: 3,
  SPRING_OMEGA: 14,
  REF_MAX_M: 100,
  TURN_TAU_S: 0.6,
  TURN_MAX_DEG: 10,
  TURN_SPEED_MPS: [3, 8],
  GEO_SMOOTH: {
    enabled: !0,
    alphaNear: 0.15,
    alphaFar: 0.07,
    nearM: 15,
    farM: 80,
    jumpM: 1.5,
    jumpAtM: 7.7,
    gapMs: 500,
    minStepS: 0.045,
    maxStepS: 0.2,
    maxRateMps: 8,
    grid: Array.from({ length: 33 }, (e, t) => 192 * (t / 32) ** 2 - 1.52),
  },
  BLINK: { periodMs: 740, onMs: 400 },
  ROUTE: {
    staleMs: 3e3,
    snapM: 45,
    maxHeadingErrDeg: 75,
    stepM: 4,
    cornerM: 10,
    aheadM: 240,
    reserveM: 80,
    widthM: 2.2,
    opacity: 0.8,
    fadeFromM: 110,
    fadeToM: 180,
    fitFromM: 5,
    fitToM: 40,
    fitMaxDeg: 8,
    divergeM: 4.5,
    peelM: 40,
    minStartM: 6,
  },
  INTENT: {
    turn: {
      showM: 170,
      fadeInM: 25,
      goneM: 4,
      fadeOutM: 10,
      snapM: 40,
      gain: 0.4,
      maxAgeMs: 3e3,
      sizeM: [2.2, 7],
      sizePerM: 0.04,
      sizeFromM: 30,
      liftFrac: 1.6,
      rimFrac: 0.035,
      discFrac: 0.3,
      poleFrac: 0.035,
      opacity: 0.95,
    },
    laneChange: {
      fromM: 3,
      toM: 60,
      stepM: 3,
      laneM: 3.5,
      minLaneM: 2.6,
      maxLaneM: 4.3,
      atLineM: 0.5,
      easeS: 0.2,
      bandAlpha: 0.24,
      chevronAlpha: 0.75,
      chevronsAtM: [8, 15, 23],
      chevronWideM: 1.3,
      chevronLongM: 3.2,
    },
  },
  SCENERY: {
    seed: 20261123,
    periodM: 620,
    behindM: 26,
    aheadM: 185,
    oncomingMinM: 1.5,
    oncomingMemS: 90,
    treeGapM: [9, 26],
    treeBackM: [3.5, 8],
    coniferShare: 0.3,
    buildingGapM: [34, 78],
    buildingBackM: [16, 30],
    tallShare: 0.35,
    buildingMaxKph: 60,
    assumedExtraM: 7,
    clearAlongM: 7,
    clearAcrossM: 3.2,
    sideEaseS: 0.7,
    growS: 0.35,
    maxInstances: 72,
    default: `full`,
    shadow: { treeM: [5.6, 6.6], clearM: 0.3, strength: 1.3 },
  },
  SKY: { radiusM: 390, topDeg: 38, curve: 0.7 },
  ROAD_FLOW: {
    cellsM: [7, 19],
    laneM: 3.4,
    seamM: 12,
    seamWidthM: 0.14,
    fadeFromM: 60,
    fadeToM: 140,
    wrapCells: 64,
    grainM: 0.3,
    grainFine: 2.7,
    grainWrap: 1024,
    grainBlurS: 0.05,
  },
  KERB: { heightM: 0, vergeM: 2 },
  WHEEL: { spokes: 5, maxStepFrac: 0.3 },
  AUTO_THEME: {
    darkBelowDeg: -1,
    lightAboveDeg: 1,
    checkMs: 3e4,
    defaultLat: 36.5,
    defaultLon: 127.8,
  },
  FIND: { afterMs: 4e3, everyMs: 2e4, maxEveryMs: 12e4, timeoutMs: 9e3 },
  LAYOUT: { compactBelowPx: 520, miniBelowPx: 560, narrowBelowPx: 800, narrowCompactBelowPx: 640 },
  MAX_VEHICLES: 16,
  MAX_RANGE_M: 170,
  CAMERA: {
    back: 13,
    height: 4.2,
    lookAhead: 25,
    fov: 50,
    minHFov: 46,
    followLateral: 0.55,
    smoothing: 3,
  },
  SHOWCASE: {
    azimuthDeg: 148,
    side: -1,
    distBase: 1.2,
    distPerLength: 1.45,
    height: 1.55,
    targetY: 0.62,
    toDriveS: 1.9,
    toParkedS: 1.5,
    settleDriveMs: 150,
    settleParkMs: 700,
    settleReverseMs: 350,
    toReverseS: 1.2,
    freshMs: 1e3,
    holdMs: 4e3,
    movedMps: 0.5,
    sceneGoneAt: 0.7,
    sceneFullAt: 0.2,
    fillLight: 1.3,
    carsGoneAt: 0.3,
    carsFullAt: 0.08,
  },
  REVERSE: {
    height: 14.5,
    lookM: 3,
    backM: 3.5,
    guideM: 6,
    guideWidthM: 0.13,
    marginM: 0.06,
    tickM: [1, 2, 3],
    tickLenM: 0.5,
    segments: 28,
    steerRatio: 14,
    steerRatioMin: 8,
    steerRatioMax: 25,
    maxWheelDeg: 42,
    ratioMaxAgeMs: 5e3,
  },
  WEATHER: {
    url: `https://api.open-meteo.com/v1/forecast`,
    coordDecimals: 2,
    refreshMs: 9e5,
    retryMs: 12e4,
    maxAgeMs: 27e5,
    moveKm: 10,
    timeoutMs: 8e3,
  },
  STATUS: {
    battLowV: 11.8,
    battMinV: 6,
    battMaxV: 18,
    tempWarnC: 80,
    tempHotC: 96,
    freeLowPct: 7,
    maxAgeMs: 5e3,
  },
  LANE_WIDTH_M: 0.15,
  LANES: {
    minLaneM: 2.3,
    maxLaneM: 4.8,
    edgeGapM: 0.5,
    edgeMaxStd: 1.5,
    refNearM: 8,
    refFarM: 30,
    fadeS: 0.35,
  },
  CENTRE: {
    edgeGapM: 2.2,
    edgeBackM: 0.5,
    laneM: 3.5,
    clearM: 0.4,
    xMinM: 4,
    xMaxM: 80,
    minSpeedMps: 3,
    seenMs: 500,
    memS: 45,
    forgetS: 2,
    holdS: 1.5,
    fadeS: 0.4,
    jumpStepM: 0.5,
    jumpM: 1.5,
    jumpMuteS: 0.3,
  },
  EDGE_WIDTH_M: 0.24,
  PATH_WIDTH_M: 1.8,
  PATH: {
    idleAlpha: 0.6,
    easeS: 0.35,
    rainbow: { waveM: 36, saturation: 0.9, lightness: 0.58 },
    band: [
      [1.1, 0],
      [0.96, 1],
      [0.8, 0.4],
      [-0.8, 0.4],
      [-0.96, 1],
      [-1.1, 0],
    ],
  },
  PATH_END_BEFORE_LEAD_M: 3,
  LANE_FADE_START_M: 55,
  LANE_FADE_END_M: 150,
  LANE_BEHIND_M: 12,
  ROAD_FALLBACK_MARGIN_M: 1.2,
  FOG_NEAR: 70,
  FOG_FAR: 185,
  MAX_DPR: 2,
  SNAPSHOT: { seconds: 120, carStateEvery: 3 },
  QUALITY: {
    default: `high`,
    levels: {
      high: {
        maxDpr: 2,
        fps: 0,
        lodNear: 34,
        lodFar: 42,
        vehicles: 16,
        glass: !0,
        refract: !0,
        roadFlow: !0,
        scenery: `full`,
      },
      medium: {
        maxDpr: 1.5,
        fps: 0,
        lodNear: 22,
        lodFar: 28,
        vehicles: 12,
        glass: !0,
        refract: !1,
        roadFlow: !0,
        scenery: `full`,
      },
      low: {
        maxDpr: 1,
        fps: 30,
        lodNear: 10,
        lodFar: 14,
        vehicles: 8,
        glass: !1,
        refract: !1,
        roadFlow: !1,
        scenery: `off`,
      },
    },
  },
  ADAPTIVE_DPR: {
    enabled: !0,
    min: 1,
    step: 0.25,
    slowFrame: 1 / 48,
    fastFrame: 1 / 57,
    downAfter: 2,
    upAfter: 8,
    settleMs: 3e3,
    minGain: 0.9,
    backoffMs: 12e4,
    backoffMaxMs: 6e5,
  },
  LOD: { near: 34, far: 42 },
  TRI_LIMITS: { car: 2e4, car_far: 8e3, ego: 3e4, egoPrivate: 45e3 },
  EGO_DIMS: { length: 4.205, width: 1.8, height: 1.555 },
  EGO_MODELS: [
    {
      id: `kona`,
      name: `코나 EV`,
      file: `ego.glb`,
      length: 4.205,
      width: 1.8,
      height: 1.555,
      wheelbase: 2.6,
      color: `gray`,
    },
    {
      id: `ioniq9`,
      name: `아이오닉 9`,
      file: `ego_ioniq9.glb`,
      length: 5.06,
      width: 1.98,
      height: 1.79,
      wheelbase: 3.13,
      color: `black`,
    },
    {
      id: `tucson`,
      name: `투싼 N Line`,
      file: `ego_tucson.glb`,
      length: 4.64,
      width: 1.865,
      height: 1.665,
      wheelbase: 2.755,
      color: `graphite`,
    },
    {
      id: `ioniq5`,
      name: `아이오닉 5`,
      file: `ego_ioniq5.glb`,
      length: 4.655,
      width: 1.89,
      height: 1.605,
      wheelbase: 3,
      color: `blue`,
    },
    {
      id: `ev6`,
      name: `EV6`,
      file: `ego_ev6.glb`,
      length: 4.695,
      width: 1.88,
      height: 1.55,
      wheelbase: 2.9,
      color: `white`,
    },
    {
      id: `santafe-tm-2021`,
      name: `더 뉴 싼타페 TM (2021)`,
      file: `ego_santafe_tm_2021.glb`,
      length: 4.785,
      width: 1.9,
      height: 1.685,
      wheelbase: 2.765,
      color: `white`,
    },
  ],
  CAR_DIMS: { length: 4.6, width: 1.85, height: 1.45 },
  ACCENT_DEFAULT: `#2563EB`,
  ACCENT_OPTIONS: [`#2563EB`, `#047857`, `#B45309`, `#7C3AED`],
  EGO_COLORS: [
    { id: `gray`, name: `회색`, hex: `#8E949C` },
    { id: `silver`, name: `은색`, hex: `#C2C7CE` },
    { id: `graphite`, name: `진회색`, hex: `#4B5058` },
    { id: `white`, name: `흰색`, hex: `#F2F4F6` },
    { id: `black`, name: `검정`, hex: `#1C1E22` },
    { id: `blue`, name: `파랑`, hex: `#2E4C7A` },
  ],
  THEMES: {
    dark: {
      roadFlow: 0.45,
      roadSeam: 1.6,
      roadGrain: 0.4,
      kerb: `#0D1014`,
      verge: `#171B21`,
      sky: `#0C0F12`,
      ground: `#11151A`,
      road: `#1C2026`,
      lane: `#E4E8EC`,
      edge: `#8A5B57`,
      skyTop: `#0F1B2C`,
      scenery: {
        Trunk: `#22262B`,
        Leaf: `#1F2C27`,
        LeafDark: `#19241F`,
        Wall: `#1E232B`,
        WallB: `#181C22`,
        Window: `#33404F`,
        Roof: `#15191E`,
      },
      pathIdle: `#8D96A3`,
      text: `#F5F5F7`,
      muted: `rgba(235,235,245,0.66)`,
      ok: `#30D158`,
      okBg: `rgba(48,209,88,0.22)`,
      track: `rgba(255,255,255,0.14)`,
      bar: `rgba(255,255,255,0.88)`,
      warn: `#FF9F0A`,
      danger: `#FF453A`,
      centre: `#F2C230`,
      zone: `#FFB340`,
      carBody: `#D3D7DC`,
      carGlass: `#10151A`,
      carTail: `#E5484D`,
      carTire: `#0A0B0D`,
      carTrim: `#16191D`,
      carRim: `#AEB5BD`,
      post: `#6F767F`,
      shadow: 0.55,
    },
    light: {
      roadFlow: 0.05,
      roadSeam: -0.13,
      roadGrain: 0.08,
      kerb: `#B4BBC3`,
      verge: `#DEE3E8`,
      sky: `#E4E8EC`,
      ground: `#D6DCE2`,
      road: `#C9CFD6`,
      lane: `#FFFFFF`,
      edge: `#B7837E`,
      skyTop: `#B5C8DE`,
      scenery: {
        Trunk: `#7C7168`,
        Leaf: `#8FAE8B`,
        LeafDark: `#779A7B`,
        Wall: `#F2F4F6`,
        WallB: `#DDE1E6`,
        Window: `#A9B7C7`,
        Roof: `#CED3D9`,
      },
      pathIdle: `#7C8794`,
      text: `#1D1D1F`,
      muted: `rgba(60,60,67,0.80)`,
      ok: `#1B7F3B`,
      okBg: `rgba(52,199,89,0.22)`,
      track: `rgba(60,60,67,0.16)`,
      bar: `rgba(60,60,67,0.78)`,
      warn: `#B25000`,
      danger: `#D70015`,
      centre: `#E6A700`,
      zone: `#FF8A00`,
      carBody: `#FFFFFF`,
      carGlass: `#2B323A`,
      carTail: `#D93A3F`,
      carTire: `#1D2126`,
      carTrim: `#2A2F35`,
      carRim: `#C4CAD1`,
      post: `#8D949C`,
      shadow: 0.28,
    },
  },
};
var f = Array.from({ length: 33 }, (e, t) => 192 * (t / 32) ** 2);
var p = Array.from({ length: 33 }, (e, t) => 10 * (t / 32) ** 2);
function m(e) {
  let t = parseInt(e.replace(`#`, ``), 16),
    n = [(t >> 16) & 255, (t >> 8) & 255, t & 255].map((e) => {
      let t = e / 255;
      return t <= 0.03928 ? t / 12.92 : ((t + 0.055) / 1.055) ** 2.4;
    });
  return 1.05 / (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2] + 0.05);
}
for (let e of d.EGO_MODELS)
  l.includes(`ego_${e.id}.glb`) && (e.privateFile = `private/ego_${e.id}.glb`);
function h(e) {
  return /^#[0-9a-fA-F]{6}$/.test(e || ``) && m(e) >= 4.5 ? e : d.ACCENT_DEFAULT;
}
var g = 2e3;
var _ = class {
  constructor() {
    (this.services = new Map()), (this.listeners = new Set()), (this.totalFrames = 0);
  }
  push(e, t = performance.now()) {
    let { service: n } = e,
      r = this.services.get(n);
    r ||
      ((r = {
        service: n,
        decoded: null,
        t: 0,
        rx: 0,
        count: 0,
        stamps: [],
        prev: null,
        prevRx: 0,
      }),
      this.services.set(n, r)),
      (r.prev = r.decoded),
      (r.prevRx = r.rx),
      (r.decoded = e.decoded),
      (r.t = e.t),
      (r.rx = t),
      (r.count += 1),
      r.stamps.push(t),
      r.stamps.length > 160 && r.stamps.splice(0, r.stamps.length - 160),
      (this.totalFrames += 1);
    for (let n of this.listeners) n(e, t);
  }
  on(e) {
    return this.listeners.add(e), () => this.listeners.delete(e);
  }
  get(e) {
    return this.services.get(e)?.decoded ?? null;
  }
  entry(e) {
    return this.services.get(e) ?? null;
  }
  age(e, t = performance.now()) {
    let n = this.services.get(e);
    return n && n.rx ? t - n.rx : 1 / 0;
  }
  hz(e, t = performance.now()) {
    let n = this.services.get(e);
    if (!n) return 0;
    let r = t - g,
      i = 0;
    for (let e = n.stamps.length - 1; e >= 0 && n.stamps[e] >= r; --e) i += 1;
    return i / (g / 1e3);
  }
  clear() {
    this.services.clear(), (this.totalFrames = 0);
  }
};
var v = 120;
var y = 3.5;
var b = 24;
var x = 9.4;
var S = [y, 0, -3.5];
var C = [1.5 * y, 0.5 * y, -0.5 * y, -1.5 * y];
var w = [5.85, -1.5 * y - 0.6];
var T = d.RADAR_TO_CAMERA_M;
var E = 1.22;
var D = 2.6;
var O = 13.7;
var k = 100 / 3.6;
var A = 2;
var j = 40;
var ee = 240;
function M(e) {
  let t = e >>> 0;
  return () => {
    t = (t + 1831565813) | 0;
    let e = Math.imul(t ^ (t >>> 15), 1 | t);
    return (e = (e + Math.imul(e ^ (e >>> 7), 61 | e)) ^ e), ((e ^ (e >>> 14)) >>> 0) / 4294967296;
  };
}
var te = (e) =>
  -(2600 / (2 * Math.PI * 1100)) * Math.cos((2 * Math.PI * e) / 2600) -
  (1100 / (2 * Math.PI * 1800)) * Math.cos((2 * Math.PI * e) / 1100 + 1.3);
var ne = (e) => Math.max(0, 3068 - 26 * e);
var N = { parkS: 2.5, reverseS: 6.5, awayS: 5 };
var re = [
  [33, 0.65],
  [87, 0.95],
];
var ie = 44;
var ae = 28;
var oe = 37.4;
var se = 127.1;
var ce = 111320;
var le = (e) =>
  Math.sin((2 * Math.PI * e) / 2600) / 1100 + Math.sin((2 * Math.PI * e) / 1100 + 1.3) / 1800;
var ue = (e) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, e)))) / 2;
var de = (e, t, n, r = 1) => Math.min(ue((e - t) / r), ue((n - e) / r));
var fe = (e) => Math.max(0, Math.min(655.35, Math.round(e * 100) / 100));
var pe = (e) => Math.max(-32.768, Math.min(32.767, Math.round(e * 1e3) / 1e3));
var me = (e, t, n) => e >= t && e < n;
var he = Object.freeze({
  dRel: 0,
  yRel: 0,
  vRel: 0,
  aRel: 0,
  vLead: 0,
  aLead: 0,
  dPath: 0,
  vLat: 0,
  vLeadK: 0,
  aLeadK: 0,
  fcw: !1,
  status: !1,
  aLeadTau: 0,
  modelProb: 0,
  radar: !1,
  radarTrackId: -1,
  jLead: 0,
  score: 0,
});
var ge = class {
  constructor(e, { tracks: t = !1, seed: n = 7, intro: r = !1 } = {}) {
    (this.intro = !!r),
      (this.bus = e),
      (this.tracksEnabled = t),
      (this.seed = n),
      (this.timer = null),
      (this.state = `idle`),
      this.reset();
  }
  get label() {
    return `시뮬레이션`;
  }
  get connection() {
    return { state: this.state === `running` ? `sim` : `idle`, text: `시뮬레이션 데이터` };
  }
  reset() {
    (this.rand = M(this.seed)),
      (this.time = 0),
      (this.ego = { s: 0, v: 26, a: 0, d: 0, dPrev: 0, vd: 0, ad: 0 }),
      (this.agents = []),
      (this.nextTrackId = 1),
      (this.held = []),
      (this.radarFrames = 0),
      (this.lastEmit = {}),
      (this.lastLoop = -1),
      (this.firedEvents = new Set()),
      (this.brakes = new Map()),
      (this.table = null),
      this.spawnAt(1, 32, 25.6, 0, { vDesBase: 25.6, kind: `lead` }),
      this.spawnAt(1, 78, 26, 0, { vDesBase: 27 }),
      this.spawnAt(2, 55, 22.4, 0, { vDesBase: 22.4 }),
      this.spawnAt(2, 120, 22, 0, { vDesBase: 22 }),
      this.spawnAt(0, -20, 30, 0, { vDesBase: 31 });
  }
  spawnAt(e, t, n, r, i = {}) {
    let a = {
      id: this.nextTrackId++,
      lane: e,
      d: S[e],
      s: this.ego.s + t,
      v: n,
      vDesBase: i.vDesBase ?? n,
      kind: i.kind || `traffic`,
      lc: null,
      drop: 0,
      phase: this.rand() * 10,
    };
    return this.agents.push(a), a;
  }
  setTracks(e) {
    this.tracksEnabled = !!e;
  }
  fastForward(e) {
    let t = Math.max(0, Math.round(e * 100));
    for (let e = 0; e < t; e += 1) this.step(0.01);
    for (let e of Object.keys(d.INTERVALS)) this.lastEmit[e] = this.time;
  }
  start() {
    this.timer ||
      ((this.state = `running`),
      (this.wall = performance.now()),
      (this.timer = setInterval(() => this.tick(), 5)));
  }
  stop() {
    clearInterval(this.timer), (this.timer = null), (this.state = `idle`);
  }
  tick() {
    let e = performance.now(),
      t = (e - this.wall) / 1e3;
    for (this.wall = e, t > 1 && (t = 1); t > 0; ) {
      let e = Math.min(0.01, t);
      this.step(e), (t -= e), this.emitDue();
    }
  }
  loopT() {
    return this.time % v;
  }
  step(e) {
    this.time += e;
    let t = this.loopT();
    t < this.lastLoop && this.firedEvents.clear(), (this.lastLoop = t), this.events(t);
    let n = this.ego,
      r = this.egoLaneChange(t).d;
    (n.dPrev = n.d), (n.d = r);
    let i = (n.d - n.dPrev) / e;
    (n.ad = (i - n.vd) / e), (n.vd = i);
    let a = { ego: !0, s: n.s, v: n.v, d: n.d },
      o = [...this.agents, a],
      s = this.leadAgent(),
      c = 0.45 * (k - n.v);
    if (s) {
      let e = 1.25 + 0.32 * Math.sin((2 * Math.PI * this.time) / 37),
        t = s.s - n.s;
      c = Math.min(c, 0.12 * (t - (4 + e * n.v)) + 0.6 * (s.v - n.v));
    }
    (n.a += (Math.max(-3, Math.min(1.2, c)) - n.a) * Math.min(1, e * 4)),
      (n.v = Math.max(22.5, Math.min(k, n.v + n.a * e))),
      (n.s += n.v * e);
    let l = this.midLead();
    for (let t of this.agents) {
      let r;
      if (t.kind === `cutin-wait`) {
        (t.v = n.v + 1.6), (t.s = n.s + t.rel0 + 1.6 * (this.time - t.t0));
        continue;
      }
      if (t.kind === `cutin` && t.lc) {
        let r = (this.time - t.lc.start) / t.lc.dur;
        (t.d = S[t.lc.from] + (S[t.lc.to] - S[t.lc.from]) * ue(r)),
          (t.v = n.v + 0.4),
          (t.s += t.v * e),
          r >= 1 && ((t.lane = t.lc.to), (t.d = S[t.lane]), (t.lc = null), (t.kind = `traffic`));
        continue;
      }
      if (t.lc) {
        let e = (this.time - t.lc.start) / t.lc.dur;
        (t.d = S[t.lc.from] + (S[t.lc.to] - S[t.lc.from]) * ue(e)),
          e >= 1 && ((t.lane = t.lc.to), (t.d = S[t.lane]), (t.lc = null), (t.kind = `traffic`)),
          (r = t.vDesBase);
      } else
        r =
          t === l
            ? 24.8 + 1.6 * Math.sin((2 * Math.PI * this.time) / 29 + t.phase)
            : t.lane === 1
              ? t.s - n.s > 70
                ? 31
                : 29.5
              : t.vDesBase + 0.9 * Math.sin((2 * Math.PI * this.time) / 31 + t.phase);
      let i = this.brakes.get(t.id);
      i && (r -= i.amount);
      let a = this.idm(t, r, o, 1.2);
      (t.v = Math.max(15, t.v + a * e)), (t.s += t.v * e);
    }
    this.agents = this.agents.filter((e) => {
      let t = e.s - n.s;
      return t > -60 && t < 200;
    });
  }
  midLead() {
    let e = null;
    for (let t of this.agents)
      t.lc || t.lane !== 1 || t.s <= this.ego.s || ((!e || t.s < e.s) && (e = t));
    return e;
  }
  idm(e, t, n, r) {
    let i = e.ego ? e.s : e.s + d.CAR_DIMS.length,
      a = 1 / 0,
      o = e.v;
    for (let t of n) {
      if (t === e || Math.abs(t.d - e.d) > 2.2) continue;
      let n = t.ego ? t.s - d.EGO_DIMS.length : t.s,
        r = n - i;
      n > i - 1 && r < a && ((a = r), (o = t.v));
    }
    let s = e.v,
      c = 1.2,
      l = c * (1 - (s / Math.max(1, t)) ** 4);
    if (a < 1 / 0) {
      let e = 5 + s * r + (s * (s - o)) / (2 * Math.sqrt(c * 2));
      l -= c * (e / Math.max(1, a)) ** 2;
    }
    return Math.max(-4, Math.min(2, l));
  }
  egoLaneChange(e) {
    for (let t of [
      { pre: 65, start: 66.5, fin: 70.5, end: 71, from: 1, to: 0, dir: 1 },
      { pre: 80, start: 81.5, fin: 85.5, end: 86, from: 0, to: 1, dir: 2 },
    ])
      if (e >= t.pre && e < t.end) {
        let n = (e - t.start) / (t.end - t.start);
        return {
          d: S[t.from] + (S[t.to] - S[t.from]) * ue(n),
          state: e < t.start ? 1 : e < t.fin ? 2 : 3,
          dir: t.dir,
          blinker: t.dir,
        };
      }
    return { d: e >= 71 && e < 80 ? S[0] : S[1], state: 0, dir: 0, blinker: 0 };
  }
  events(e) {
    let t = (t, n, r) => {
      e >= n && !this.firedEvents.has(t) && (this.firedEvents.add(t), r());
    };
    for (let e of [2, 15, 28, 41, 88, 100, 112])
      t(`L${e}`, e, () => {
        this.agents.some((e) => e.lane === 0 && Math.abs(e.s - (this.ego.s - 45)) < 25) ||
          this.spawnAt(0, -45, this.ego.v + 3.5, 0, { vDesBase: 30.5 + this.rand() * 2 });
      });
    for (let e of [0, 18, 36, 58, 74, 104])
      t(`R${e}`, e, () => {
        this.agents.some((e) => e.lane === 2 && Math.abs(e.s - (this.ego.s + 175)) < 30) ||
          this.spawnAt(2, 175, 22.2, 0, { vDesBase: 21.8 + this.rand() * 1.2 });
      });
    for (let e of [6, 46, 86])
      t(`C${e}`, e, () => {
        let t = this.ego;
        this.agents = this.agents.filter(
          (e) => !(e.lane === 2 && !e.lc && e.s - t.s > -12 && e.s - t.s < 55),
        );
        let n = this.spawnAt(2, 13, t.v + 1.6, 0, { vDesBase: t.v, kind: `cutin-wait` });
        (n.rel0 = 13), (n.t0 = this.time), (n.cutAt = e + 4);
        let r = this.midLead();
        r && this.brakes.set(r.id, { until: this.time + 7, amount: -2.2 });
      });
    for (let t of this.agents)
      t.kind === `cutin-wait` &&
        e >= t.cutAt &&
        e < t.cutAt + 1 &&
        ((t.kind = `cutin`), (t.lc = { from: 2, to: 1, start: this.time, dur: 3.5 }));
    t(`LCguard`, 63, () => {
      let e = this.ego;
      this.agents = this.agents.filter((t) => !(t.lane === 0 && t.s - e.s > -14 && t.s - e.s < 14));
      for (let t of this.agents) t.lane === 0 && t.s > e.s && (t.vDesBase = 33);
      let t = this.midLead();
      t && this.brakes.set(t.id, { until: this.time + 24, amount: 1.6 });
    });
    for (let e of [30, 75, 102])
      t(`B${e}`, e, () => {
        let e = this.leadAgent();
        e && !this.brakes.has(e.id) && this.brakes.set(e.id, { until: this.time + 3, amount: 1.8 });
      });
    for (let [e, t] of this.brakes) this.time > t.until && this.brakes.delete(e);
  }
  leadAgent() {
    let e = this.ego,
      t = null;
    for (let n of this.agents)
      n.s <= e.s || Math.abs(n.d - e.d) > 1.6 || ((!t || n.s < t.s) && (t = n));
    return t;
  }
  buildTable() {
    if (this.table && this.table.s === this.ego.s) return this.table;
    let e = j / A,
      t = new Float64Array(141),
      n = new Float64Array(141),
      r = new Float64Array(141),
      i = this.ego.s;
    for (let a = 21; a < 141; a += 1) {
      let o = i + (a - e - 0.5) * A;
      r[a] = r[a - 1] + le(o) * A;
      let s = (r[a] + r[a - 1]) / 2;
      (t[a] = t[a - 1] + Math.cos(s) * A), (n[a] = n[a - 1] + Math.sin(s) * A);
    }
    for (let a = 19; a >= 0; --a) {
      let o = i + (a - e + 0.5) * A;
      r[a] = r[a + 1] - le(o) * A;
      let s = (r[a] + r[a + 1]) / 2;
      (t[a] = t[a + 1] - Math.cos(s) * A), (n[a] = n[a + 1] - Math.sin(s) * A);
    }
    let a = Math.atan2(this.ego.vd, Math.max(1, this.ego.v));
    return (
      (this.table = {
        s: i,
        n0: e,
        N: 141,
        px: t,
        py: n,
        th: r,
        psi: a,
        cos: Math.cos(a),
        sin: Math.sin(a),
      }),
      this.table
    );
  }
  toEgo(e, t) {
    let n = this.buildTable(),
      r = (e - n.s) / A + n.n0,
      i = Math.max(0, Math.min(n.N - 2, Math.floor(r))),
      a = Math.max(0, Math.min(1, r - i)),
      o = n.px[i] + (n.px[i + 1] - n.px[i]) * a,
      s = n.py[i] + (n.py[i + 1] - n.py[i]) * a,
      c = n.th[i] + (n.th[i + 1] - n.th[i]) * a,
      l = o - Math.sin(c) * t,
      u = s + Math.cos(c) * t - this.ego.d;
    return { xf: n.cos * l + n.sin * u, yl: -n.sin * l + n.cos * u, th: c - n.psi };
  }
  modelLine(e, t) {
    let n = this.buildTable(),
      r = [];
    for (let t = 0; t < n.N; t += 1) {
      let i = n.s + (t - n.n0) * A;
      r.push(this.toEgo(i, typeof e == `function` ? e(i) : e));
    }
    let i = { x: [], y: [], z: [] },
      a = 0;
    for (let e of t) {
      let t = e - T;
      for (; a < r.length - 2 && r[a + 1].xf < t; ) a += 1;
      let n = r[a],
        o = r[a + 1],
        s = (t - n.xf) / Math.max(0.001, o.xf - n.xf),
        c = n.yl + (o.yl - n.yl) * s;
      i.x.push(fe(e)), i.y.push(pe(-c)), i.z.push(pe(E));
    }
    return i;
  }
  buildCarState() {
    let e = this.loopT(),
      t = this.egoLaneChange(e),
      n = this.ego,
      r = le(n.s) + n.ad / Math.max(25, n.v * n.v),
      i = Math.atan(r * D) * O * (180 / Math.PI),
      a = (e) =>
        this.agents.some(
          (t) => Math.abs(t.d - (n.d + e * y)) < 1.4 && t.s - n.s > -9 && t.s - n.s < 3,
        );
    return this.introCarState({
      vEgo: n.v,
      aEgo: n.a,
      vEgoCluster: n.v * 1.015,
      vCruiseCluster: 100,
      steeringAngleDeg: i + (this.rand() - 0.5) * 0.1,
      brakeHoldActive: !1,
      softHoldActive: 0,
      carrotCruise: 0,
      gearStep: 0,
      useLaneLineSpeed: 0,
      brakeLights: n.a < -0.8,
      leftBlindspot: a(1),
      rightBlindspot: a(-1),
      leftLaneLine: 1,
      rightLaneLine: 1,
      gearShifter: `drive`,
      leftBlinker: t.blinker === 1,
      rightBlinker: t.blinker === 2,
      fuelGauge: 0,
      ureaGauge: 0,
      tpms: { fl: 36, fr: 36, rl: 35, rr: 35 },
      evModeValid: !0,
      evModeActive: !0,
    });
  }
  introGear() {
    return !this.intro || this.time >= N.parkS + N.reverseS
      ? null
      : this.time < N.parkS
        ? `park`
        : `reverse`;
  }
  introCarState(e) {
    let t = this.introGear();
    if (!t) {
      let t = this.intro ? (this.time - N.parkS - N.reverseS) / N.awayS : 1;
      return t >= 1
        ? e
        : { ...e, vEgoCluster: Math.max(0.06, e.vEgoCluster * t * t * (3 - 2 * t)) };
    }
    let n = { leftBlinker: !1, rightBlinker: !1, leftBlindspot: !1, rightBlindspot: !1, aEgo: 0 };
    if (t === `park`)
      return {
        ...e,
        ...n,
        vEgo: 0,
        vEgoCluster: 0,
        steeringAngleDeg: 0,
        gearShifter: `park`,
        brakeLights: !0,
      };
    let r = (this.time - N.parkS) / N.reverseS,
      i = 1.7 * Math.sin(r * Math.PI);
    return {
      ...e,
      ...n,
      vEgo: i,
      vEgoCluster: i,
      gearShifter: `reverse`,
      brakeLights: r < 0.06 || r > 0.86,
      steeringAngleDeg: 400 * Math.sin(r * Math.PI * 1.5),
    };
  }
  buildDeviceState() {
    let e = 52 + 2.5 * Math.sin(this.time / 37);
    return {
      memoryUsagePercent: 41,
      freeSpacePercent: 68.5,
      cpuTempC: [e, e - 1.5, e + 0.75, e - 0.5],
      deviceType: `mici`,
      started: !0,
    };
  }
  buildPeripheralState() {
    return { voltage: 13850 + Math.round(40 * Math.sin(this.time / 9)) };
  }
  buildLiveParameters() {
    return { angleOffsetDeg: -0.375, steerRatio: O };
  }
  buildSelfdrive() {
    let e = this.loopT(),
      t = me(e, 108, 111);
    return {
      enabled: !me(e, 108, 114) && !this.introGear(),
      personality: 1,
      alertStatus: t ? 2 : 0,
      alertSize: t ? 2 : 0,
      alertType: t ? `steerDisengage/critical` : ``,
      alertText1: t ? `조향 보조 해제` : ``,
      alertText2: t ? `핸들을 잡아 주세요` : ``,
    };
  }
  pathOffsets() {
    let e = this.loopT(),
      t = this.egoLaneChange(e),
      n = this.ego.d;
    n = t.state >= 1 ? (t.dir === 1 ? S[0] : S[1]) : e >= 71 && e < 80 ? S[0] : S[1];
    let r = this.ego.s,
      i = this.ego.d;
    return (e) => n + (i - n) * Math.exp(-Math.max(0, e - r) / 22);
  }
  buildModel() {
    let e = this.loopT(),
      t = this.ego,
      n = C.filter((e) => e > t.d).sort((e, t) => e - t),
      r = C.filter((e) => e < t.d).sort((e, t) => t - e),
      i = n[0] ?? t.d + y / 2,
      a = n[1] ?? i + y,
      o = r[0] ?? t.d - y / 2,
      s = r[1] ?? o - y,
      c = (e) => C.some((t) => Math.abs(t - e) < 0.01),
      l = () => (this.rand() - 0.5) * 0.02,
      u = [
        (c(a) ? 0.9 - 0.7 * de(e, 20, 32) : 0.06) + l(),
        0.97 + l(),
        0.96 + l(),
        (c(s) ? 0.86 - 0.66 * de(e, 100, 110) : 0.06) + l(),
      ].map((e) => Math.max(0, Math.min(1, e))),
      d = [a, i, o, s].map((e) => this.modelLine(e, f)),
      m = w.map((e) => this.modelLine(e, f)),
      h = t.v,
      g = p.map((e) => Math.max(0, h * e + 0.5 * t.a * e * e * 0.2));
    for (let e = 1; e < g.length; e += 1) g[e] <= g[e - 1] && (g[e] = g[e - 1] + 0.01);
    let _ = this.modelLine(this.pathOffsets(), g),
      v = this.leadAgent(),
      b = this.agents.find((e) => e.kind === `cutin`),
      x = (e, t) => {
        if (!e) return { prob: 0.02 + this.rand() * 0.02, x: [0], y: [0], v: [0] };
        let n = this.toEgo(e.s, e.d);
        return n.xf > 140
          ? { prob: 0.03, x: [0], y: [0], v: [0] }
          : {
              prob: t,
              x: [fe(Math.max(0, n.xf + T + (this.rand() - 0.5) * 0.6))],
              y: [-n.yl + (this.rand() - 0.5) * 0.1],
              v: [e.v],
            };
      },
      S = [x(v, 0.97), x(b || v, b ? 0.62 : 0.9), x(b || v, 0.86)];
    return {
      frameId: Math.floor(this.time * 20),
      frameIdExtra: Math.floor(this.time * 20),
      position: _,
      velocity: { x: p.map(() => fe(h)) },
      laneLines: d,
      laneLineProbs: u,
      roadEdges: m,
      roadEdgeStds: [0.35 + 0.05 * Math.sin(this.time), 0.4],
      leadsV3: S,
      laneLineStds: [0.3, 0.1, 0.1, 0.3],
      frameAge: 1,
      frameDropPerc: 0,
      modelExecutionTime: 0.021,
    };
  }
  buildLateralPlan() {
    let e = this.loopT(),
      t = this.egoLaneChange(e),
      n = this.ego.v;
    return {
      useLaneLines: !1,
      latDebugText: ``,
      position: this.modelLine(
        this.pathOffsets(),
        p.map((e) => Math.max(0, n * e)),
      ),
      distances: [],
      laneChangeState: t.state,
      laneChangeDirection: t.dir,
    };
  }
  radarTargets(e) {
    let t = this.ego,
      n = [];
    for (let e of this.agents) {
      let r = this.toEgo(e.s, e.d);
      r.xf < -20 ||
        r.xf > 160 ||
        n.push({ a: e, xf: r.xf, yl: r.yl, vRel: e.v - t.v, trackId: e.id, moving: !0 });
    }
    let r = 50 * this.time;
    for (let e = 0; e < 4; e += 1) {
      let i = r + e * 110,
        a = 150 - (i % 440);
      if (a < -4 || a > 150) continue;
      let o = this.toEgo(t.s + a, x);
      n.push({
        a: null,
        xf: o.xf,
        yl: o.yl,
        vRel: -(t.v + b),
        trackId: 2e3 + e + 10 * (Math.floor(i / 440) % 90),
        moving: !0,
      });
    }
    if (this.time % 9 < 0.7) {
      let e = this.agents.find((e) => e.d < -3.5 / 2 && e.s - t.s > 12 && e.s - t.s < 70);
      if (e) {
        let r = this.toEgo(e.s + 2.3, e.d - 0.7);
        n.push({
          a: null,
          xf: r.xf,
          yl: r.yl,
          vRel: e.v - t.v,
          trackId: 3e3 + (Math.floor(this.time / 9) % 500),
          moving: !0,
        });
      }
    }
    let i = Math.ceil((t.s - 10) / 37);
    for (let e = i; e * 37 < t.s + 130; e += 1) {
      let r = e % 2 == 0 ? 1 : -1,
        i = this.toEgo(e * 37 + 11, r * 7);
      i.xf < 3 ||
        i.xf > 125 ||
        n.push({
          a: null,
          xf: i.xf,
          yl: i.yl,
          vRel: -t.v,
          trackId: 1e3 + (((e % 5e3) + 5e3) % 5e3),
          moving: !1,
          side: r,
        });
    }
    let a = () => (this.rand() * 2 - 1) * 0.3;
    for (let e of n)
      (e.dRel = e.xf + a()), (e.yRel = e.yl + a()), (e.vRel += (this.rand() - 0.5) * 0.15);
    return n;
  }
  laneBand(e, t) {
    let n = e - t;
    return Math.abs(n) < 1.75
      ? `center`
      : n >= 1.75 && n < 5.25
        ? `left`
        : n <= -1.75 && n > -5.25
          ? `right`
          : n >= 5.25
            ? `left2`
            : `right2`;
  }
  buildRadarState() {
    let e = this.ego,
      t = this.pathOffsets(),
      n = this.radarTargets(!1),
      r = this.leadAgent();
    this.drops || (this.drops = new Map());
    let i = n.filter((e) => {
      if (e.a && e.a === r) return !0;
      let t = this.drops.get(e.trackId) || 0;
      return t > 0
        ? (this.drops.set(e.trackId, t - 1), !1)
        : this.rand() < 0.015
          ? (this.drops.set(e.trackId, 1), !1)
          : !0;
    });
    if (this.drops.size > 200) for (let [e, t] of this.drops) t || this.drops.delete(e);
    let a = (n, r = 0) => ({
        dRel: n.dRel,
        yRel: n.yRel,
        vRel: n.vRel,
        aRel: 0,
        vLead: e.v + n.vRel,
        aLead: 0,
        dPath: n.yRel - this.toEgo(e.s + Math.max(0, n.xf), t(e.s + Math.max(0, n.xf))).yl,
        vLat: 0,
        vLeadK: e.v + n.vRel,
        aLeadK: 0,
        fcw: !1,
        status: !0,
        aLeadTau: 1.5,
        modelProb: r,
        radar: !0,
        radarTrackId: n.trackId,
        jLead: 0,
        score: r,
      }),
      o = { left: [], center: [], right: [], left2: [], right2: [], cutin: [] };
    for (let n of i) {
      let r = this.toEgo(e.s + Math.max(0, n.xf), t(e.s + Math.max(0, n.xf))).yl,
        i = this.laneBand(n.yl, r);
      (n.band = i), o[i].push(n), n.a && n.a.kind === `cutin` && o.cutin.push(n);
    }
    for (let e of Object.keys(o)) o[e].sort((e, t) => e.xf - t.xf);
    let s = (e) => e.filter((e) => e.xf > 0),
      c = s(o.center),
      l = c[0] || null,
      u = c[1] || null,
      d = s(o.left)[0] || null,
      f = s(o.right)[0] || null;
    this.radarFrames = (this.radarFrames || 0) + 1;
    let p = l && this.time % 30 > 18 && this.radarFrames % 3 != 0;
    return {
      leadOne: l
        ? p
          ? ((e) => ({
              ...a(e, 0),
              dRel: e.dRel + 0.15,
              yRel: 0,
              dPath: 0,
              vLat: 0,
              radarTrackId: 0,
              score: 0,
            }))(l)
          : a(l, 0.96)
        : { ...he },
      leadTwo: u ? a(u, 0.7) : { ...he },
      leadRight: f ? a(f, 0.5) : { ...he },
      leadLeft: d ? a(d, 0.5) : { ...he },
      leadsLeft: o.left.map((e) => a(e, 0.4)),
      leadsCenter: o.center.map((e) => a(e, e === l ? 0.96 : 0.6)),
      leadsRight: o.right.map((e) => a(e, 0.4)),
      leadsLeft2: o.left2.map((e) => a(e, 0)),
      leadsRight2: o.right2.map((e) => a(e, 0)),
      leadsCutIn: o.cutin.filter((e) => e !== l).map((e) => a(e, 0.5)),
    };
  }
  buildLiveTracks() {
    let e = this.radarTargets(!0),
      t = e.map((e) => ({
        trackId: e.trackId,
        dRel: e.dRel,
        yRel: e.yRel,
        vRel: e.vRel,
        measured: !0,
        radarSource:
          e.xf > 4 && Math.abs(e.yl) < 6 ? `frontRadar` : e.yl > 0 ? `corner235` : `corner180`,
      })),
      n = this.leadAgent(),
      r = n && e.find((e) => e.a === n);
    return (
      r &&
        r.xf > 0 &&
        t.unshift({
          trackId: 0,
          dRel: r.dRel + 0.1,
          yRel: 0,
          vRel: r.vRel,
          measured: !0,
          radarSource: `scc`,
        }),
      { points: t }
    );
  }
  buildCarrotMan() {
    let e = this.loopT(),
      t = me(e, 25, 55),
      n = t ? Math.max(0, 800 - 26 * (e - 25)) : 0,
      r = Math.round(ne(e));
    return {
      activeCarrot: 2,
      nRoadLimitSpeed: 100,
      xSpdType: t && n > 0 ? 1 : -1,
      xSpdLimit: t && n > 0 ? 100 : 0,
      xSpdDist: t ? Math.round(n) : 0,
      xSpdCountDown: 0,
      xTurnInfo: r > 0 ? 4 : -1,
      xDistToTurn: r,
      xTurnCountDown: 0,
      atcType: ``,
      szPosRoadName: `고속도로`,
      szTBTMainText: r > 0 ? `서울 방면` : ``,
      desiredSpeed: 100,
      xPosLat: 0,
      xPosLon: 0,
      xPosAngle: 0,
      xPosSpeed: this.ego.v * 3.6,
      trafficState: 0,
      nGoPosDist: Math.round(18400 - 26 * e),
      nGoPosTime: Math.round((18400 - 26 * e) / 24),
      szSdiDescr: t && n > 0 ? `과속 (고정식)` : ``,
      naviPaths: ``,
      desiredSource: ``,
      vehicleNaviActive: !1,
      vehicleNaviSpeed: 0,
      vehicleNaviSectionActive: !1,
      vehicleNaviAvailable: !1,
    };
  }
  buildCarrotNavi() {
    let e = this.loopT(),
      t = this.ego,
      n = ne(e),
      r = t.s + n,
      i = [];
    for (let e = Math.floor((t.s - 30) / 20); i.length < 64 && e * 20 - t.s < 236; e += 1)
      i.push(this.toEgo(e * 20, -16 * ue((e * 20 - r) / 110)));
    let a = te(t.s) + Math.atan2(t.vd, Math.max(1, t.v)),
      o = t.s - (this.navS ?? t.s);
    (this.navS = t.s),
      (this.navE = (this.navE ?? 0) + Math.cos(a) * o),
      (this.navN = (this.navN ?? 0) + Math.sin(a) * o);
    let s = ce * Math.cos((oe * Math.PI) / 180),
      c = (e, t) => ({
        latitude: oe + (this.navN + e * Math.sin(a) + t * Math.cos(a)) / ce,
        longitude: se + (this.navE + e * Math.cos(a) - t * Math.sin(a)) / s,
      }),
      l = c(-0.8, 2.2),
      u = (((90 - ((a + 0.021) * 180) / Math.PI) % 360) + 360) % 360,
      d = this.toEgo(Math.min(r, t.s + ee - 4), 0),
      f = c(d.xf, d.yl),
      p = Math.round(18400 - 26 * e),
      m = (e, t, n, r, i) => ({
        present: e,
        distanceM: t,
        timeSec: Math.round(t / 24),
        turnType: n,
        roadName: ``,
        mainText: r,
        pointValid: !!i,
        latitude: i ? i.latitude : 0,
        longitude: i ? i.longitude : 0,
      }),
      h =
        n > 0 && n < 1500
          ? { present: !0, count: 3, distanceM: Math.round(n), visible: !0, available: [0, 0, 1] }
          : { present: !1, count: 0, distanceM: 0, visible: !1, available: [] },
      g = ie - e,
      _ = g > 0 && g <= 26,
      v = _ && e < ae,
      y = _ ? Math.ceil(v ? ae - e : g + 14) : 0,
      b = {
        visible: _,
        distanceM: _ ? Math.round(26 * g) : 0,
        redValid: _,
        redOn: v,
        redRemainSec: v ? y : 0,
        leftValid: _,
        leftOn: !1,
        leftRemainSec: 0,
        greenValid: _,
        greenOn: _ && !v,
        greenRemainSec: _ && !v ? y : 0,
        rightValid: !1,
        rightOn: !1,
        rightRemainSec: 0,
        uturnValid: !1,
        uturnOn: !1,
        uturnRemainSec: 0,
        uiCounterValid: _,
        uiCounterRemainSec: y,
      };
    return {
      schemaVersion: 1,
      generation: Math.round(this.time * 2),
      sessionId: `sim`,
      publishMonoTimeNanos: Math.round(this.time * 1e3) * 1e6,
      connected: !0,
      vehicle: {
        present: !0,
        latitude: l.latitude,
        longitude: l.longitude,
        headingDeg: u,
        speedKph: t.v * 3.6,
        roadName: `고속도로`,
      },
      guidanceCurrent: m(n > 0, Math.round(n), 4, `서울 방면`, n < 236 ? f : null),
      guidanceNext: m(!1, 0, 0, ``, null),
      laneCurrent: h,
      laneAhead: [],
      speed: {
        roadLimitValid: !0,
        roadLimitKph: 100,
        sdiPresent: !1,
        sdiType: 0,
        sdiDistanceM: 0,
        sdiSpeedLimitKph: 0,
        sdiSectionType: 0,
        sdiBlockType: 0,
        sdiBlockSpeedKph: 0,
        sdiBlockDistanceM: 0,
        secondarySdiPresent: !1,
        secondarySdiType: 0,
        secondarySdiDistanceM: 0,
        secondarySdiSpeedLimitKph: 0,
        secondarySdiSectionType: 0,
        secondarySdiBlockType: 0,
        secondarySdiBlockSpeedKph: 0,
        secondarySdiBlockDistanceM: 0,
        sectionPresent: !1,
        sectionActive: !1,
        sectionSpeedLimitKph: 0,
        sectionAverageKph: 0,
        sectionOverallAverageKph: 0,
        sectionRemainingDistanceM: 0,
        sectionRemainingTimeSec: 0,
        sectionProgress: 0,
        sectionSuspended: !1,
        sectionOffRoute: !1,
      },
      trafficSignal: b,
      crossroad: { visible: !1, distanceM: 0, imageCode: 0 },
      route: {
        present: !0,
        remainingDistanceM: p,
        remainingTimeSec: Math.round(p / 24),
        movedDistanceM: Math.round(26 * e),
        totalDistanceM: 18400,
        polyline: i.map((e) => c(e.xf, e.yl)),
      },
      navigationStatus: { guidanceActive: !0, offRoute: !1, routePresent: !0 },
    };
  }
  buildLiveCalibration() {
    return {
      calStatus: `calibrated`,
      calCycle: 0,
      calPerc: 100,
      validBlocks: 20,
      rpyCalib: [0, 0.021, -0.012],
      height: [E],
    };
  }
  emitDue() {
    let e = d.INTERVALS,
      t = [
        `carState`,
        `selfdriveState`,
        `modelV2`,
        `lateralPlan`,
        `radarState`,
        `carrotMan`,
        `liveCalibration`,
        `carrotNavi`,
        `deviceState`,
        `peripheralState`,
        `liveParameters`,
      ];
    this.tracksEnabled && t.push(`liveTracks`);
    for (let n of t) {
      let t = this.lastEmit[n] ?? -1 / 0;
      if (this.time - t + 1e-6 < e[n]) continue;
      (this.lastEmit[n] = this.time - t > 2 * e[n] ? this.time : t + e[n]), (this.table = null);
      let r;
      switch (n) {
        case `carState`:
          r = this.buildCarState();
          break;
        case `selfdriveState`:
          r = this.buildSelfdrive();
          break;
        case `modelV2`:
          r = this.buildModel();
          break;
        case `lateralPlan`:
          r = this.buildLateralPlan();
          break;
        case `radarState`:
          r = this.buildRadarState();
          break;
        case `liveTracks`:
          r = this.buildLiveTracks();
          break;
        case `carrotMan`:
          r = this.buildCarrotMan();
          break;
        case `carrotNavi`:
          r = this.buildCarrotNavi();
          break;
        case `liveCalibration`:
          r = this.buildLiveCalibration();
          break;
        case `deviceState`:
          r = this.buildDeviceState();
          break;
        case `peripheralState`:
          r = this.buildPeripheralState();
          break;
        case `liveParameters`:
          r = this.buildLiveParameters();
          break;
        default:
          continue;
      }
      let i = { t: Math.round(this.time * 1e3) / 1e3, service: n, decoded: r };
      if (this.linkStalled()) (this.held || (this.held = [])).push(i);
      else {
        if (this.held?.length) {
          for (let e of this.held) this.bus.push(e);
          this.held.length = 0;
        }
        this.bus.push(i);
      }
    }
  }
  linkStalled() {
    let e = this.loopT();
    return re.some(([t, n]) => e >= t && e < t + n);
  }
};
var _e = 400;
var ve = new Set([`latitude`, `longitude`, `xPosLat`, `xPosLon`]);
function ye(e, t) {
  return typeof t != `number` || Number.isInteger(t)
    ? t
    : ve.has(e)
      ? Math.round(t * 1e7) / 1e7
      : Math.round(t * 1e3) / 1e3;
}
function be(e, t, n) {
  if (!t) return t;
  if (e === `carrotNavi`) {
    let e = (e) =>
        e && (e.latitude || e.longitude)
          ? { ...e, latitude: e.latitude + n.lat, longitude: e.longitude + n.lon }
          : e,
      r = (t) => t && { ...e(t), roadName: ``, mainText: `` };
    return {
      ...t,
      sessionId: ``,
      vehicle: t.vehicle ? { ...e(t.vehicle), roadName: `` } : t.vehicle,
      guidanceCurrent: r(t.guidanceCurrent),
      guidanceNext: r(t.guidanceNext),
      route:
        t.route && Array.isArray(t.route.polyline)
          ? { ...t.route, polyline: t.route.polyline.map(e) }
          : t.route,
    };
  }
  return e === `carrotMan`
    ? {
        ...t,
        szPosRoadName: ``,
        szTBTMainText: ``,
        naviPaths: ``,
        xPosLat: t.xPosLat ? t.xPosLat + n.lat : t.xPosLat,
        xPosLon: t.xPosLon ? t.xPosLon + n.lon : t.xPosLon,
      }
    : t;
}
async function xe({ blob: e, filename: t, ...n }) {
  if (typeof CompressionStream > `u`) return { blob: e, filename: t, ...n };
  try {
    let r = await new Response(e.stream().pipeThrough(new CompressionStream(`gzip`))).blob();
    return { blob: new Blob([r], { type: `application/gzip` }), filename: `${t}.gz`, ...n };
  } catch {
    return { blob: e, filename: t, ...n };
  }
}
async function Se(e) {
  let t = new Uint8Array(await e.slice(0, 2).arrayBuffer());
  if (t[0] !== 31 || t[1] !== 139) return e.text();
  if (typeof DecompressionStream > `u`)
    throw Error(`이 브라우저는 압축된 녹화 파일(.gz)을 열 수 없습니다`);
  return new Response(e.stream().pipeThrough(new DecompressionStream(`gzip`))).text();
}
var Ce = class {
  constructor(e) {
    (this.frames = []), (this.first = 0), (this.skip = 0), e.on((e, t) => this.add(e, t));
  }
  clear() {
    (this.frames = []), (this.first = 0);
  }
  add(e, t) {
    let n = d.SNAPSHOT;
    if (
      e.service === `carState` &&
      ((this.skip = (this.skip + 1) % n.carStateEvery), this.skip !== 0)
    )
      return;
    this.frames.push({ rx: t, service: e.service, decoded: e.decoded });
    let r = t - n.seconds * 1e3;
    for (; this.first < this.frames.length && this.frames[this.first].rx < r; ) this.first += 1;
    this.first > 4096 && (this.frames.splice(0, this.first), (this.first = 0));
  }
  get seconds() {
    let e = this.frames.length;
    return e > this.first ? (this.frames[e - 1].rx - this.frames[this.first].rx) / 1e3 : 0;
  }
  export(e = {}) {
    let t = this.frames.length;
    if (t - this.first < 2) return null;
    let n = this.frames[this.first].rx,
      r = this.seconds,
      i = {
        lat: (Math.random() - 0.5) * 0.5,
        lon: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3),
      },
      a = new Date(),
      o = [
        JSON.stringify({
          meta: {
            format: `carrot-vision3d-recording`,
            version: 1,
            kind: `snapshot`,
            created: a.toISOString(),
            seconds: Math.round(r),
            placeRemoved: !0,
            ...e,
          },
        }),
      ],
      s = [];
    for (let e = this.first; e < t; e += 1) {
      let t = this.frames[e];
      o.push(
        JSON.stringify(
          {
            t: Math.round(t.rx - n) / 1e3,
            service: t.service,
            decoded: be(t.service, t.decoded, i),
          },
          ye,
        ),
      ),
        o.length >= _e &&
          (s.push(
            new Blob(
              [
                o.join(`
`) +
                  `
`,
              ],
              { type: `application/x-ndjson` },
            ),
          ),
          (o = []));
    }
    o.length &&
      s.push(
        new Blob(
          [
            o.join(`
`) +
              `
`,
          ],
          { type: `application/x-ndjson` },
        ),
      );
    let c = (e) => String(e).padStart(2, `0`),
      l = `carrot-snap-${a.getFullYear()}${c(a.getMonth() + 1)}${c(a.getDate())}-${c(a.getHours())}${c(a.getMinutes())}${c(a.getSeconds())}.jsonl`;
    return {
      blob: new Blob(s, { type: `application/x-ndjson` }),
      filename: l,
      seconds: r,
      count: t - this.first,
    };
  }
};
var we = class {
  constructor(e) {
    (this.bus = e), (this.active = !1), (this.count = 0), (this.bytes = 0), (this.last = null);
  }
  start(e = {}) {
    this.active ||
      ((this.last = null),
      (this.parts = []),
      (this.lines = []),
      (this.count = 0),
      (this.bytes = 0),
      (this.t0 = performance.now()),
      (this.startedAt = new Date()),
      (this.meta = {
        format: `carrot-vision3d-recording`,
        version: 1,
        created: this.startedAt.toISOString(),
        ...e,
      }),
      this.lines.push(JSON.stringify({ meta: this.meta })),
      (this.off = this.bus.on((e, t) => this.add(e, t))),
      (this.active = !0));
  }
  add(e, t) {
    let n = JSON.stringify(
      { t: Math.round(t - this.t0) / 1e3, service: e.service, decoded: e.decoded },
      ye,
    );
    this.lines.push(n),
      (this.count += 1),
      (this.bytes += n.length + 1),
      this.lines.length >= _e && this.pack();
  }
  pack() {
    this.lines.length &&
      (this.parts.push(
        new Blob(
          [
            this.lines.join(`
`) +
              `
`,
          ],
          { type: `application/x-ndjson` },
        ),
      ),
      (this.lines = []));
  }
  stop() {
    if (!this.active) return null;
    this.off?.(), (this.active = !1), this.pack();
    let e = new Blob(this.parts, { type: `application/x-ndjson` });
    this.parts = [];
    let t = this.startedAt,
      n = (e) => String(e).padStart(2, `0`),
      r = `carrot-rec-${t.getFullYear()}${n(t.getMonth() + 1)}${n(t.getDate())}-${n(t.getHours())}${n(t.getMinutes())}${n(t.getSeconds())}.jsonl`;
    return (this.last = { blob: e, filename: r }), this.last;
  }
  get elapsed() {
    return this.active ? (performance.now() - this.t0) / 1e3 : 0;
  }
  static async saveNative({ blob: e, filename: t }) {
    let n = window.CarrotNative;
    if (!n?.saveBegin(t)) throw Error(`saveBegin failed`);
    let r = 393216;
    for (let t = 0; t < e.size; t += r) {
      let i = new Uint8Array(await e.slice(t, t + r).arrayBuffer()),
        a = ``;
      for (let e = 0; e < i.length; e += 32768)
        a += String.fromCharCode.apply(null, i.subarray(e, e + 32768));
      if (!n.saveChunk(btoa(a))) throw Error(`saveChunk failed`);
    }
    let i = n.saveEnd();
    if (!i) throw Error(`saveEnd failed`);
    return i;
  }
  static download({ blob: e, filename: t }) {
    let n = URL.createObjectURL(e),
      r = document.createElement(`a`);
    (r.href = n),
      (r.download = t),
      document.body.appendChild(r),
      r.click(),
      r.remove(),
      setTimeout(() => URL.revokeObjectURL(n), 18e4);
  }
};
function P(e) {
  let t = e.trimStart(),
    n = {},
    r = [];
  try {
    let e = JSON.parse(t);
    Array.isArray(e.frames) && ((n = e.meta || {}), (r = e.frames));
  } catch {}
  if (!r.length)
    for (let e of t.split(`
`)) {
      if (!e.trim()) continue;
      let t = JSON.parse(e);
      t.meta ? (n = t.meta) : t.service && r.push(t);
    }
  if (
    ((r = r.filter((e) => Number.isFinite(e.t) && e.service && e.decoded)),
    r.sort((e, t) => e.t - t.t),
    !r.length)
  )
    throw Error(`녹화 파일에 프레임이 없습니다`);
  let i = r[0].t;
  if (i) for (let e of r) e.t -= i;
  return { meta: n, frames: r, duration: r[r.length - 1].t };
}
var Te = class {
  constructor(e, { url: t = null, file: n = null, rate: r = 1, loop: i = !0 } = {}) {
    (this.bus = e),
      (this.url = t),
      (this.file = n),
      (this.rate = [0.5, 1, 2].includes(r) ? r : 1),
      (this.loop = i),
      (this.stopped = !1),
      (this.rec = null),
      (this.timer = null),
      (this.error = null),
      (this.state = `loading`),
      (this.loops = 0);
  }
  get label() {
    return `녹화 재생`;
  }
  get connection() {
    if (this.error) return { state: `error`, text: `녹화 파일 오류: ${this.error}` };
    if (!this.rec)
      return {
        state: `waiting`,
        text: this.url || this.file ? `녹화 파일 읽는 중` : `녹화 파일을 설정에서 여세요`,
      };
    let e = (e) => `${Math.floor(e / 60)}:${String(Math.floor(e % 60)).padStart(2, `0`)}`;
    return {
      state: `replay`,
      text: `녹화 재생 ${this.rate}× · ${e(this.position)} / ${e(this.rec.duration)}`,
    };
  }
  async load() {
    let e;
    if (this.file) e = await Se(this.file);
    else if (this.url) {
      let t = await fetch(this.url);
      if (!t.ok) throw Error(`${t.status} ${this.url}`);
      e = await Se(await t.blob());
    } else return null;
    return (this.rec = P(e)), this.rec;
  }
  async start() {
    this.stopped = !1;
    try {
      this.rec || (await this.load());
    } catch (e) {
      (this.error = e.message || String(e)), (this.state = `error`);
      return;
    }
    this.rec &&
      !this.stopped &&
      ((this.state = `running`),
      (this.index = 0),
      (this.base = performance.now()),
      (this.offset = 0),
      (this.timer = setInterval(() => this.tick(), 5)));
  }
  stop() {
    (this.stopped = !0), clearInterval(this.timer), (this.timer = null), (this.state = `idle`);
  }
  get position() {
    return this.rec
      ? Math.min(
          this.rec.duration,
          this.offset + ((performance.now() - this.base) / 1e3) * this.rate,
        )
      : 0;
  }
  setRate(e) {
    [0.5, 1, 2].includes(e) &&
      ((this.offset = this.position), (this.base = performance.now()), (this.rate = e));
  }
  tick() {
    let e = this.rec.frames,
      t = performance.now();
    t - (this.lastTick ?? t) > 1e3 &&
      ((this.offset = e[Math.min(this.index, e.length - 1)].t), (this.base = t)),
      (this.lastTick = t);
    let n = this.offset + ((t - this.base) / 1e3) * this.rate,
      r = 0;
    for (; this.index < e.length && e[this.index].t <= n && r < 500; ) {
      let t = e[this.index++];
      this.bus.push({ t: t.t, service: t.service, decoded: t.decoded }), (r += 1);
    }
    if (this.index >= e.length) {
      if (!this.loop) {
        this.stop();
        return;
      }
      (this.loops += 1), (this.index = 0), (this.offset = 0), (this.base = performance.now());
    }
  }
};
var Ee = `carrot-vision3d.settings.v1`;
var De = {
  theme: `auto`,
  accent: d.ACCENT_DEFAULT,
  egoColor: d.EGO_COLORS[0].id,
  glass: !0,
  refract: !0,
  tracks: !1,
  showStationary: !1,
  hdLanePaint: false,
  debug: !1,
  host: ``,
  src: `live`,
  rate: 1,
  roadFlow: !0,
  centreLine: !0,
  automaticCamera: true,
  naviApp: `tmap`,
  layout: `auto`,
  egoModel: d.EGO_MODELS[0].id,
  egoColors: {},
  noise: d.NOISE.default,
  pathStyle: `accent`,
  quality: d.QUALITY.default,
  weather: !0,
  scenery: d.SCENERY.default,
};
function F(e) {
  return (d.EGO_COLORS.find((t) => t.id === e) || d.EGO_COLORS[0]).hex;
}
function Oe(e) {
  let t = String(e ?? ``)
    .trim()
    .toLowerCase();
  return !t || t.length > 253
    ? ``
    : /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(t)
      ? t
      : ``;
}
function I(e) {
  if (e === `localhost` || e.endsWith(`.local`)) return !0;
  let t = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(e);
  if (!t) return !1;
  let [n, r, i, a] = t.slice(1).map(Number);
  return [n, r, i, a].some((e) => e > 255)
    ? !1
    : n === 10 ||
        n === 127 ||
        (n === 172 && r >= 16 && r <= 31) ||
        (n === 192 && r === 168) ||
        (n === 169 && r === 254) ||
        (n === 100 && r >= 64 && r <= 127);
}
var L = {};
function ke(e, { lockHost: t = null } = {}) {
  let n = {};
  try {
    n = JSON.parse(localStorage.getItem(Ee) || `{}`) || {};
  } catch {
    n = {};
  }
  L = { ...n };
  let r = { ...De, ...n },
    i = e;
  if (
    (i.has(`theme`) && (r.theme = i.get(`theme`)),
    i.has(`accent`) && (r.accent = `#${i.get(`accent`).replace(`#`, ``)}`),
    i.has(`tracks`) && (r.tracks = i.get(`tracks`) === `1`),
    i.has(`debug`) && (r.debug = i.get(`debug`) === `1`),
    (r.host = Oe(r.host)),
    i.has(`host`))
  ) {
    let e = Oe(i.get(`host`));
    e && (I(e) || e === r.host)
      ? (r.host = e)
      : console.warn(
          `[settings] ignoring host from the link (not a local-network address):`,
          i.get(`host`),
        );
  }
  return (
    t && (r.host = Oe(t)),
    i.has(`rate`) && (r.rate = Number(i.get(`rate`)) || 1),
    [0.5, 1, 2].includes(r.rate) || (r.rate = 1),
    (r.accent = h(r.accent)),
    i.has(`glass`) && (r.glass = i.get(`glass`) !== `0`),
    (r.glass = r.glass !== !1),
    i.has(`refract`) && (r.refract = i.get(`refract`) !== `0`),
    (r.refract = r.refract !== !1),
    i.has(`ego`) && (r.egoModel = i.get(`ego`)),
    d.EGO_MODELS.some((e) => e.id === r.egoModel) || (r.egoModel = d.EGO_MODELS[0].id),
    (!r.egoColors || typeof r.egoColors != `object` || Array.isArray(r.egoColors)) &&
      (r.egoColors = {}),
    i.has(`ego`) &&
      n.egoModel !== r.egoModel &&
      (r.egoColor = r.egoColors[r.egoModel] || d.EGO_MODELS.find((e) => e.id === r.egoModel).color),
    d.EGO_COLORS.some((e) => e.id === r.egoColor) || (r.egoColor = d.EGO_COLORS[0].id),
    r.theme !== `auto` && !d.THEMES[r.theme] && (r.theme = `auto`),
    i.has(`layout`) && (r.layout = i.get(`layout`)),
    [`auto`, `tablet`, `phone`].includes(r.layout) || (r.layout = `auto`),
    i.has(`noise`) && (r.noise = i.get(`noise`)),
    d.NOISE.levels[r.noise] || (r.noise = d.NOISE.default),
    i.has(`path`) && (r.pathStyle = i.get(`path`)),
    [`accent`, `rainbow`].includes(r.pathStyle) || (r.pathStyle = `accent`),
    i.has(`weather`) && (r.weather = i.get(`weather`) !== `0`),
    (r.weather = r.weather !== !1),
    i.has(`scenery`) && (r.scenery = i.get(`scenery`)),
    [`full`, `trees`, `off`, `map`].includes(r.scenery) || (r.scenery = d.SCENERY.default),
    i.has(`quality`) && (r.quality = i.get(`quality`)),
    d.QUALITY.levels[r.quality] || (r.quality = d.QUALITY.default),
    r
  );
}
function Ae(e, t) {
  L[e] = t;
  try {
    localStorage.setItem(Ee, JSON.stringify(L));
  } catch {}
}
var R = (e) => document.getElementById(e);
var je = class {
  constructor(e, t) {
    (this.s = e),
      (this.h = t),
      (this.preview = new VehiclePreview({
        engine: {
          Renderer: ym,
          Scene: ma,
          Camera: zu,
          Box: ka,
          Vector: W,
          HemisphereLight: Su,
          DirectionalLight: Vu,
          Loader: fh,
        },
        models: d.EGO_MODELS,
        colors: d.EGO_COLORS,
        settings: e,
      })),
      (this.sheet = R(`sheet`)),
      (this.backdrop = R(`sheetBackdrop`)),
      R(`btnSettings`).addEventListener(`click`, () => this.open()),
      R(`btnCloseSettings`).addEventListener(`click`, () => this.close()),
      this.backdrop.addEventListener(`click`, () => this.close()),
      document.addEventListener(`keydown`, (e) => {
        e.key === `Escape` && !this.sheet.hidden && this.close();
      });
    for (let e of document.querySelectorAll(`[data-theme-opt]`))
      e.addEventListener(`click`, () => this.set(`theme`, e.dataset.themeOpt));
    for (let e of document.querySelectorAll(`[data-layout-opt]`))
      e.addEventListener(`click`, () => this.set(`layout`, e.dataset.layoutOpt));
    for (let e of document.querySelectorAll(`[data-noise-opt]`))
      e.addEventListener(`click`, () => this.set(`noise`, e.dataset.noiseOpt));
    for (let e of document.querySelectorAll(`[data-path-opt]`))
      e.addEventListener(`click`, () => this.set(`pathStyle`, e.dataset.pathOpt));
    for (let e of document.querySelectorAll(`[data-quality-opt]`))
      e.addEventListener(`click`, () => this.setQuality(e.dataset.qualityOpt));
    for (let e of document.querySelectorAll(`[data-scenery-opt]`))
      e.addEventListener(`click`, () => this.set(`scenery`, e.dataset.sceneryOpt));
    let n = R(`swatches`);
    for (let e of d.ACCENT_OPTIONS) {
      let t = document.createElement(`button`);
      (t.type = `button`),
        (t.className = `swatch`),
        t.setAttribute(`role`, `radio`),
        t.setAttribute(`aria-label`, `강조색 ${e}`),
        (t.dataset.accent = e),
        (t.style.background = e),
        t.addEventListener(`click`, () => this.set(`accent`, e)),
        n.appendChild(t);
    }
    let r = R(`egoModels`);
    for (let e of d.EGO_MODELS) {
      let t = document.createElement(`button`);
      (t.type = `button`),
        t.setAttribute(`role`, `radio`),
        (t.dataset.egoModel = e.id),
        (t.textContent = e.name),
        t.addEventListener(`click`, () => this.setEgoModel(e.id)),
        r.appendChild(t);
    }
    let i = R(`egoSwatches`);
    for (let e of d.EGO_COLORS) {
      let t = document.createElement(`button`);
      (t.type = `button`),
        (t.className = `swatch`),
        t.setAttribute(`role`, `radio`),
        t.setAttribute(`aria-label`, `내 차 색 ${e.name}`),
        (t.title = e.name),
        (t.dataset.ego = e.id),
        (t.style.background = e.hex),
        t.addEventListener(`click`, () => this.set(`egoColor`, e.id)),
        i.appendChild(t);
    }
    R(`optGlass`).addEventListener(`change`, (e) => this.set(`glass`, e.target.checked)),
      R(`optRefract`).addEventListener(`change`, (e) => this.set(`refract`, e.target.checked)),
      (R(`rowRefract`).hidden = !this.h.refractionSupported),
      R(`optTracks`).addEventListener(`change`, (e) => this.set(`tracks`, e.target.checked)),
      R("optHdLanePaint").addEventListener("change", e => this.set("hdLanePaint", e.target.checked)),
      R(`optStationary`).addEventListener(`change`, (e) =>
        this.set(`showStationary`, e.target.checked),
      ),
      R(`optFlow`).addEventListener(`change`, (e) => this.set(`roadFlow`, e.target.checked)),
      R('optAutomaticCamera').addEventListener('change', event => this.set('automaticCamera', event.target.checked)),
      R(`optCentre`).addEventListener(`change`, (e) => this.set(`centreLine`, e.target.checked)),
      R(`optWeather`).addEventListener(`change`, (e) => this.set(`weather`, e.target.checked)),
      R(`optDebug`).addEventListener(`change`, (e) => this.set(`debug`, e.target.checked));
    for (let e of document.querySelectorAll(`[data-src-opt]`))
      e.addEventListener(`click`, () => this.chooseSource(e.dataset.srcOpt));
    R(`btnFind`).addEventListener(`click`, () => this.h.onFind?.()),
      R(`btnApplyHost`).addEventListener(`click`, () => {
        let e = Oe(
          R(`optHost`)
            .value.trim()
            .replace(/^[a-z]+:\/\//i, ``)
            .replace(/[/?#].*$/, ``)
            .replace(/:\d+$/, ``),
        );
        R(`optHost`).setAttribute(`aria-invalid`, String(!e)),
          e
            ? ((R(`hostError`).hidden = !0),
              this.set(`host`, e),
              this.h.onSource(`live`, { host: e }))
            : (R(`hostError`).hidden = !1);
      }),
      R(`optFile`).addEventListener(`change`, (e) => {
        let t = e.target.files?.[0];
        t && this.h.onSource(`replay`, { file: t }), (e.target.value = ``);
      });
    for (let e of document.querySelectorAll(`[data-rate-opt]`))
      e.addEventListener(`click`, () => this.set(`rate`, Number(e.dataset.rateOpt)));
    R(`btnRec`).addEventListener(`click`, () => this.h.onRecord()),
      R(`btnRecSave`).addEventListener(`click`, () => this.h.onSaveAgain?.()),
      (this.srcKind = e.src),
      this.refresh();
  }
  open() {
    this.refresh(),
      (this.sheet.hidden = !1),
      (this.backdrop.hidden = !1),
      R(`btnCloseSettings`).focus(),
      this.preview.sync();
  }
  close() {
    (this.sheet.hidden = !0), (this.backdrop.hidden = !0), R(`btnSettings`).focus();
  }
  set(e, t) {
    (this.s[e] = t),
      Ae(e, t),
      this.h.onChange(e, t),
      this.refresh(),
      (e === `egoColor` || e === `egoModel`) && this.preview.sync();
  }
  setQuality(e) {
    let t = d.QUALITY.levels[e];
    if (t) {
      for (let [e, n] of [
        [`glass`, t.glass],
        [`refract`, t.refract],
        [`roadFlow`, t.roadFlow],
        [`scenery`, t.scenery],
      ])
        !(e === `scenery` && this.s.scenery === `map`) &&
          this.s[e] !== n &&
          ((this.s[e] = n), Ae(e, n), this.h.onChange(e, n));
      this.set(`quality`, e);
    }
  }
  setEgoModel(e) {
    let t = d.EGO_MODELS.find((t) => t.id === e);
    if (!t || e === this.s.egoModel) return;
    let n = { ...(this.s.egoColors || {}), [this.s.egoModel]: this.s.egoColor };
    (this.s.egoColors = n),
      Ae(`egoColors`, n),
      (this.s.egoColor = d.EGO_COLORS.some((t) => t.id === n[e]) ? n[e] : t.color),
      Ae(`egoColor`, this.s.egoColor),
      this.set(`egoModel`, e);
  }
  chooseSource(e) {
    (this.srcKind = e),
      e === `sim` && this.h.onSource(`sim`, {}),
      e === `live` && this.s.host
        ? this.h.onSource(`live`, { host: this.s.host })
        : e === `live` && this.h.onFind?.(),
      this.refresh();
  }
  setSourceKind(e) {
    (this.srcKind = e), this.refresh();
  }
  refresh() {
    let e = this.s;
    for (let t of document.querySelectorAll(`[data-theme-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.themeOpt === e.theme));
    for (let t of document.querySelectorAll(`[data-layout-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.layoutOpt === e.layout));
    for (let t of document.querySelectorAll(`[data-noise-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.noiseOpt === e.noise));
    for (let t of document.querySelectorAll(`[data-path-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.pathOpt === e.pathStyle));
    for (let t of document.querySelectorAll(`[data-quality-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.qualityOpt === e.quality));
    for (let t of document.querySelectorAll(`[data-scenery-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.sceneryOpt === e.scenery));
    for (let t of document.querySelectorAll(`[data-accent]`))
      t.setAttribute(
        `aria-checked`,
        String(t.dataset.accent.toLowerCase() === e.accent.toLowerCase()),
      );
    for (let e of document.querySelectorAll(`[data-src-opt]`))
      e.setAttribute(`aria-checked`, String(e.dataset.srcOpt === this.srcKind));
    for (let t of document.querySelectorAll(`[data-rate-opt]`))
      t.setAttribute(`aria-checked`, String(Number(t.dataset.rateOpt) === e.rate));
    for (let t of document.querySelectorAll(`[data-ego]`))
      t.setAttribute(`aria-checked`, String(t.dataset.ego === e.egoColor));
    for (let t of document.querySelectorAll(`[data-ego-model]`))
      t.setAttribute(`aria-checked`, String(t.dataset.egoModel === e.egoModel));
    (R(`optGlass`).checked = e.glass !== !1),
      (R(`optRefract`).checked = e.refract !== !1 && e.glass !== !1),
      (R(`optRefract`).disabled = e.glass === !1),
      (R(`optTracks`).checked = !!e.tracks),
      (R("optHdLanePaint").checked = e.hdLanePaint === true),
      (R(`optStationary`).checked = !!e.showStationary),
      (R(`optFlow`).checked = e.roadFlow !== !1),
      (R('optAutomaticCamera').checked = e.automaticCamera !== false),
      (R(`optCentre`).checked = e.centreLine !== !1),
      (R(`optWeather`).checked = e.weather !== !1),
      (R(`optDebug`).checked = !!e.debug),
      document.activeElement !== R(`optHost`) && (R(`optHost`).value = e.host || ``),
      (R(`srcLive`).hidden = this.srcKind !== `live`),
      (R(`btnFind`).hidden = !this.h.canFind?.()),
      (R(`srcReplay`).hidden = this.srcKind !== `replay`);
  }
  setRecording(e, t, n = !1) {
    let r = R(`btnRec`);
    (r.textContent = e ? `녹화 중지 · 파일 저장` : `녹화 시작`),
      r.classList.toggle(`rec-on`, e),
      (R(`recInfo`).textContent = t || ``),
      (R(`btnRecSave`).hidden = e || !n);
  }
  setReplayInfo(e) {
    R(`replayInfo`).textContent = e || ``;
  }
  setFound(e, t = [], n = ``) {
    let r = R(`findInfo`),
      i = R(`foundList`);
    if (
      ((R(`btnFind`).disabled = e === `searching`),
      i.replaceChildren(),
      (i.hidden = !0),
      (r.hidden = !1),
      e === `searching`)
    )
      r.textContent = `같은 네트워크에서 콤마를 찾는 중…`;
    else if (!t.length)
      r.textContent = `찾지 못했습니다. 콤마가 켜져 있고 같은 Wi-Fi(핫스팟)에 있는지 확인하세요.`;
    else if (t.length === 1) r.textContent = `콤마를 찾았습니다: ${t[0]}`;
    else {
      r.textContent = `콤마가 여러 대 보입니다. 연결할 기기를 고르세요.`;
      for (let e of t) {
        let t = document.createElement(`button`);
        (t.type = `button`),
          (t.className = e === n ? `btn tint` : `btn`),
          (t.textContent = e),
          t.addEventListener(`click`, () => {
            this.set(`host`, e), this.h.onSource(`live`, { host: e });
          }),
          i.appendChild(t);
      }
      i.hidden = !1;
    }
  }
};
const Re = "vendor";
var Ke = class {
  constructor(e, { host: t, port: n = d.LIVE_PORT, tracks: r = !1 } = {}) {
    (this.bus = e),
      (this.host = Oe(t)),
      (this.port = n),
      (this.tracks = r),
      (this.ws = null),
      (this.decoder = null),
      (this.state = `idle`),
      (this.attempt = 0),
      (this.reconnectTimer = null),
      (this.watchdog = null),
      (this.lastMsg = 0),
      (this.t0 = performance.now()),
      (this.decodeErrors = 0),
      (this.connects = 0),
      (this.hello = null),
      (this.stopped = !0),
      (this.paused = !1),
      (this.connectStarted = 0),
      (this.gotData = !1),
      (this.gen = 0),
      (this.rescue = {
        active: !1,
        tries: 0,
        ws: null,
        started: 0,
        hello: null,
        failed: !1,
        answered: !1,
      }),
      (this.quiet = !1),
      (this.rescues = 0);
  }
  get label() {
    return `실시간`;
  }
  get recovery() {
    return this.rescue.failed ? `failed` : this.rescue.active ? `retrying` : `ok`;
  }
  get connection() {
    let e = `${this.host}:${this.port}`;
    if (this.paused) return { state: `idle`, text: `comma · ${e} · 일시 중지` };
    if (this.rescue.active)
      return {
        state: this.ws ? `live` : `connecting`,
        idle: this.rescue.answered,
        text: `comma · ${e} · 다시 연결하는 중`,
      };
    switch (this.state) {
      case `live`:
        return {
          state: `live`,
          text: `comma · ${e} · 연결됨${Re === `vendor` ? ` (내장 디코더)` : ``}`,
        };
      case `open`: {
        let t = this.decodeErrors > 0 && this.gotData;
        return {
          state: `open`,
          idle: !t,
          text: t
            ? `comma · ${e} · 데이터를 해석하지 못함 (디코더 버전 불일치)`
            : `comma · ${e} · 데이터 대기`,
        };
      }
      case `connecting`:
        return { state: `connecting`, idle: this.quiet, text: `comma · ${e} · 연결 중` };
      case `waiting`:
        return {
          state: `waiting`,
          idle: this.quiet,
          text: `comma · ${e} · 연결 대기 중 (${Math.ceil(this.nextIn / 1e3)}초 후 재시도)`,
        };
      default:
        return {
          state: `idle`,
          text: this.host ? `comma · ${e}` : `콤마 IP를 설정에서 입력하세요`,
        };
    }
  }
  get nextIn() {
    return Math.max(0, (this.nextAt || 0) - performance.now());
  }
  services() {
    let e = this.tracks ? [...d.SERVICES, d.TRACK_SERVICE] : [...d.SERVICES];
    return this.skipOptional ? e : [...e, ...d.OPTIONAL_SERVICES];
  }
  async start() {
    (this.stopped = !1),
      this.host
        ? (location.protocol === `https:` &&
            console.warn(
              `[live] page is https: the browser will block ws:// (mixed content). Serve over http.`,
            ),
          (this.state = `connecting`),
          clearInterval(this.watchdog),
          (this.watchdog = setInterval(() => this.checkSilence(), 200)),
          this.connect())
        : (this.state = `idle`);
  }
  url() {
    let e = new URLSearchParams({ services: this.services().join(`,`) });
    return `ws://${this.host}:${this.port}/ws/compact_state?${e.toString()}`;
  }
  async connect() {
    if (this.stopped) return;
    let e = ++this.gen;
    if (((this.reconnectTimer = null), (this.state = `connecting`), !this.decoder)) {
      try {
        this.decoder = compactDecoder;
      } catch (t) {
        console.error(`[live] no decoder`, t), e === this.gen && this.scheduleReconnect();
        return;
      }
      if (this.stopped || e !== this.gen) return;
    }
    if (this.ws) {
      let e = this.ws;
      this.detach(e);
      try {
        e.close();
      } catch {}
    }
    this.dropCandidate(), (this.rescue.active = !1);
    let t;
    try {
      t = new WebSocket(this.url());
    } catch (e) {
      console.warn(`[live] WebSocket failed`, e), this.scheduleReconnect();
      return;
    }
    (t.binaryType = `arraybuffer`),
      (this.ws = t),
      (this.connects += 1),
      (this.connectStarted = performance.now()),
      (this.gotData = !1),
      (t.onopen = () => {
        (this.state = `open`),
          (this.lastMsg = performance.now());
      }),
      this.wire(t);
  }
  wire(e) {
    (e.onmessage = (e) => this.onMessage(e)),
      (e.onerror = () => {}),
      (e.onclose = () => {
        this.state !== `open` &&
          !this.gotData &&
          d.OPTIONAL_SERVICES.length &&
          (this.skipOptional = !this.skipOptional);
        let t = this.gotData;
        this.state === `connecting` && (this.quiet = !1),
          this.detach(e),
          this.stopped ||
            this.rescue.active ||
            (t && !this.rescue.failed ? this.startRescue() : this.scheduleReconnect());
      });
  }
  onMessage(e) {
    let t = performance.now();
    if (((this.lastMsg = t), typeof e.data == `string`)) {
      try {
        this.hello = JSON.parse(e.data);
      } catch {}
      return;
    }
    (this.gotData = !0),
      (this.quiet = !1),
      (this.rescue.active || this.rescue.failed) && this.endRescue();
    let n;
    try {
      n = this.decoder.decodeFrames(e.data);
    } catch (e) {
      (this.decodeErrors += 1),
        this.decodeErrors < 5 && console.warn(`[live] decode error`, e);
      return;
    }
    this.state !== `live` &&
      ((this.state = `live`),
      (this.attempt = 0),
      this.skipOptional && !this.optionalProbed && this.probeOptional());
    let r = (t - this.t0) / 1e3;
    for (let e of n) this.bus.push({ t: r, service: e.service, decoded: e.decoded }, t);
  }
  checkSilence() {
    let e = performance.now();
    if (this.rescue.active) {
      this.stepRescue(e);
      return;
    }
    let t = this.ws;
    t &&
      (t.readyState === WebSocket.CONNECTING
        ? e - this.connectStarted > d.WS_CONNECT_TIMEOUT_MS &&
          ((this.quiet = !1), this.dropAndReconnect(t))
        : t.readyState === WebSocket.OPEN &&
          (this.gotData
            ? e - this.lastMsg > d.STALL.silenceMs && this.startRescue()
            : e - this.lastMsg > d.WS_IDLE_TIMEOUT_MS && this.dropAndReconnect(t)));
  }
  startRescue() {
    let e = this.rescue;
    e.active ||
      this.stopped ||
      ((e.active = !0),
      (e.tries = 0),
      (e.started = 0),
      (e.failed = !1),
      (e.answered = !1),
      this.ws || (this.state = `connecting`),
      this.stepRescue(performance.now()));
  }
  stepRescue(e) {
    let t = d.STALL,
      n = this.rescue;
    if (e - n.started < t.tryMs) return;
    if ((this.dropCandidate(), n.tries >= t.tries)) {
      (n.active = !1),
        (n.failed = !0),
        (this.quiet = n.answered),
        (this.attempt = 0),
        this.ws ? this.dropAndReconnect(this.ws) : this.scheduleReconnect();
      return;
    }
    (n.tries += 1), (n.started = e), (n.hello = null);
    let r;
    try {
      r = new WebSocket(this.url());
    } catch {
      return;
    }
    (r.binaryType = `arraybuffer`),
      (n.ws = r),
      (r.onmessage = (e) => {
        if (typeof e.data == `string`) {
          n.answered = !0;
          try {
            n.hello = JSON.parse(e.data);
          } catch {}
          return;
        }
        let t = this.ws;
        if (((n.ws = null), t)) {
          this.detach(t);
          try {
            t.close();
          } catch {}
        }
        (this.ws = r),
          this.wire(r),
          (this.connects += 1),
          (this.rescues += 1),
          (this.connectStarted = performance.now()),
          n.hello && (this.hello = n.hello),
          this.onMessage(e);
      }),
      (r.onerror = () => {}),
      (r.onclose = () => {
        n.ws === r && this.dropCandidate();
      });
  }
  dropCandidate() {
    let e = this.rescue.ws;
    if (e) {
      (this.rescue.ws = null), (e.onopen = e.onmessage = e.onerror = e.onclose = null);
      try {
        e.close();
      } catch {}
    }
  }
  endRescue() {
    this.dropCandidate();
    let e = this.rescue;
    (e.active = !1), (e.failed = !1), (e.tries = 0), (e.started = 0), (e.answered = !1);
  }
  probeOptional() {
    this.optionalProbed = !0;
    let e;
    try {
      e = new WebSocket(
        `ws://${this.host}:${this.port}/ws/compact_state?services=${d.OPTIONAL_SERVICES.join(`,`)}`,
      );
    } catch {
      return;
    }
    let t = (t) => {
      e.onopen = e.onclose = e.onerror = null;
      try {
        e.close();
      } catch {}
      t &&
        !this.stopped &&
        this.skipOptional &&
        ((this.skipOptional = !1), this.ws && ((this.attempt = 0), this.dropAndReconnect(this.ws)));
    };
    (e.onopen = () => t(!0)), (e.onclose = () => t(!1)), (e.onerror = () => {});
  }
  dropAndReconnect(e) {
    this.detach(e);
    try {
      e.close();
    } catch {}
    this.scheduleReconnect();
  }
  pause() {
    this.stopped || this.paused || (this.stop(), (this.paused = !0));
  }
  resume() {
    this.paused && ((this.paused = !1), (this.attempt = 0), this.start());
  }
  detach(e) {
    e &&
      ((e.onopen = e.onmessage = e.onerror = e.onclose = null), this.ws === e && (this.ws = null));
  }
  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    let e = d.RECONNECT_DELAYS_MS,
      t = e[Math.min(this.attempt, e.length - 1)];
    (this.attempt += 1),
      (this.state = `waiting`),
      (this.nextAt = performance.now() + t),
      (this.reconnectTimer = setTimeout(() => this.connect(), t));
  }
  setTracks(e) {
    (e = !!e),
      e !== this.tracks &&
        ((this.tracks = e), this.ws && ((this.attempt = 0), this.dropAndReconnect(this.ws)));
  }
  stop() {
    (this.stopped = !0),
      (this.paused = !1),
      clearTimeout(this.reconnectTimer),
      (this.reconnectTimer = null),
      clearInterval(this.watchdog),
      (this.watchdog = null),
      this.endRescue();
    let e = this.ws;
    this.detach(e);
    try {
      e?.close();
    } catch {}
    this.state = `idle`;
  }
};
var qe = d.RADAR_TO_CAMERA_M;
function z(e) {
  return typeof e == `number` && Number.isFinite(e);
}
function Je(e, t = 0) {
  return z(e) ? e : t;
}
function Ye(e) {
  return Array.isArray(e) ? e[0] : e;
}
function Xe(e, t, n, r) {
  return r ? ((r.x = -t), (r.y = n), (r.z = -e), r) : { x: -t, y: n, z: -e };
}
var Ze = [`normal`, `userPrompt`, `critical`];
var Qe = [`off`, `preLaneChange`, `laneChangeStarting`, `laneChangeFinishing`];
var $e = [`none`, `left`, `right`];
var et = [`aggressive`, `standard`, `relaxed`, `moreRelaxed`];
var tt = [
  `unknown`,
  `park`,
  `drive`,
  `neutral`,
  `reverse`,
  `sport`,
  `low`,
  `brake`,
  `eco`,
  `manumatic`,
];
var nt = {
  unknown: ``,
  park: `P`,
  drive: `D`,
  neutral: `N`,
  reverse: `R`,
  sport: `S`,
  low: `L`,
  brake: `B`,
  eco: `E`,
  manumatic: `M`,
};
function rt(e, t) {
  if (z(e)) return e >= 0 && e < t.length ? Math.trunc(e) : 0;
  let n = String(e ?? ``)
      .split(`.`)
      .pop()
      .replace(/_/g, ``)
      .toLowerCase(),
    r = t.findIndex((e) => e.toLowerCase() === n);
  return r < 0 ? 0 : r;
}
function it(e) {
  if (!e) return null;
  let t = Je(e.vEgo),
    n = z(e.vEgoCluster) && e.vEgoCluster > 0.05 ? e.vEgoCluster : t,
    r = e.vCruiseCluster,
    i = tt[rt(e.gearShifter, tt)];
  return {
    vEgo: t,
    speedKph: Math.max(0, n * 3.6),
    cruiseKph: z(r) && r > 0 && r < 250 ? r : null,
    steerDeg: Je(e.steeringAngleDeg),
    gear: nt[i] ?? ``,
    leftBlinker: !!e.leftBlinker,
    rightBlinker: !!e.rightBlinker,
    leftBlindspot: !!e.leftBlindspot,
    rightBlindspot: !!e.rightBlindspot,
    brakeLights: !!e.brakeLights,
    useLaneLineSpeed: Je(e.useLaneLineSpeed),
  };
}
function at(e) {
  return e
    ? {
        enabled: !!e.enabled,
        alertStatus: rt(e.alertStatus, Ze),
        alertText1: String(e.alertText1 || ``).trim(),
        alertText2: String(e.alertText2 || ``).trim(),
        personality: rt(e.personality, et),
      }
    : null;
}
function ot(e) {
  return e
    ? { state: rt(e.laneChangeState, Qe), dir: rt(e.laneChangeDirection, $e) }
    : { state: 0, dir: 0 };
}
function st(e) {
  let t = Ye(e?.height);
  return {
    height: z(t) && t > 0.5 && t < 3 ? t : d.DEFAULT_CAMERA_HEIGHT_M,
    status:
      typeof e?.calStatus == `string`
        ? e.calStatus
        : [`uncalibrated`, `calibrated`, `invalid`, `recalibrating`][Je(e?.calStatus, 0)] ||
          `uncalibrated`,
    perc: z(e?.calPerc) ? e.calPerc : null,
    known: !!e,
  };
}
function ct(e) {
  if (!e) return null;
  let t = Je(e.nRoadLimitSpeed),
    n = Je(e.xSpdType, -1),
    r = Je(e.xSpdDist),
    i = Je(e.xSpdLimit),
    a = Je(e.xTurnInfo, -1),
    o = Je(e.xDistToTurn);
  return {
    active: Je(e.activeCarrot) > 0,
    roadLimitKph: t > 0 && t < 200 ? t : null,
    camera:
      n >= 0 && r > 0
        ? {
            type: n,
            limitKph: i > 0 ? i : null,
            distM: r,
            descr: String(e.szSdiDescr || ``).trim(),
          }
        : null,
    turn: a > 0 && o > 0 ? { code: a, distM: o, text: String(e.szTBTMainText || ``).trim() } : null,
    roadName: String(e.szPosRoadName || ``).trim(),
    dest:
      Je(e.nGoPosDist) > 0 ? { distM: e.nGoPosDist, timeS: Math.max(0, Je(e.nGoPosTime)) } : null,
  };
}
var lt = 111320;
function ut(e) {
  if (!e || !e.connected) return null;
  let t = e.vehicle,
    n = e.route,
    r = e.navigationStatus;
  if (
    !t?.present ||
    !n?.present ||
    !Array.isArray(n.polyline) ||
    n.polyline.length < 2 ||
    (r && (!r.guidanceActive || r.offRoute))
  )
    return null;
  let i = t.latitude,
    a = t.longitude,
    o = t.headingDeg;
  if (!z(i) || !z(a) || !z(o) || (i === 0 && a === 0)) return null;
  let s = (o * Math.PI) / 180,
    c = Math.sin(s),
    l = Math.cos(s),
    u = lt * Math.cos((i * Math.PI) / 180),
    d = [];
  for (let e of n.polyline) {
    if (!z(e?.latitude) || !z(e?.longitude)) continue;
    let t = (e.latitude - i) * lt,
      n = (e.longitude - a) * u;
    d.push({ xf: n * c + t * l, yl: t * c - n * l });
  }
  return d.length > 1 ? { pts: d, remainingM: Je(n.remainingDistanceM) } : null;
}
function dt(e) {
  let t = e?.vehicle;
  return !e?.connected ||
    !t?.present ||
    !z(t.latitude) ||
    !z(t.longitude) ||
    (t.latitude === 0 && t.longitude === 0)
    ? null
    : Math.abs(t.latitude) <= 90 && Math.abs(t.longitude) <= 180
      ? { lat: t.latitude, lon: t.longitude }
      : null;
}
function ft(e) {
  let t = e?.xPosLat,
    n = e?.xPosLon;
  return !z(t) || !z(n) || (Math.abs(t) < 1e-6 && Math.abs(n) < 1e-6)
    ? null
    : Math.abs(t) <= 90 && Math.abs(n) <= 180
      ? { lat: t, lon: n }
      : null;
}
function ht(e) {
  return readNavigationRoad(e);
}
function gt(e) {
  let t = e?.trafficState,
    n = typeof t == `string` ? t.toLowerCase() : t;
  return n === 1 || n === `red` ? `red` : n === 2 || n === `green` ? `green` : null;
}
function _t(e, t) {
  let n = Array.isArray(e?.x) ? e.x : [],
    r = Array.isArray(e?.y) ? e.y : [],
    i = Array.isArray(e?.z) ? e.z : [],
    a = Math.min(n.length, r.length),
    o = [],
    s = [],
    c = [];
  for (let e = 0; e < a; e += 1) {
    let a = n[e],
      l = r[e];
    if (!z(a) || !z(l) || (o.length && a - qe <= o[o.length - 1])) continue;
    o.push(a - qe), s.push(-l);
    let u = i[e];
    c.push(d.USE_MODEL_Z && z(u) ? t - u + d.GROUND_LIFT_M : d.GROUND_LIFT_M);
  }
  return { xf: o, yl: s, zu: c };
}
function vt(
  e,
  { height: t = d.DEFAULT_CAMERA_HEIGHT_M, lateralPlan: n = null, laneMode: r = !1 } = {},
) {
  if (!e) return null;
  let i = Array.isArray(e.laneLineProbs) ? e.laneLineProbs : [],
    a = (Array.isArray(e.laneLines) ? e.laneLines : []).map((e, n) => ({
      ..._t(e, t),
      prob: Math.max(0, Math.min(1, Je(i[n]))),
      index: n,
    })),
    o = Array.isArray(e.roadEdgeStds) ? e.roadEdgeStds : [],
    s = (Array.isArray(e.roadEdges) ? e.roadEdges : []).map((e, n) => ({
      ..._t(e, t),
      std: Je(o[n], 1),
      index: n,
    })),
    c = r && n ? _t(n.position, t) : null;
  return {
    lanes: a,
    edges: s,
    path: c && c.xf.length > 2 ? c : _t(e.position, t),
    vModel: Je(Ye(e.velocity?.x), NaN),
  };
}
function yt(e, t) {
  let n = Array.isArray(e?.leadsV3) ? e.leadsV3 : [],
    r = Je(Ye(e?.velocity?.x), t),
    i = [];
  return (
    n.forEach((e, t) => {
      let n = Ye(e?.x),
        a = Ye(e?.y);
      if (!z(n) || !z(a) || Je(e?.prob) < d.MODEL_LEAD_MIN_PROB) return;
      let o = n - qe,
        s = -a;
      if (i.some((e) => Math.abs(e.xf - o) < 4 && Math.abs(e.yl - s) < 1.5)) return;
      let c = Je(Ye(e?.v), NaN);
      i.push({
        id: null,
        xf: o,
        yl: s,
        vRel: z(c) ? c - r : 0,
        lead: +(t === 0),
        radar: !1,
        vision: !0,
        source: `vision`,
        prob: Je(e?.prob),
      });
    }),
    i
  );
}
function Dt(e, t, n, r) {
  let i = r;
  for (; i < e.length - 2 && e[i + 1] < n; ) i += 1;
  let a = e[i + 1] - e[i],
    o = a > 1e-6 ? (n - e[i]) / a : 0;
  return { v: t[i] + (t[i + 1] - t[i]) * o, k: i };
}
function Ot(e, t = d.GEO_SMOOTH) {
  let n = Math.max(0, Math.min(1, (e - t.nearM) / (t.farM - t.nearM))),
    r = t.alphaNear + (t.alphaFar - t.alphaNear) * (n * n * (3 - 2 * n));
  return { alpha: r, beta: (r * r) / (2 - r) };
}
var kt = class {
  constructor(e) {
    let t = e.length;
    (this.y = new Float64Array(t)),
      (this.v = new Float64Array(t)),
      (this.z = new Float64Array(t)),
      (this.seen = new Float64Array(t).fill(-1 / 0)),
      (this.t = -1 / 0);
  }
};
var At = class {
  constructor(e = d.GEO_SMOOTH) {
    (this.S = e),
      (this.grid = e.grid),
      (this.gains = this.grid.map((t) => Ot(t, e))),
      (this.jumpAt = this.grid.reduce(
        (t, n, r) => (Math.abs(n - e.jumpAtM) < Math.abs(this.grid[t] - e.jumpAtM) ? r : t),
        0,
      )),
      (this.lines = new Map());
  }
  reset() {
    this.lines.clear();
  }
  push(e, t) {
    return (
      e && {
        ...e,
        lanes: e.lanes.map((e, n) => this.line(`lane${n}`, e, t)),
        edges: e.edges.map((e, n) => this.line(`edge${n}`, e, t)),
        path: this.line(`path`, e.path, t),
      }
    );
  }
  line(e, t, n) {
    let r = this.S,
      i = this.grid,
      a = t?.xf;
    if (!a || a.length < 2) return this.lines.delete(e), t;
    let o = this.lines.get(e);
    o || ((o = new kt(i)), this.lines.set(e, o));
    let s = a[a.length - 1],
      c = n - o.t,
      l = Math.max(r.minStepS, Math.min(r.maxStepS, c / 1e3)),
      u = !(c < r.gapMs),
      d = this.jumpAt;
    !u &&
      i[d] >= a[0] &&
      i[d] <= s &&
      o.seen[d] === o.t &&
      Math.abs(Dt(a, t.yl, i[d], 0).v - o.y[d]) > r.jumpM &&
      (u = !0);
    let f = [],
      p = [],
      m = [],
      h = 0;
    for (let e = 0; e < i.length; e += 1) {
      let c = i[e];
      if (c < a[0] - 1e-6) continue;
      if (c > s + 1e-6) break;
      let d = Dt(a, t.yl, c, h);
      h = d.k;
      let g = Dt(a, t.zu, c, h).v;
      if (u || n - o.seen[e] > r.gapMs) (o.y[e] = d.v), (o.v[e] = 0), (o.z[e] = g);
      else {
        let t = this.gains[e],
          n = o.y[e] + o.v[e] * l,
          i = d.v - n;
        (o.y[e] = n + t.alpha * i),
          (o.v[e] = Math.max(-r.maxRateMps, Math.min(r.maxRateMps, o.v[e] + (t.beta * i) / l))),
          (o.z[e] += t.alpha * (g - o.z[e]));
      }
      (o.seen[e] = n), f.push(c), p.push(o.y[e]), m.push(o.z[e]);
    }
    if (((o.t = n), f.length < 2)) return t;
    let g = f.length - 1;
    if (s - f[g] > 0.5) {
      let e = Dt(a, t.yl, f[g], 0).v;
      f.push(s), p.push(p[g] + (t.yl[a.length - 1] - e)), m.push(t.zu[a.length - 1]);
    }
    return { ...t, xf: f, yl: p, zu: m };
  }
};
var jt = 8;
function Mt(e, t) {
  let n = e.xf,
    r = e.yl,
    i = n.length;
  if (t <= n[0]) {
    let e = Math.min(3, i - 1);
    return r[0] + ((r[e] - r[0]) / Math.max(0.001, n[e] - n[0])) * (t - n[0]);
  }
  if (t >= n[i - 1]) return r[i - 1];
  let a = 0,
    o = i - 1;
  for (; o - a > 1; ) {
    let e = (a + o) >> 1;
    n[e] <= t ? (a = e) : (o = e);
  }
  return r[a] + (r[o] - r[a]) * ((t - n[a]) / (n[o] - n[a]));
}
function Nt(e, t, n = d) {
  let r = Math.abs(t),
    [i, a] = n.TURN_SPEED_MPS,
    o = Math.max(0, Math.min(1, (r - i) / (a - i))),
    s = (n.TURN_MAX_DEG * Math.PI) / 180;
  return Math.max(-s, Math.min(s, Math.atan2(e, Math.max(5, r)))) * o * o * (3 - 2 * o);
}
var Pt = class {
  constructor(e = d) {
    (this.cfg = e),
      (this.tracks = new Map()),
      (this.anonSeq = 1),
      (this.showStationary = e.SHOW_STATIONARY),
      (this.noise = e.NOISE.levels[e.NOISE.default]),
      (this.stats = { visible: 0, hiddenStationary: 0, filtered: 0, total: 0 }),
      (this.lastSampleAt = 0),
      (this.lastIngest = 0);
  }
  reset() {
    this.tracks.clear(), (this.lastIngest = 0);
  }
  setNoise(e) {
    this.noise = this.cfg.NOISE.levels[e] || this.cfg.NOISE.levels[this.cfg.NOISE.default];
  }
  ingest(e, t, n, r = null) {
    let i = this.cfg,
      a = r ? (e) => r(Math.min(e, i.REF_MAX_M)) : null,
      o = new Set(),
      s = [];
    this.lastIngest = t;
    for (let t of e) t.d = t.onPath ? 0 : t.yl - (a ? a(t.xf) : 0);
    if (!!r !== this.hadRef) {
      this.hadRef = !!r;
      for (let e of this.tracks.values()) e.hist.length = 0;
    }
    this.presentIds = new Set(e.filter((e) => e.id).map((e) => e.id));
    for (let r of e)
      if (r.id) {
        let e = this.tracks.get(r.id);
        e || (e = this.adopt(r, t, o) || this.create(r.id, r, t)),
          this.update(e, r, t, n),
          o.add(e);
      } else s.push(r);
    let c = [];
    for (let e of s)
      for (let n of this.tracks.values()) {
        if (!n.anon || o.has(n)) continue;
        let r = (t - n.fT) / 1e3,
          a = (e.xf - (n.fx + n.fvx * r)) / i.ASSOC_GATE_X,
          s = (e.d - (n.fy + n.fvy * r)) / i.ASSOC_GATE_Y,
          l = a * a + s * s;
        l < 1 && c.push({ o: e, t: n, cost: l });
      }
    c.sort((e, t) => e.cost - t.cost);
    let l = new Set();
    for (let e of c)
      l.has(e.o) || o.has(e.t) || (l.add(e.o), o.add(e.t), this.update(e.t, e.o, t, n));
    for (let e of s) {
      if (l.has(e)) continue;
      let r = `v${this.anonSeq++}`,
        i = this.adopt(e, t, o) || this.create(r, e, t, !0);
      this.update(i, e, t, n), o.add(i);
    }
    let u = [...o].find((e) => e.lead === 1);
    if (u) for (let e of this.tracks.values()) e !== u && e.lead === 1 && (e.lead = 0);
    let d = i.COAST_MS + i.FADE_MS + 1e3;
    for (let e of [...this.tracks.values()]) t - e.lastRx > d && this.tracks.delete(e.id);
  }
  adopt(e, t, n) {
    let r = this.cfg,
      i = null,
      a = 1;
    for (let o of this.tracks.values()) {
      if (
        n.has(o) ||
        t - o.lastRx > r.COAST_MS ||
        o.lastRx === t ||
        this.presentIds?.has(o.id) ||
        Math.abs((e.vRel || 0) - o.fvx) > r.MOVING_ABS_SPEED
      )
        continue;
      let s = (t - o.fT) / 1e3,
        c = (e.xf - (o.fx + o.fvx * s)) / r.ASSOC_GATE_X,
        l = (e.d - (o.fy + o.fvy * s)) / r.ASSOC_GATE_Y,
        u = c * c + l * l;
      u < a && ((i = o), (a = u));
    }
    if (!i) return null;
    let o = e.id || `v${this.anonSeq++}`;
    return this.tracks.delete(i.id), (i.id = o), (i.anon = !e.id), this.tracks.set(o, i), i;
  }
  create(e, t, n, r = !1) {
    let i = {
      id: e,
      anon: r,
      created: n,
      lastRx: n,
      fx: t.xf,
      fy: t.d,
      fvx: t.vRel || 0,
      fvy: 0,
      fT: n,
      hist: [],
      n: 0,
      noise: 0.12,
      cusumP: 0,
      cusumN: 0,
      moveUntil: 0,
      px: t.xf,
      py: t.d,
      pvx: t.vRel || 0,
      pvy: 0,
      pInit: !1,
      opacity: 0,
      leadBlend: 0,
      lead: 0,
      source: t.source,
      vAbs: 0,
      movingN: 0,
      noisy: !1,
      pending: !1,
      outside: !0,
      flipMs: 0,
      overlapUntil: 0,
      everShown: !1,
      leadProxy: !1,
      keptOut: !1,
      turnV: 0,
      my: t.d,
      everMoving: !1,
      stationary: !1,
      hidden: !1,
      lost: !1,
    };
    return this.tracks.set(e, i), i;
  }
  update(e, t, n, r) {
    let i = this.cfg,
      a = Math.max(0, Math.min(0.5, (n - e.fT) / 1e3)),
      o = e.fx + e.fvx * a,
      s = e.fy + e.fvy * a,
      c = Number.isFinite(t.vRel) ? t.vRel : e.fvx;
    if (
      !e.hist.length ||
      Math.abs(t.xf - o) > i.JUMP_RESET_M ||
      Math.abs(t.d - s) > i.JUMP_RESET_M / 2
    )
      (e.fx = t.xf),
        (e.fy = t.d),
        (e.fvx = c),
        (e.fvy = 0),
        (e.my = t.d),
        (e.hist.length = 0),
        (e.n = 0),
        (e.cusumP = 0),
        (e.cusumN = 0),
        (e.pInit = !1),
        (e.keptOut = !1);
    else {
      (e.n += 1),
        (e.my += i.FILTER_ALPHA_Y_FAST * (t.d - e.my)),
        (e.fx = o + i.FILTER_ALPHA_X * (t.xf - o)),
        (e.fvx = 0.5 * e.fvx + 0.5 * c);
      let r = t.d - s;
      e.noise += 0.03 * (Math.min(Math.abs(r), 3 * e.noise + 0.05) - e.noise);
      let l = i.CUSUM_FLOOR_M + i.CUSUM_FLOOR_PER_M * Math.max(0, o),
        u = Math.max(l, i.CUSUM_SLACK * e.noise + 0.01),
        d = Math.max(i.CUSUM_FLOOR_LIMIT * l, i.CUSUM_LIMIT * e.noise + 0.06);
      (e.cusumP = Math.min(2 * d, Math.max(0, e.cusumP + r - u))),
        (e.cusumN = Math.min(2 * d, Math.max(0, e.cusumN - r - u))),
        (Math.max(e.cusumP, e.cusumN) > d || (e.moveUntil > n && Math.abs(e.fvy) > 0.35)) &&
          (e.moveUntil = n + 700);
      let f = Math.max(0, Math.min(1, (e.moveUntil - n) / 400)),
        p = i.FILTER_ALPHA_Y + (i.FILTER_ALPHA_Y_FAST - i.FILTER_ALPHA_Y) * f,
        m = i.FILTER_BETA_Y + (i.FILTER_BETA_Y_FAST - i.FILTER_BETA_Y) * f;
      (e.fy = s + (e.n < 8 ? Math.max(p, 1 / (e.n + 1)) : p) * r),
        a > 0.001 && (e.fvy = Math.max(-2.5, Math.min(2.5, e.fvy + (m * r) / a))),
        (e.fvy *= 1 - 0.12 * (1 - f));
    }
    (e.fT = n),
      (e.lastRx = n),
      (e.lost = !1),
      e.hist.push({ t: n, x: e.fx, y: e.fy, vx: e.fvx, vy: e.fvy }),
      e.hist.length > jt && e.hist.shift(),
      (e.lead = t.lead || 0),
      (e.source = t.source),
      (e.vAbs = r + c),
      Math.abs(e.vAbs) > i.MOVING_ABS_SPEED
        ? ((e.movingN += 1), e.movingN >= i.MOVING_CONFIRM && (e.everMoving = !0))
        : (e.movingN = 0),
      (e.stationary = Math.abs(e.vAbs) < i.STATIONARY_ABS_SPEED);
  }
  sample(e, t = null, n = null) {
    let r = this.cfg,
      i = this.lastSampleAt ? Math.min(0.1, (e - this.lastSampleAt) / 1e3) : 1 / 60;
    this.lastSampleAt = e;
    let a = e - r.INTERP_DELAY_MS,
      o = (i * 1e3) / r.FADE_MS,
      s = r.SPRING_OMEGA,
      c = [],
      l = [],
      u = 0,
      d = 0,
      f = 0;
    for (let t of [...this.tracks.values()]) {
      let o = t.hist;
      if (!o.length) {
        this.tracks.delete(t.id);
        continue;
      }
      let c,
        u,
        d,
        f,
        p = o[o.length - 1];
      if (a <= o[0].t) (c = o[0].x), (u = o[0].y), (d = o[0].vx), (f = o[0].vy);
      else if (a >= p.t) {
        let n = a - p.t;
        (this.lastIngest - t.lastRx > r.COAST_MS || e - this.lastIngest > r.STALL.showMs) &&
          (t.lost = !0);
        let i = Math.min(n, r.COAST_MS) / 1e3,
          o = r.NOISE.coastMaxM;
        (c = p.x + Math.max(-o, Math.min(o, p.vx * i))),
          (u = p.y + p.vy * i),
          (d = p.vx),
          (f = p.vy);
      } else {
        let e = o.length - 2;
        for (; e > 0 && o[e].t > a; ) --e;
        let t = o[e],
          n = o[e + 1],
          r = (a - t.t) / Math.max(0.001, n.t - t.t);
        (c = t.x + (n.x - t.x) * r),
          (u = t.y + (n.y - t.y) * r),
          (d = t.vx + (n.vx - t.vx) * r),
          (f = t.vy + (n.vy - t.vy) * r);
      }
      t.pInit
        ? ((t.pvx += (s * s * (c - t.px) + 2 * s * (d - t.pvx)) * i),
          (t.pvy += (s * s * (u - t.py) + 2 * s * (f - t.pvy)) * i),
          (t.px += t.pvx * i),
          (t.py += t.pvy * i),
          (t.turnV += (t.pvy - t.turnV) * (1 - Math.exp(-i / r.TURN_TAU_S))))
        : ((t.px = c), (t.py = u), (t.pvx = d), (t.pvy = f), (t.pInit = !0), (t.turnV = 0)),
        (t.marker = t.stationary && !t.everMoving && !t.lead),
        (t.hidden = !this.showStationary && t.marker),
        (t.noisy = this.isNoise(t, e, n, i * 1e3)),
        l.push(t);
    }
    for (let e of l) e.leadProxy = !1;
    if (this.noise.overlap) {
      let t = [],
        n = l
          .filter((e) => !e.lost && !e.hidden && !e.noisy && !e.marker)
          .sort((e, t) => (t.lead === 1) - (e.lead === 1) || e.created - t.created),
        i = (e, t) =>
          Math.abs(e.px - t.px) < r.NOISE.overlapXM && Math.abs(e.py - t.py) < r.NOISE.overlapYM,
        a = (e, t) =>
          Math.abs(e.px - t.px) < r.NOISE.overlapXM &&
          Math.abs(e.py - t.py) < r.NOISE.overlapWideYM &&
          Math.abs(e.fvx - t.fvx) < r.NOISE.overlapWideMps,
        o = (e, t) => !t.everShown && t.lead !== 1 && a(e, t),
        s = (e, t) =>
          e.lead === 1 &&
          !e.everShown &&
          t.everShown &&
          t.created < e.created &&
          (i(e, t) || a(e, t));
      for (let a of n) {
        let n = t.find((e) => i(e, a) || o(e, a) || s(e, a));
        n
          ? s(n, a)
            ? ((n.noisy = !0), (a.leadProxy = !0), (t[t.indexOf(n)] = a))
            : ((a.noisy = !0), (a.overlapUntil = e + r.NOISE.overlapHoldMs))
          : e < a.overlapUntil && a.lead !== 1
            ? (a.noisy = !0)
            : t.push(a);
      }
    }
    for (let e of l) {
      let n = e.lost || e.hidden || e.noisy ? 0 : 1;
      (e.opacity += Math.sign(n - e.opacity) * Math.min(o, Math.abs(n - e.opacity))),
        e.keptOut && e.px < 0 && (e.opacity = 0),
        e.opacity > 0.5 && (e.everShown = !0);
      let i = e.lead === 1 || e.leadProxy,
        a = i && !e.lost ? 1 : 0;
      (e.leadBlend += Math.sign(a - e.leadBlend) * Math.min(o, Math.abs(a - e.leadBlend))),
        e.lost && e.opacity <= 0
          ? this.tracks.delete(e.id)
          : (e.hidden && !e.lost ? (d += 1) : e.noisy && !e.lost && !e.pending && (f += 1),
            e.opacity <= 0.001 ||
              (e.hidden || e.noisy || e.lost || (u += 1),
              c.push({
                id: e.id,
                xf: e.px,
                yl: e.py + (t ? t(Math.min(e.px, r.REF_MAX_M)) : 0),
                vyl: e.turnV,
                vAbs: e.vAbs,
                opacity: e.opacity,
                leadBlend: e.leadBlend,
                lead: i ? 1 : e.lead,
                source: e.source,
                marker: e.marker,
              })));
    }
    return (
      (this.stats.visible = u),
      (this.stats.hiddenStationary = d),
      (this.stats.filtered = f),
      (this.stats.total = this.tracks.size),
      c.sort((e, t) => e.xf - t.xf),
      c
    );
  }
  traffic(e = null) {
    let t = this.cfg,
      n = [];
    for (let r of this.tracks.values())
      r.lost ||
        !r.pInit ||
        !r.everMoving ||
        r.lastRx - r.created < t.CENTRE.seenMs ||
        n.push({
          xf: r.px,
          yl: r.my + (e ? e(Math.min(r.px, t.REF_MAX_M)) : 0),
          off: r.my,
          vAbs: r.vAbs,
        });
    return n;
  }
  inOwnCar(e) {
    let t = this.cfg.NOISE,
      n = t.keepOut,
      r = n.sideM + (e.keptOut ? t.hysteresisM : 0);
    return (
      Math.abs(e.py) < r && (e.px < 0 || e.px + Math.min(0, e.pvx) * n.lookS < 0)
        ? (e.keptOut = !0)
        : e.px >= 0 && (e.keptOut = !1),
      e.keptOut
    );
  }
  isNoise(e, t, n, r = 1e3 / 60) {
    let i = this.cfg,
      a = this.noise,
      o = i.NOISE;
    if (((e.pending = !1), e.lead)) return (e.outside = !1), (e.flipMs = 0), (e.keptOut = !1), !1;
    let s = e.outside ? o.hysteresisM : 0,
      c = e.marker ? Math.max(o.postMaxOffsetM, a.maxOffsetM) : a.maxOffsetM,
      l = e.my,
      u = Math.abs(l) > c - s || e.px > a.rangeM - (e.outside ? o.rangeHysteresisM : 0),
      d = Math.abs(l) > c + o.lingerMarginM || e.px > a.rangeM + o.rangeHysteresisM;
    if (!u && !e.marker && Number.isFinite(a.offRoadM) && n) {
      let t = n(e.px);
      if (t) {
        let e =
          Math.max(t.left === null ? -1 / 0 : l - t.left, t.right === null ? -1 / 0 : t.right - l) -
          a.offRoadM;
        (u = e > -s), (d = d || e > o.lingerMarginM);
      }
    }
    u === e.outside
      ? (e.flipMs = 0)
      : ((e.flipMs += r),
        (e.flipMs >= (u ? a.lingerMs : a.settleMs) || (u && d)) &&
          ((e.outside = u), (e.flipMs = 0)));
    let f = a.confirmMs * (1 + Math.max(0, e.px) / o.confirmRangeM);
    if (f > 0 && e.lastRx - e.created < f) return (e.pending = !0), !0;
    if (this.inOwnCar(e)) return !0;
    if (e.marker) return e.outside;
    let p = e.vAbs < -i.MOVING_ABS_SPEED;
    return (p && !a.oncoming) || e.px < (p ? o.oncomingFadeM : o.behindM) ? !0 : e.outside;
  }
};
var Ft = class {
  constructor(e = d.INTERP_DELAY_MS, t = d.GEO_SMOOTH.enabled) {
    (this.delay = e), (this.samples = []), (this.smoother = t ? new At() : null);
  }
  push(e, t) {
    this.samples.push({ rx: t, geo: this.smoother ? this.smoother.push(e, t) : e }),
      this.samples.length > 4 && this.samples.shift();
  }
  clear() {
    (this.samples.length = 0), this.smoother?.reset();
  }
  sample(e) {
    let t = this.samples;
    if (!t.length) return null;
    let n = e - this.delay;
    if (t.length === 1 || n <= t[0].rx) return t[0].geo;
    let r = t.length - 2;
    for (; r > 0 && t[r].rx > n; ) --r;
    let i = t[r],
      a = t[r + 1];
    if (n >= a.rx) return a.geo;
    let o = (n - i.rx) / Math.max(1, a.rx - i.rx);
    return Lt(i.geo, a.geo, o);
  }
};
function It(e, t, n) {
  if (!e || !t || e.xf.length !== t.xf.length) return t;
  let r = e.xf.length,
    i = Math.min(6, r - 1);
  if (Math.abs(e.yl[i] - t.yl[i]) > 1.5) return t;
  let a = Array(r),
    o = Array(r),
    s = Array(r);
  for (let i = 0; i < r; i += 1)
    (a[i] = e.xf[i] + (t.xf[i] - e.xf[i]) * n),
      (o[i] = e.yl[i] + (t.yl[i] - e.yl[i]) * n),
      (s[i] = e.zu[i] + (t.zu[i] - e.zu[i]) * n);
  return {
    ...t,
    xf: a,
    yl: o,
    zu: s,
    prob: e.prob === void 0 ? t.prob : e.prob + (t.prob - e.prob) * n,
  };
}
function Lt(e, t, n) {
  return {
    ...t,
    lanes: t.lanes.map((t, r) => It(e.lanes[r], t, n)),
    edges: t.edges.map((t, r) => It(e.edges[r], t, n)),
    path: It(e.path, t.path, n),
  };
}
var bm = class extends ma {
  constructor() {
    super(), (this.name = `RoomEnvironment`), (this.position.y = -3.5);
    let e = new ic();
    e.deleteAttribute(`uv`);
    let t = new Pl({ side: 1 }),
      n = new Pl(),
      r = new Ru(16777215, 900, 28, 2);
    r.position.set(0.418, 16.199, 0.3), this.add(r);
    let i = new $o(e, t);
    i.position.set(-0.757, 13.219, 0.717), i.scale.set(31.713, 28.305, 28.591), this.add(i);
    let a = new Ts(e, n, 6),
      o = new ia();
    o.position.set(-10.906, 2.009, 1.846),
      o.rotation.set(0, -0.195, 0),
      o.scale.set(2.328, 7.905, 4.651),
      o.updateMatrix(),
      a.setMatrixAt(0, o.matrix),
      o.position.set(-5.607, -0.754, -0.758),
      o.rotation.set(0, 0.994, 0),
      o.scale.set(1.97, 1.534, 3.955),
      o.updateMatrix(),
      a.setMatrixAt(1, o.matrix),
      o.position.set(6.167, 0.857, 7.803),
      o.rotation.set(0, 0.561, 0),
      o.scale.set(3.927, 6.285, 3.687),
      o.updateMatrix(),
      a.setMatrixAt(2, o.matrix),
      o.position.set(-2.017, 0.018, 6.124),
      o.rotation.set(0, 0.333, 0),
      o.scale.set(2.002, 4.566, 2.064),
      o.updateMatrix(),
      a.setMatrixAt(3, o.matrix),
      o.position.set(2.291, -0.756, -2.621),
      o.rotation.set(0, -0.286, 0),
      o.scale.set(1.546, 1.552, 1.496),
      o.updateMatrix(),
      a.setMatrixAt(4, o.matrix),
      o.position.set(-2.193, -0.369, -5.547),
      o.rotation.set(0, 0.516, 0),
      o.scale.set(3.875, 3.487, 2.986),
      o.updateMatrix(),
      a.setMatrixAt(5, o.matrix),
      this.add(a);
    let s = new $o(e, xm(50));
    s.position.set(-16.116, 14.37, 8.208), s.scale.set(0.1, 2.428, 2.739), this.add(s);
    let c = new $o(e, xm(50));
    c.position.set(-16.109, 18.021, -8.207), c.scale.set(0.1, 2.425, 2.751), this.add(c);
    let l = new $o(e, xm(17));
    l.position.set(14.904, 12.198, -1.832), l.scale.set(0.15, 4.265, 6.331), this.add(l);
    let u = new $o(e, xm(43));
    u.position.set(-0.462, 8.89, 14.52), u.scale.set(4.38, 5.441, 0.088), this.add(u);
    let d = new $o(e, xm(20));
    d.position.set(3.235, 11.486, -12.541), d.scale.set(2.5, 2, 0.1), this.add(d);
    let f = new $o(e, xm(100));
    f.position.set(0, 20, 0), f.scale.set(1, 0.1, 1), this.add(f);
  }
  dispose() {
    let e = new Set();
    this.traverse((t) => {
      t.isMesh && (e.add(t.geometry), e.add(t.material));
    });
    for (let t of e) t.dispose();
  }
};
function xm(e) {
  return new Il({ color: 0, emissive: 16777215, emissiveIntensity: e });
}
var Sm = (e) => Math.max(0, Math.min(1, e));
var Cm = (e) => e * e * e * (e * (e * 6 - 15) + 10);
function wm(e, t, n = 0, r = 0, i = d.CAMERA) {
  let a = Math.PI / 180,
    o = Math.max(1, t - Math.max(0, n)),
    s = Math.min(
      o / 2 / Math.tan((i.fov / 2) * a),
      Math.max(1, e) / 2 / Math.tan((i.minHFov / 2) * a),
    );
  return {
    fov: Math.min(110, (2 * Math.atan(t / 2 / s)) / a),
    shiftX: 0,
    shiftY: -Math.max(0, n) / 2 - Math.max(0, r),
  };
}
function Tm(e, t, n) {
  return n > t ? Math.max(0, Math.min(e * 0.3, e / 2 - (t + n) / 2)) : 0;
}
function Em() {
  return { parked: !0, want: !0, wantSince: 0, moved: !1, reverse: !1, wantR: !1, wantRSince: 0 };
}
function Dm(e, t, n, r) {
  let i = d.SHOWCASE,
    a = e.want;
  if (!t || !(n < i.holdMs)) (a = !0), (e.moved = !1);
  else if (n < i.freshMs) {
    let n = Math.abs(t.vEgo) > i.movedMps;
    n && (e.moved = !0),
      t.gear === `P` ? ((a = !n), n || (e.moved = !1)) : (a = !t.gear && !e.moved);
  }
  a !== e.want && ((e.want = a), (e.wantSince = r));
  let o = t?.gear === `R` ? i.settleReverseMs : i.settleDriveMs;
  a !== e.parked && r - e.wantSince >= (a ? i.settleParkMs : o) && (e.parked = a);
  let s = e.wantR;
  return (
    !t || !(n < i.holdMs) ? (s = !1) : n < i.freshMs && (s = t.gear === `R`),
    s !== e.wantR && ((e.wantR = s), (e.wantRSince = r)),
    s !== e.reverse &&
      r - e.wantRSince >= (s ? i.settleReverseMs : i.settleDriveMs) &&
      (e.reverse = s),
    e.parked
  );
}
function Om(e, t, n) {
  let r = d.SHOWCASE,
    i = Math.max(0, n) / (t ? r.toParkedS : r.toDriveS);
  return t ? Math.min(1, e + i) : Math.max(0, e - i);
}
function km(e, t, n) {
  let r = Math.max(0, n) / d.SHOWCASE.toReverseS;
  return t ? Math.min(1, e + r) : Math.max(0, e - r);
}
function Am(e) {
  return Cm(Sm(e));
}
function jm(e, t = {}) {
  let n = d.REVERSE;
  return (
    (t.tx = 0),
    (t.ty = 0),
    (t.tz = e.centerZ + n.lookM),
    (t.px = 0),
    (t.py = n.height),
    (t.pz = t.tz + n.backM),
    t
  );
}
function Mm(e, t, n, r = e) {
  for (let i of [`px`, `py`, `pz`, `tx`, `ty`, `tz`]) r[i] = e[i] + (t[i] - e[i]) * n;
  return r;
}
function Nm(e, t, n = {}) {
  let r = d.CAMERA,
    i = d.SHOWCASE,
    a = Cm(Sm(e)),
    o = i.azimuthDeg * (Math.PI / 180) * a,
    s = r.back + (i.distBase + i.distPerLength * t.length - r.back) * a;
  (n.px = t.camX * (1 - a) + i.side * s * Math.sin(o)),
    (n.py = r.height + (i.height - r.height) * a),
    (n.pz = t.centerZ + s * Math.cos(o));
  let c = 1 - (1 - a) ** 5;
  return (
    (n.tx = t.lookX * (1 - c)),
    (n.ty = i.targetY * c),
    (n.tz = -r.lookAhead + (t.centerZ + r.lookAhead) * c),
    (n.b = a),
    n
  );
}
function Pm(e) {
  let t = d.SHOWCASE;
  return Sm((t.carsGoneAt - Cm(Sm(e))) / (t.carsGoneAt - t.carsFullAt));
}
function Fm(e) {
  let t = d.SHOWCASE;
  return Sm((t.sceneGoneAt - Cm(Sm(e))) / (t.sceneGoneAt - t.sceneFullAt));
}
var Im = (e, t, n) => (Math.abs(t - e) < 0.5 ? t : e + (t - e) * n);
var Lm = class {
  constructor(e, t, orbitOptions) {
    (this.container = e),
      (this.renderer = new ym({ antialias: !0, powerPreference: `high-performance`, alpha: !1 })),
      (this.dprLimit = d.MAX_DPR),
      (this.maxDpr = Math.min(window.devicePixelRatio || 1, this.dprLimit)),
      (this.dpr = this.maxDpr),
      this.renderer.setPixelRatio(this.dpr),
      (this.renderer.domElement.className = `scene-canvas`),
      this.renderer.domElement.setAttribute(`aria-hidden`, `true`),
      e.appendChild(this.renderer.domElement),
      (this.scene = new ma()),
      (this.scene.fog = new pa(0, d.FOG_NEAR, d.FOG_FAR)),
      this.buildEnvironment(),
      this.renderer.domElement.addEventListener(`webglcontextrestored`, () =>
        this.buildEnvironment(),
      );
    let n = d.CAMERA;
    (this.camera = new Pu(n.fov, 1, 0.5, 420)),
      (this.egoCenterZ = d.EGO_DIMS.length / 2),
      (this.camX = 0),
      (this.lookX = 0),
      (this.lookTarget = new W(0, 0, -n.lookAhead)),
      (this.tmp = new W()),
      (this.lift = 0),
      (this.liftGoal = 0),
      (this.rise = 0),
      (this.riseGoal = 0),
      (this.parked = !0),
      (this.showcase = 1),
      (this.pose = {}),
      (this.reverse = !1),
      (this.rev = 0),
      (this.revPose = {}),
      (this.driveOrbit = new PhoneOrbitCamera(this.renderer.domElement, orbitOptions)),
      this.placeCamera(),
      (this.hemi = new Su(16777215, 4210752, 0.35)),
      this.scene.add(this.hemi),
      (this.sun = new Vu(16777215, 1.85)),
      this.sun.position.set(-5, 12, 9),
      this.scene.add(this.sun),
      (this.fill = new Vu(16777215, 0)),
      this.fill.position.set(-7, 6, -9),
      this.scene.add(this.fill),
      this.placeCamera();
    let r = d.SKY,
      i = new Cl(r.radiusM, 24, 14);
    i.setAttribute(`color`, new qa(new Float32Array(i.attributes.position.count * 3), 3)),
      (this.sky = new $o(i, new Vo({ vertexColors: !0, side: 1, fog: !1, depthWrite: !1 }))),
      (this.sky.frustumCulled = !1),
      (this.sky.renderOrder = -20),
      this.scene.add(this.sky);
    let a = new bl(900, 900);
    a.rotateX(-Math.PI / 2),
      (this.groundMat = new Vo({ color: 1118481 })),
      (this.ground = new $o(a, this.groundMat)),
      this.ground.position.set(0, -0.02, -250),
      (this.ground.renderOrder = -10),
      this.scene.add(this.ground),
      (this.frameAvg = 1 / 60),
      (this.slowFor = 0),
      (this.fastFor = 0),
      (this.probe = null),
      (this.adaptHoldUntil = 0),
      (this.adaptBackoff = d.ADAPTIVE_DPR.backoffMs),
      (this.dprCeiling = 1 / 0),
      (this.onShedLoad = null),
      (this.ceilingUntil = 0),
      this.setTheme(t),
      (this.resizeObserver = new ResizeObserver(() => this.resize())),
      this.resizeObserver.observe(e),
      this.resize();
  }
  setTheme(e) {
    let t = new J(e.sky);
    (this.scene.background = t), this.scene.fog.color.copy(t), this.groundMat.color.set(e.ground);
    let n = d.SKY,
      r = new J(e.skyTop || e.sky),
      i = this.sky.geometry.attributes.position,
      a = this.sky.geometry.attributes.color,
      o = new J();
    for (let e = 0; e < i.count; e += 1) {
      let s = (Math.asin(Math.max(-1, Math.min(1, i.getY(e) / n.radiusM))) * 180) / Math.PI;
      o.copy(t).lerp(r, Math.max(0, Math.min(1, s / n.topDeg)) ** n.curve),
        a.setXYZ(e, o.r, o.g, o.b);
    }
    (a.needsUpdate = !0), this.hemi.groundColor.set(e.ground);
    let s = e === d.THEMES.light;
    (this.hemi.intensity = s ? 0.45 : 0.35), (this.scene.environmentIntensity = s ? 0.36 : 0.3);
  }
  resize() {
    let e = Math.max(1, this.container.clientWidth),
      t = Math.max(1, this.container.clientHeight);
    (this.maxDpr = Math.min(window.devicePixelRatio || 1, this.dprLimit)),
      (this.dpr = Math.min(this.dpr, this.maxDpr)),
      this.renderer.setPixelRatio(this.dpr),
      this.renderer.setSize(e, t, !1),
      (this.camera.aspect = e / t),
      (this.width = e),
      (this.height = t),
      this.frame();
  }
  setMaxDpr(e) {
    (this.dprLimit = Math.max(0.75, Math.min(d.MAX_DPR, e))),
      (this.maxDpr = Math.min(window.devicePixelRatio || 1, this.dprLimit)),
      (this.dprCeiling = 1 / 0),
      (this.ceilingUntil = 0),
      (this.probe = null),
      this.setDpr(this.maxDpr);
  }
  setEgoLength(e) {
    (this.egoCenterZ = e / 2), this.placeCamera();
  }
  setLift(e, t = !1) {
    (e = Math.max(0, Math.min(this.height * 0.7, e))),
      (this.liftGoal = e),
      t || (e !== this.lift && ((this.lift = e), this.frame()));
  }
  setRise(e, t = !1) {
    (this.riseGoal = Math.max(0, Math.min(this.height * 0.4, e))),
      t || this.riseGoal === this.rise || ((this.rise = this.riseGoal), this.frame());
  }
  easeLift(e) {
    if (this.liftGoal === this.lift && this.riseGoal === this.rise) return;
    let t = 1 - Math.exp(-Math.min(e, 0.1) * 7);
    (this.lift = Im(this.lift, this.liftGoal, t)),
      (this.rise = Im(this.rise, this.riseGoal, t)),
      this.frame();
  }
  setParked(e, t = !1) {
    (this.parked = !!e), t && (this.showcase = +!!e);
  }
  setReverse(e, t = !1) {
    (this.reverse = !!e), t && (this.rev = +!!e);
  }
  get reverseLevel() {
    return Am(this.rev);
  }
  get sceneLevel() {
    return Fm(this.showcase);
  }
  get vehicleLevel() {
    return Pm(this.showcase);
  }
  frame() {
    let e = this.width,
      t = this.height,
      n = wm(e, t, this.lift, this.rise);
    (this.camera.fov = n.fov),
      n.shiftX || n.shiftY
        ? this.camera.setViewOffset(e, t, -n.shiftX, -n.shiftY, e, t)
        : this.camera.clearViewOffset(),
      this.camera.updateProjectionMatrix();
  }
  buildEnvironment() {
    let e = new kd(this.renderer),
      t = new bm(),
      n = this.scene.environment;
    (this.scene.environment = e.fromScene(t, 0.04).texture),
      n?.dispose(),
      t.traverse((e) => {
        e.geometry?.dispose(), e.material?.dispose();
      }),
      e.dispose();
  }
  setDpr(e) {
    (this.dpr = e),
      this.renderer.setPixelRatio(e),
      this.renderer.setSize(this.width, this.height, !1);
  }
  adaptResolution(e, t = performance.now()) {
    let n = d.ADAPTIVE_DPR;
    if (
      !n.enabled ||
      e <= 0 ||
      e > 0.25 ||
      ((this.frameAvg += (e - this.frameAvg) * 0.05), t < this.adaptHoldUntil)
    )
      return;
    if (this.probe) {
      let e = this.probe;
      (this.probe = null),
        (this.slowFor = 0),
        (this.fastFor = 0),
        this.frameAvg > e.before * n.minGain
          ? (this.setDpr(e.from),
            (this.adaptHoldUntil = t + this.adaptBackoff),
            (this.adaptBackoff = Math.min(n.backoffMaxMs, this.adaptBackoff * 2)))
          : ((this.dprCeiling = this.dpr),
            (this.ceilingUntil = t + n.backoffMs),
            (this.adaptBackoff = n.backoffMs));
      return;
    }
    this.frameAvg > n.slowFrame
      ? ((this.slowFor += e), (this.fastFor = 0))
      : this.frameAvg < n.fastFrame
        ? ((this.fastFor += e), (this.slowFor = 0))
        : ((this.slowFor = 0), (this.fastFor = 0));
    let r = t < this.ceilingUntil ? Math.min(this.maxDpr, this.dprCeiling) : this.maxDpr;
    this.slowFor > n.downAfter && this.onShedLoad?.()
      ? ((this.adaptHoldUntil = t + n.settleMs), (this.slowFor = 0))
      : this.slowFor > n.downAfter && this.dpr > n.min
        ? ((this.probe = { from: this.dpr, before: this.frameAvg }),
          this.setDpr(Math.max(n.min, this.dpr - n.step)),
          (this.adaptHoldUntil = t + n.settleMs),
          (this.slowFor = 0))
        : this.fastFor > n.upAfter &&
          this.dpr < r &&
          (this.setDpr(Math.min(r, this.dpr + n.step)),
          (this.adaptHoldUntil = t + n.settleMs),
          (this.fastFor = 0));
  }
  updateCamera(e, t, n) {
    let r = d.CAMERA,
      i = 1 - Math.exp(-r.smoothing * Math.min(e, 0.1)),
      a = -t * r.followLateral * 0.5,
      o = -n * r.followLateral;
    (this.camX += (a - this.camX) * i),
      (this.lookX += (o - this.lookX) * i),
      (this.showcase = Om(this.showcase, this.parked, Math.min(e, 0.1))),
      (this.rev = km(this.rev, this.reverse, Math.min(e, 0.1))),
      this.easeLift(e),
      this.placeCamera();
  }
  placeCamera() {
    let e = {
        camX: this.camX,
        lookX: this.lookX,
        centerZ: this.egoCenterZ,
        length: this.egoCenterZ * 2,
      },
      t = Nm(this.showcase, e, this.pose);
    this.driveOrbit.apply(t, e, this.camera.fov);
    this.rev > 0 && Mm(t, jm(e, this.revPose), Am(this.rev)),
      this.camera.position.set(t.px, t.py, t.pz),
      this.lookTarget.set(t.tx, t.ty, t.tz),
      this.camera.lookAt(this.lookTarget),
      this.fill && (this.fill.intensity = d.SHOWCASE.fillLight * t.b);
  }
  render() {
    const before = this.renderer.info.render.frame;
    this.renderer.render(this.scene, this.camera);
    return this.renderer.info.render.frame !== before;
  }
  project(e, t = { x: 0, y: 0 }) {
    let n = this.tmp.copy(e).project(this.camera);
    return n.z > 1 || n.z < -1
      ? null
      : ((t.x = (n.x * 0.5 + 0.5) * this.width), (t.y = (-n.y * 0.5 + 0.5) * this.height), t);
  }
  get info() {
    return this.renderer.info.render;
  }
};
function Rm() {
  return { on: [!1, !1, !1, !1], level: [0, 0, 0, 0], ready: !1 };
}
function zm(e, t, n, r = d.LANES) {
  let i = e?.lanes || [],
    a = (e) => (e && e.xf.length > 1 ? (Mt(e, r.refNearM) + Mt(e, r.refFarM)) / 2 : null),
    o = [0, 1, 2, 3].map((e) => a(i[e])),
    s = o[1] !== null && o[2] !== null ? (o[1] + o[2]) / 2 : (a(e?.path) ?? 0),
    c = null,
    l = null;
  for (let t of e?.edges || []) {
    if (!t || t.xf.length < 2 || t.std > r.edgeMaxStd) continue;
    let e = a(t);
    e > s ? (c = c === null ? e : Math.min(c, e)) : (l = l === null ? e : Math.max(l, e));
  }
  const u = [false, false, false, false];
  const visible = (index) => o[index] !== null && i[index].prob >= 0.5;
  u[1] = visible(1) && !(c !== null && o[1] > c + r.edgeGapM);
  u[2] = visible(2) && !(l !== null && o[2] < l - r.edgeGapM);
  let p = (e, t) => Math.abs(o[e] - o[t]);
  (u[0] =
    u[1] &&
    visible(0) &&
    p(0, 1) >= r.minLaneM &&
    p(0, 1) <= r.maxLaneM &&
    !(c !== null && o[0] > c - r.edgeGapM)),
    (u[3] =
      u[2] &&
      visible(3) &&
      p(3, 2) >= r.minLaneM &&
      p(3, 2) <= r.maxLaneM &&
      !(l !== null && o[3] < l + r.edgeGapM));
  let m = t.ready ? Math.max(0, n) / r.fadeS : 1;
  for (let e = 0; e < 4; e += 1) {
    t.on[e] = u[e];
    t.level[e] = u[e] ? Math.min(1, t.level[e] + m) : 0;
  }
  return (t.ready = !0), t.level;
}
function Bm(e) {
  return !e.on[1] || !e.on[2] ? 0 : 1 + +!!e.on[0] + +!!e.on[3];
}
function Vm(e, t = d.ROAD_FLOW) {
  let n = Math.abs(e) * t.grainBlurS;
  return [Math.max(t.grainM, n), Math.max(t.grainM / t.grainFine, n)];
}
function Hm(e = d.ROAD_FLOW) {
  return { len: Vm(0, e), phase: [0, 0] };
}
function Um(e, t, n, r = d.ROAD_FLOW) {
  let i = Vm(t, r);
  for (let a = 0; a < 2; a += 1)
    (e.len[a] = i[a]), (e.phase[a] = (e.phase[a] + (t * n) / i[a]) % r.grainWrap);
  return e;
}
function Wm() {
  return {
    level: [0, 0, 0, 0],
    line: -1,
    lastAt: -1 / 0,
    left: 0,
    leftAt: -1 / 0,
    far: 0,
    farAt: -1 / 0,
    t: 0,
    y1: null,
    jump: 0,
    mute: 0,
    lineAt: 0,
  };
}
function Gm(e, t) {
  let n = e.level;
  t < 0
    ? ((e.level = [n[1], n[2], n[3], 0]),
      (e.line = e.line > 0 ? e.line - 1 : -1),
      (e.far = e.left),
      (e.farAt = e.leftAt),
      (e.left = 1),
      (e.leftAt = e.t))
    : ((e.level = [0, n[0], n[1], n[2]]),
      (e.line = e.line >= 0 && e.line < 3 ? e.line + 1 : -1),
      (e.left = e.far),
      (e.leftAt = e.farAt),
      (e.far = 0),
      (e.farAt = -1 / 0));
}
function Km(e, t, n, r, i, a = !0, o = d.CENTRE, s = d.LANES) {
  e.t += Math.max(0, i);
  let c = t?.lanes || [],
    l = (e) => (e && e.xf.length > 1 ? (Mt(e, s.refNearM) + Mt(e, s.refFarM)) / 2 : null),
    u = [0, 1, 2, 3].map((e) => l(c[e]));
  if (u[1] !== null && e.y1 !== null && e.t >= e.mute) {
    let t = u[1] - e.y1;
    Math.abs(t) > o.jumpStepM
      ? ((e.jump += t),
        Math.abs(e.jump) > o.jumpM &&
          (Gm(e, Math.sign(e.jump)), (e.jump = 0), (e.mute = e.t + o.jumpMuteS)))
      : (e.jump = 0);
  }
  (e.y1 = u[1]),
    n[1]
      ? (e.lineAt = e.t)
      : e.t - e.lineAt > o.forgetS &&
        ((e.left = 0), (e.far = 0), (e.leftAt = -1 / 0), (e.farAt = -1 / 0));
  let f = -1;
  if (a && n[1] && u[1] !== null) {
    for (let t of r || []) {
      if (t.xf < o.xMinM || t.xf > o.xMaxM || Math.abs(t.vAbs) < o.minSpeedMps) continue;
      let r = Mt(c[1], t.xf),
        i = n[0] && u[0] !== null ? Mt(c[0], t.xf) - r : o.laneM,
        a = t.yl - r,
        s = t.vAbs > 0 ? 1 : -1;
      a > o.clearM && a < i - o.clearM
        ? ((e.left = s), (e.leftAt = e.t))
        : n[0] && a > i + o.clearM && a < i + o.laneM && ((e.far = s), (e.farAt = e.t));
    }
    let i = u[2] === null ? u[1] - o.laneM / 2 : (u[1] + u[2]) / 2,
      a = null;
    for (let e of t?.edges || []) {
      if (!e || e.xf.length < 2 || e.std > s.edgeMaxStd) continue;
      let t = l(e);
      t > i && (a = a === null ? t : Math.min(a, t));
    }
    let d = (e) => a !== null && u[e] !== null && a - u[e] > -o.edgeBackM && a - u[e] <= o.edgeGapM,
      p = (t) => e.t - t <= o.memS,
      m = p(e.leftAt) ? e.left : 0,
      h = p(e.farAt) ? e.far : 0;
    m < 0 || (!n[0] && d(1))
      ? (f = 1)
      : ((n[0] && h < 0) || (n[0] && m > 0 && h === 0 && d(0))) && (f = 0);
  }
  f >= 0
    ? ((e.line = f), (e.lastAt = e.t))
    : a && e.line >= 0 && n[e.line] && e.t - e.lastAt <= o.holdS
      ? (f = e.line)
      : (e.line = -1);
  let p = Math.max(0, i) / o.fadeS;
  for (let t = 0; t < 4; t += 1) {
    let n = +(t === f);
    e.level[t] += Math.sign(n - e.level[t]) * Math.min(p, Math.abs(n - e.level[t]));
  }
  return e.level;
}
var Z = (() => {
  let e = [];
  for (let t = -d.LANE_BEHIND_M - 2; t < 30; t += 1) e.push(t);
  for (let t = 30; t < 80; t += 2) e.push(t);
  for (let t = 80; t <= d.MAX_RANGE_M; t += 4) e.push(t);
  return e;
})();
var qm = Z.length;
function Jm(e, t = Z, n = null) {
  let r = t.length,
    i = n || {
      yl: new Float32Array(r),
      zu: new Float32Array(r),
      valid: new Uint8Array(r),
      count: 0,
    };
  i.count = 0;
  let a = e?.xf,
    o = e?.yl,
    s = e?.zu;
  if (!a || a.length < 2) return i.valid.fill(0), i;
  let c = a.length,
    l = Math.min(3, c - 1),
    u = (o[l] - o[0]) / Math.max(0.001, a[l] - a[0]),
    d = 0;
  for (let e = 0; e < r; e += 1) {
    let n = t[e];
    if (n < a[0]) {
      (i.yl[e] = o[0] + u * (n - a[0])), (i.zu[e] = s[0]), (i.valid[e] = 1), (i.count = e + 1);
      continue;
    }
    if (n > a[c - 1]) {
      i.valid[e] = 0;
      continue;
    }
    for (; d < c - 2 && a[d + 1] < n; ) d += 1;
    let r = a[d],
      l = a[d + 1],
      f = Math.max(1e-4, l - r),
      p = (n - r) / f,
      m = (e, t) => {
        let n = Math.max(0, t - 1),
          r = Math.min(c - 1, t + 1);
        return (e[r] - e[n]) / Math.max(1e-4, a[r] - a[n]);
      },
      h = p * p,
      g = h * p,
      _ = 2 * g - 3 * h + 1,
      v = g - 2 * h + p,
      y = -2 * g + 3 * h,
      b = g - h;
    (i.yl[e] = _ * o[d] + v * f * m(o, d) + y * o[d + 1] + b * f * m(o, d + 1)),
      (i.zu[e] = s[d] + (s[d + 1] - s[d]) * p),
      (i.valid[e] = 1),
      (i.count = e + 1);
  }
  return i;
}
function Ym(e, t, n) {
  let r = Math.max(0, Math.min(1, (n - e) / (t - e)));
  return r * r * (3 - 2 * r);
}
function Xm(e) {
  return (
    (1 - Ym(d.LANE_FADE_START_M, d.LANE_FADE_END_M, e)) *
    Ym(-d.LANE_BEHIND_M, -d.LANE_BEHIND_M + 6, e)
  );
}
var Zm = class {
  constructor(e, t) {
    this.count = e;
    let n = e * qm * 2;
    (this.pos = new Float32Array(n * 3)), (this.col = new Float32Array(n * 4));
    let r = [];
    for (let t = 0; t < e; t += 1) {
      let e = t * qm * 2;
      for (let t = 0; t < qm - 1; t += 1) {
        let n = e + t * 2;
        r.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
    let i = new co();
    (this.posAttr = new qa(this.pos, 3).setUsage(wr)),
      (this.colAttr = new qa(this.col, 4).setUsage(wr)),
      i.setAttribute(`position`, this.posAttr),
      i.setAttribute(`color`, this.colAttr),
      i.setIndex(r),
      (i.boundingSphere = new eo(new W(0, 0, -80), 400)),
      (this.geometry = i),
      (this.mesh = new $o(i, t)),
      (this.mesh.frustumCulled = !1),
      (this.tmp = new W());
  }
  setRibbon(e, t, n, r, i, a, o = null) {
    let s = e * qm * 2,
      c = -1;
    for (let e = 0; e < qm; e += 1) t.valid[e] && (c = e);
    for (let e = 0; e < qm; e += 1) {
      let l = s + e * 2,
        u = e <= c ? e : c;
      if (u < 0) {
        this.writeVert(l, 0, 0, 0, i, 0), this.writeVert(l + 1, 0, 0, 0, i, 0);
        continue;
      }
      let d = Z[u],
        f = t.yl[u],
        p = t.zu[u],
        m = Math.max(0, u - 1),
        h = Math.min(c, u + 1),
        g = Z[h] - Z[m],
        _ = t.yl[h] - t.yl[m],
        v = Math.hypot(g, _) || 1;
      (g /= v), (_ /= v);
      let y = -_,
        b = g,
        x = e <= c ? a(e, d) : 0,
        S = o ? o(e, d) : i;
      this.writeVert(l, d + y * n, f + b * n, p, S, x),
        this.writeVert(l + 1, d - y * r, f - b * r, p, S, x);
    }
  }
  writeVert(e, t, n, r, i, a) {
    let o = Xe(t, n, r, this.tmp);
    (this.pos[e * 3] = o.x),
      (this.pos[e * 3 + 1] = o.y),
      (this.pos[e * 3 + 2] = o.z),
      (this.col[e * 4] = i.r),
      (this.col[e * 4 + 1] = i.g),
      (this.col[e * 4 + 2] = i.b),
      (this.col[e * 4 + 3] = a);
  }
  hide(e) {
    let t = e * qm * 2;
    for (let e = 0; e < qm * 2; e += 1) this.col[(t + e) * 4 + 3] = 0;
  }
  commit() {
    (this.posAttr.needsUpdate = !0), (this.colAttr.needsUpdate = !0);
  }
};
var Qm = class {
  constructor(e, t) {
    (this.world = e),
      (this.rsLanes = [0, 1, 2, 3].map(() => Jm(null))),
      (this.laneGate = Rm()),
      (this.laneCount = 0),
      (this.rsEdges = [0, 1].map(() => Jm(null))),
      (this.rsL = Jm(null)),
      (this.rsR = Jm(null)),
      (this.laneColor = new J()),
      (this.centre = Wm()),
      (this.centreOn = !0),
      (this.traffic = null),
      (this.centreColor = new J()),
      (this.lineColor = new J()),
      (this.edgeColor = new J()),
      (this.roadColor = new J()),
      (this.groundColor = new J()),
      (this.surfaceColor = new J()),
      (this.level = 1),
      (this.bounds = null),
      (this.assumed = { left: !0, right: !0 }),
      (this.surfaceMat = new Vo({ vertexColors: !0, transparent: !1, side: 2 })),
      (this.flow = { value: new Di(0, 0, 0, 0) }),
      (this.flowAmp = { value: new W(0, 0, 0) }),
      (this.grainState = Hm()),
      (this.grain = { value: new W(this.grainState.len[0], this.grainState.len[1], 0) }),
      (this.flowOn = !0),
      (this.flowTheme = [0, 0, 0]),
      (this.surfaceMat.onBeforeCompile = (e) => {
        let t = d.ROAD_FLOW;
        (e.uniforms.uFlow = this.flow),
          (e.uniforms.uFlowAmp = this.flowAmp),
          (e.uniforms.uGrain = this.grain),
          (e.vertexShader = e.vertexShader
            .replace(
              `#include <common>`,
              `#include <common>
varying vec2 vFlow;`,
            )
            .replace(
              `#include <begin_vertex>`,
              `#include <begin_vertex>
vFlow = vec2(-position.z, -position.x);`,
            )),
          (e.fragmentShader = e.fragmentShader
            .replace(
              `#include <common>`,
              [
                `#include <common>`,
                `varying vec2 vFlow;`,
                `uniform vec4 uFlow;`,
                `uniform vec3 uFlowAmp;`,
                `uniform vec3 uGrain;`,
                `float grainHash(vec2 p) { p = mod(p, ${t.grainWrap.toFixed(1)}); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
                `float grainNoise(vec2 p) {`,
                `  vec2 i = floor(p); vec2 u = fract(p); u = u * u * (3.0 - 2.0 * u);`,
                `  return mix(mix(grainHash(i), grainHash(i + vec2(1.0, 0.0)), u.x), mix(grainHash(i + vec2(0.0, 1.0)), grainHash(i + vec2(1.0, 1.0)), u.x), u.y);`,
                `}`,
                `float flowHash(vec2 p) { p.x = mod(p.x, ${t.wrapCells.toFixed(1)}); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
                `float flowNoise(vec2 p) {`,
                `  vec2 i = floor(p); vec2 u = fract(p); u = u * u * (3.0 - 2.0 * u);`,
                `  return mix(mix(flowHash(i), flowHash(i + vec2(1.0, 0.0)), u.x), mix(flowHash(i + vec2(0.0, 1.0)), flowHash(i + vec2(1.0, 1.0)), u.x), u.y);`,
                `}`,
              ].join(`
`),
            )
            .replace(
              `#include <color_fragment>`,
              [
                `#include <color_fragment>`,
                `vec3 flowBase = diffuseColor.rgb;`,
                `float flowA = flowNoise(vec2(vFlow.x / ${t.cellsM[0].toFixed(1)} + uFlow.x, vFlow.y / ${t.laneM.toFixed(1)}));`,
                `float flowB = flowNoise(vec2(vFlow.x / ${t.cellsM[1].toFixed(1)} + uFlow.y, vFlow.y / ${(t.laneM * 1.8).toFixed(1)} + 11.0));`,
                `float flowNear = 1.0 - smoothstep(${t.fadeFromM.toFixed(1)}, ${t.fadeToM.toFixed(1)}, vFlow.x);`,
                `diffuseColor.rgb *= 1.0 + uFlowAmp.x * ((flowA * 0.6 + flowB * 0.4) - 0.5) * 2.0 * flowNear;`,
                `float seamD = abs(fract(vFlow.x / ${t.seamM.toFixed(1)} + uFlow.z) - 0.5) * ${t.seamM.toFixed(1)};`,
                `float seamPx = fwidth(vFlow.x);`,
                `float seam = 1.0 - smoothstep(${(t.seamWidthM / 2).toFixed(3)}, ${(t.seamWidthM / 2).toFixed(3)} + max(seamPx, 0.02), seamD);`,
                `seam *= flowNear * clamp(1.6 - seamPx / ${(t.seamM / 8).toFixed(2)}, 0.0, 1.0);`,
                `diffuseColor.rgb *= 1.0 + uFlowAmp.y * seam;`,
                `vec2 grainP = vec2(vFlow.x / uGrain.x + uFlow.w, vFlow.y / ${t.grainM.toFixed(3)});`,
                `vec2 grainQ = vec2(vFlow.x / uGrain.y + uGrain.z, vFlow.y / ${(t.grainM / t.grainFine).toFixed(3)} + 31.0);`,
                `float grainFadeP = clamp(1.0 - max(fwidth(grainP.x), fwidth(grainP.y)) * 1.3, 0.0, 1.0);`,
                `float grainFadeQ = clamp(1.0 - max(fwidth(grainQ.x), fwidth(grainQ.y)) * 1.3, 0.0, 1.0);`,
                `float grain = (grainNoise(grainP) - 0.5) * 0.6 * grainFadeP + (grainNoise(grainQ) - 0.5) * 0.4 * grainFadeQ;`,
                `diffuseColor.rgb *= 1.0 + uFlowAmp.z * 2.0 * grain;`,
                `#ifdef USE_COLOR_ALPHA`,
                `diffuseColor.rgb = mix(flowBase, diffuseColor.rgb, vColor.a);`,
                `#endif`,
              ].join(`
`),
            ));
      }),
      (this.surface = new Zm(7, this.surfaceMat)),
      (this.surface.mesh.renderOrder = -5),
      e.scene.add(this.surface.mesh),
      (this.lineMat = new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2 })),
      (this.lines = new Zm(6, this.lineMat)),
      (this.lines.mesh.renderOrder = 1),
      e.scene.add(this.lines.mesh),
      (this.kerbColor = new J()),
      (this.vergeColor = new J()),
      (this.kerbStep = new J()),
      (this.kerbTop = new J()),
      (this.kerbsOn = !0),
      (this.edgeCount = 0),
      this.setTheme(t);
  }
  setTheme(e) {
    this.laneColor.set(e.lane),
      this.centreColor.set(e.centre ?? e.lane),
      this.edgeColor.set(e.edge),
      this.roadColor.set(e.road),
      this.groundColor.set(e.ground),
      (this.flowTheme = [e.roadFlow ?? 0, e.roadSeam ?? 0, e.roadGrain ?? 0]),
      this.kerbColor.set(e.kerb || e.ground),
      this.vergeColor.set(e.verge || e.ground),
      this.setFlowEnabled(this.flowOn);
  }
  setFlowEnabled(e) {
    this.flowOn = !!e;
    let t = this.flowOn ? this.level : 0;
    this.flowAmp.value.set(this.flowTheme[0] * t, this.flowTheme[1] * t, this.flowTheme[2] * t);
  }
  setLevel(e) {
    (e = Math.max(0, Math.min(1, e))),
      e !== this.level &&
        ((this.level = e),
        (this.lineMat.opacity = e),
        (this.lines.mesh.visible = e > 0.01),
        this.setFlowEnabled(this.flowOn));
  }
  setTravel(e, t = 0, n = 0) {
    let r = d.ROAD_FLOW;
    (this.flow.value.x = (e / r.cellsM[0]) % r.wrapCells),
      (this.flow.value.y = (e / r.cellsM[1]) % r.wrapCells),
      (this.flow.value.z = (e / r.seamM) % 1);
    let i = Um(this.grainState, t, n);
    this.grain.value.set(i.len[0], i.len[1], i.phase[1]), (this.flow.value.w = i.phase[0]);
  }
  update(e, t = 1 / 60, observation = e) {
    if (!e) {
      for (let e = 0; e < 6; e += 1) this.lines.hide(e);
      (this.surface.mesh.visible = !1),
        this.lines.commit(),
        (this.edgeCount = 0),
        (this.laneCount = 0),
        this.laneGate.on.fill(false),
        this.laneGate.level.fill(0),
        (this.laneGate.ready = !1),
        this.centre.t > 0 && (this.centre = Wm()),
        (this.bounds = null);
      return;
    }
    let n = d.LANE_WIDTH_M / 2,
      r = zm(e, this.laneGate, t);
    this.laneCount = Bm(this.laneGate);
    const measured = this.laneGate.on.map((on, index) => on && observation?.lanes[index]?.prob >= 0.5);
    let i = Km(this.centre, observation, measured, this.traffic, t, this.centreOn);
    for (let t = 0; t < 4; t += 1) {
      let a = e.lanes[t];
      if (!a || a.xf.length < 2 || r[t] <= 0.01) {
        this.lines.hide(t);
        continue;
      }
      let o = Jm(a, Z, this.rsLanes[t]),
        s = (t === 1 || t === 2 ? 0.95 : 0.78) * r[t] * (0.6 + 0.4 * a.prob),
        c =
          i[t] > 0.002
            ? this.lineColor.copy(this.laneColor).lerp(this.centreColor, i[t])
            : this.laneColor;
      this.lines.setRibbon(t, o, n, n, c, (e, t) => s * Xm(t));
    }
    let a = 0,
      o = d.EDGE_WIDTH_M / 2;
    for (let t = 0; t < 2; t += 1) {
      let n = e.edges[t];
      if (!n || n.xf.length < 2 || n.std > 2.5) {
        this.lines.hide(4 + t);
        continue;
      }
      a += 1;
      let r = Jm(n, Z, this.rsEdges[t]),
        i = 0.9 * Math.max(0.3, Math.min(1, (2.5 - n.std) / 1.8));
      this.lines.setRibbon(4 + t, r, o, o, this.edgeColor, (e, t) => i * Xm(t));
    }
    (this.edgeCount = a), this.lines.commit(), this.updateKerbs(e);
    let s = this.boundary(e, `left`),
      c = this.boundary(e, `right`);
    if (((this.bounds = s && c ? { left: s, right: c } : null), s && c)) {
      let e = this.rsL;
      for (let t = 0; t < Z.length; t += 1)
        (e.valid[t] = s.valid[t] && c.valid[t] ? 1 : 0),
          (e.yl[t] = (s.yl[t] + c.yl[t]) / 2),
          (e.zu[t] = Math.min(s.zu[t], c.zu[t]) - d.GROUND_LIFT_M);
      this.surfaceColor.copy(this.groundColor).lerp(this.roadColor, this.level),
        this.surfaceStrip(e, s, c),
        this.surface.commit(),
        this.level <= 0.01 && (this.surface.mesh.visible = !1);
    } else this.surface.mesh.visible = !1;
  }
  updateKerbs(e) {
    let t = d.KERB,
      n = this.surface,
      r = this.level,
      i = t.heightM * r,
      a = d.EDGE_WIDTH_M / 2,
      o = a + t.vergeM,
      s = this.kerbStep.copy(this.groundColor).lerp(this.kerbColor, r),
      c = this.kerbTop.copy(this.groundColor).lerp(this.vergeColor, r),
      l = qm * 2;
    for (let t = 0; t < 2; t += 1) {
      let u = e.edges[t],
        d = this.kerbsOn && r > 0.01 && u && u.xf.length > 1 && u.std <= 2.5,
        f = this.rsEdges[t],
        p = t === 0 ? 1 : -1,
        m = -1;
      if (d) for (let e = 0; e < qm; e += 1) f.valid[e] && (m = e);
      let h = (1 + t * 3) * l;
      for (let e = 0; e < qm; e += 1) {
        let t = h + e * 2,
          r = t + l,
          u = r + l;
        if (m < 1) {
          for (let e = t; e <= u; e += l)
            n.writeVert(e, 0, 0, 0, s, 0), n.writeVert(e + 1, 0, 0, 0, s, 0);
          continue;
        }
        let d = Math.min(e, m),
          g = Math.max(0, d - 1),
          _ = Math.min(m, d + 1),
          v = Z[_] - Z[g],
          y = f.yl[_] - f.yl[g],
          b = Math.hypot(v, y) || 1;
        (v /= b), (y /= b);
        let x = -y * p,
          S = v * p,
          C = Z[d] + x * a,
          w = f.yl[d] + S * a,
          T = Z[d] + x * o,
          E = f.yl[d] + S * o;
        n.writeVert(t, C, w, 0, s, 0),
          n.writeVert(t + 1, C, w, i, c, 0),
          n.writeVert(r, C, w, i, c, 0),
          n.writeVert(r + 1, T, E, i, c, 0),
          n.writeVert(u, T, E, i, c, 0),
          n.writeVert(u + 1, T, E, 0, s, 0);
      }
    }
  }
  boundary(e, t) {
    let n = e.edges[t === `left` ? 0 : 1],
      r = t === `left` ? 1 : -1,
      i =
        t === `left`
          ? this.rsEdgeL || (this.rsEdgeL = Jm(null))
          : this.rsEdgeR || (this.rsEdgeR = Jm(null));
    if (((this.assumed[t] = !(n && n.xf.length > 1 && n.std < 2.5)), !this.assumed[t]))
      return Jm(n, Z, i);
    let a = t === `left` ? 0 : 3,
      o = t === `left` ? 1 : 2,
      s = e.lanes[a],
      c = e.lanes[o],
      l = null,
      u = 0;
    if (
      (s && s.xf.length > 1 && this.laneGate.on[a]
        ? ((l = s), (u = d.ROAD_FALLBACK_MARGIN_M))
        : c && c.xf.length > 1 && this.laneGate.on[o]
          ? ((l = c), (u = d.ROAD_FALLBACK_MARGIN_M))
          : e.path && e.path.xf.length > 1 && ((l = e.path), (u = 7)),
      !l)
    )
      return null;
    let f = Jm(l, Z, i);
    for (let e = 0; e < Z.length; e += 1) f.yl[e] += r * u;
    return f;
  }
  surfaceStrip(e, t, n) {
    let r = this.surface,
      i = -1;
    for (let t = 0; t < Z.length; t += 1) e.valid[t] && (i = t);
    r.mesh.visible = i >= 1;
    for (let e = 0; e < Z.length; e += 1) {
      let a = Math.min(e, Math.max(0, i)),
        o = Z[a];
      r.writeVert(e * 2, o, t.yl[a], 0, this.surfaceColor, 1),
        r.writeVert(e * 2 + 1, o, n.yl[a], 0, this.surfaceColor, 1);
    }
  }
};
var $m = class {
  constructor(e, t, n) {
    (this.mat = new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2 })),
      (this.ribbon = new Zm(d.PATH.band.length - 1, this.mat)),
      (this.ribbon.mesh.renderOrder = 2),
      e.scene.add(this.ribbon.mesh),
      (this.rs = Jm(null)),
      (this.color = new J(t)),
      (this.idle = new J(n?.pathIdle || `#8D96A3`)),
      (this.tmp = new J()),
      (this.length = 0),
      (this.engaged = !1),
      (this.level = 0),
      (this.style = `accent`);
  }
  setAccent(e) {
    this.color.set(e);
  }
  setTheme(e) {
    this.idle.set(e.pathIdle || `#8D96A3`);
  }
  setStyle(e) {
    this.style = e === `rainbow` ? `rainbow` : `accent`;
  }
  setLevel(e) {
    (this.mat.opacity = e), (this.ribbon.mesh.visible = e > 0.01);
  }
  setEngaged(e) {
    this.engaged = !!e;
  }
  update(e, t, n = 1 / 60, r = 0) {
    let i = d.PATH;
    this.level += (+!!this.engaged - this.level) * (1 - Math.exp(-Math.min(n, 0.1) / i.easeS));
    let a = i.band,
      o = a.length - 1,
      s = Z.length;
    if (!e || e.xf.length < 2) {
      for (let e = 0; e < o; e += 1) this.ribbon.hide(e);
      this.ribbon.commit(), (this.length = 0);
      return;
    }
    let c = Jm(e, Z, this.rs),
      l = e.xf[e.xf.length - 1],
      u = Math.min(l, 110);
    t != null && (u = Math.min(u, t - d.PATH_END_BEFORE_LEAD_M));
    let f = -2.5;
    (u = Math.max(-2, u)),
      this.length > f &&
        (u = this.length + (u - this.length) * (1 - Math.exp(-Math.min(n, 0.1) * 7))),
      (this.length = u);
    for (let e = 1; e < Z.length; e += 1) Z[e - 1] > u && (c.valid[e] = 0);
    let p = d.PATH_WIDTH_M / 2,
      m = Math.max(1, u - f),
      h = this.level,
      g = i.idleAlpha + (1 - i.idleAlpha) * h,
      _ = this.style === `rainbow` && h > 0.01,
      v = (e, t) => {
        if (_) {
          let e = ((((t + r) / i.rainbow.waveM) % 1) + 1) % 1;
          this.tmp.setHSL(e, i.rainbow.saturation, i.rainbow.lightness);
        } else this.tmp.copy(this.color);
        return h >= 0.999 ? this.tmp : this.tmp.lerpColors(this.idle, this.tmp, h);
      },
      y = (e) => {
        if (e < f) return 0;
        let t = 0.84 * (1 - Math.min(1, (e - f) / m)) ** 1.15 + 0.08,
          n = Math.min(1, (u - e) / 2),
          r = Math.min(1, (e - f) / 2);
        return g * t * Math.max(0, n) * r;
      },
      b = this.ribbon,
      x = -1;
    for (let e = 0; e < s; e += 1) c.valid[e] && (x = e);
    for (let e = 0; e < s; e += 1) {
      let t = e <= x ? e : x;
      if (t < 0) {
        for (let t = 0; t < o; t += 1) {
          let n = (t * s + e) * 2;
          b.writeVert(n, 0, 0, 0, this.color, 0), b.writeVert(n + 1, 0, 0, 0, this.color, 0);
        }
        continue;
      }
      let n = Z[t],
        r = c.yl[t],
        i = c.zu[t],
        l = Math.max(0, t - 1),
        u = Math.min(x, t + 1),
        d = Z[u] - Z[l],
        f = c.yl[u] - c.yl[l],
        m = Math.hypot(d, f) || 1;
      (d /= m), (f /= m);
      let h = -f,
        g = d,
        _ = e <= x ? y(n) : 0,
        S = v(e, n);
      for (let t = 0; t < o; t += 1) {
        let o = (t * s + e) * 2,
          c = a[t][0] * p,
          l = a[t + 1][0] * p;
        b.writeVert(o, n + h * c, r + g * c, i, S, _ * a[t][1]),
          b.writeVert(o + 1, n + h * l, r + g * l, i, S, _ * a[t + 1][1]);
      }
    }
    this.ribbon.commit();
  }
};
var eh = 96;
var th = class {
  constructor(e, t) {
    (this.pos = new Float32Array(576)), (this.col = new Float32Array(768));
    let n = [];
    for (let e = 0; e < 95; e += 1) {
      let t = e * 2;
      n.push(t, t + 1, t + 2, t + 1, t + 3, t + 2);
    }
    (this.geometry = new co()),
      this.geometry.setAttribute(`position`, new qa(this.pos, 3)),
      this.geometry.setAttribute(`color`, new qa(this.col, 4)),
      this.geometry.setIndex(n),
      (this.mesh = new $o(
        this.geometry,
        new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2 }),
      )),
      (this.mesh.frustumCulled = !1),
      (this.mesh.renderOrder = 2),
      (this.mesh.visible = !1),
      e.scene.add(this.mesh),
      (this.color = new J(t)),
      (this.tmp = new W()),
      (this.level = 0),
      (this.count = 0);
  }
  setAccent(e) {
    this.color.set(e);
  }
  setLevel(e) {
    this.mesh.material.opacity = e;
  }
  draw(e, t = 1 / 60) {
    if (((this.level += (+!!e - this.level) * Math.min(1, t * 5)), !e)) {
      if (this.level < 0.02) {
        (this.mesh.visible = !1), (this.count = 0);
        return;
      }
      for (let e = 0; e < this.count * 2; e += 1) this.col[e * 4 + 3] *= 0.85;
      this.geometry.attributes.color.needsUpdate = !0;
      return;
    }
    let n = d.ROUTE,
      r = Math.min(e.n, eh),
      i = n.widthM / 2,
      { r: a, g: o, b: s } = this.color,
      c = e.s[r - 1];
    for (let t = 0; t < eh; t += 1) {
      let l = Math.min(t, r - 1),
        u = Math.max(0, l - 1),
        f = Math.min(r - 1, l + 1),
        p = e.x[f] - e.x[u],
        m = e.y[f] - e.y[u],
        h = Math.hypot(p, m) || 1;
      (p /= h), (m /= h);
      let g = e.s[l],
        _ = 0;
      if (t < r && g >= e.startS) {
        let t = Math.min(1, (g - e.startS) / n.peelM),
          r = Math.min(1, (c - g) / 12),
          i = Math.max(0, Math.min(1, (n.fadeToM - e.x[l]) / (n.fadeToM - n.fadeFromM)));
        _ = n.opacity * t * Math.max(0, r) * i * this.level;
      }
      for (let n = 0; n < 2; n += 1) {
        let r = n === 0 ? 1 : -1,
          c = Xe(e.x[l] - m * i * r, e.y[l] + p * i * r, d.GROUND_LIFT_M + 0.005, this.tmp),
          u = t * 2 + n;
        (this.pos[u * 3] = c.x),
          (this.pos[u * 3 + 1] = c.y),
          (this.pos[u * 3 + 2] = c.z),
          (this.col[u * 4] = a),
          (this.col[u * 4 + 1] = o),
          (this.col[u * 4 + 2] = s),
          (this.col[u * 4 + 3] = _);
      }
    }
    (this.count = eh),
      (this.geometry.attributes.position.needsUpdate = !0),
      (this.geometry.attributes.color.needsUpdate = !0),
      (this.mesh.visible = !0);
  }
};
var nh = (e, t, n) => Math.max(t, Math.min(n, e));
function rh(e) {
  if (e.length < 3) return e;
  let t = [e[0]];
  for (let n = 0; n < e.length - 1; n += 1) {
    let r = e[n],
      i = e[n + 1];
    t.push({ x: r.x * 0.75 + i.x * 0.25, y: r.y * 0.75 + i.y * 0.25 }),
      t.push({ x: r.x * 0.25 + i.x * 0.75, y: r.y * 0.25 + i.y * 0.75 });
  }
  return t.push(e[e.length - 1]), t;
}
function ih(e, t = d.ROUTE) {
  if (!Array.isArray(e) || e.length < 2) return null;
  let n = (t.maxHeadingErrDeg * Math.PI) / 180,
    r = null;
  for (let t = 0; t < e.length - 1; t += 1) {
    let i = e[t],
      a = e[t + 1],
      o = a.xf - i.xf,
      s = a.yl - i.yl,
      c = o * o + s * s;
    if (c < 1e-4 || Math.abs(Math.atan2(s, o)) > n) continue;
    let l = nh(-(i.xf * o + i.yl * s) / c, 0, 1),
      u = i.xf + o * l,
      d = i.yl + s * l,
      f = Math.hypot(u, d);
    (!r || f < r.d) && (r = { i: t, px: u, py: d, d: f });
  }
  if (!r || r.d > t.snapM) return null;
  let i = t.aheadM + t.reserveM,
    a = [{ x: 0, y: 0 }],
    o = 0;
  for (let n = r.i + 1; n < e.length && o < i; n += 1) {
    let s = e[n].xf - r.px,
      c = e[n].yl - r.py,
      l = a[a.length - 1],
      u = Math.hypot(s - l.x, c - l.y);
    if (u < 0.5) continue;
    if (o + u > i) {
      let e = (i - o) / u;
      (s = l.x + (s - l.x) * e), (c = l.y + (c - l.y) * e), (u = i - o);
    }
    let d = Math.max(1, Math.ceil(u / t.cornerM));
    for (let e = 1; e <= d; e += 1)
      a.push({ x: l.x + ((s - l.x) * e) / d, y: l.y + ((c - l.y) * e) / d });
    o += u;
  }
  if (a.length < 2 || o < t.stepM * 2) return null;
  a = rh(rh(a));
  let s = [0],
    c = [0],
    l = t.stepM;
  for (let e = 1; e < a.length; e += 1) {
    let n = a[e - 1].x,
      r = a[e - 1].y,
      i = Math.hypot(a[e].x - n, a[e].y - r);
    for (; i >= l; ) {
      let o = l / i;
      (n += (a[e].x - n) * o),
        (r += (a[e].y - r) * o),
        s.push(n),
        c.push(r),
        (i -= l),
        (l = t.stepM);
    }
    l -= i;
  }
  return s.length < 3
    ? null
    : {
        x: Float32Array.from(s),
        y: Float32Array.from(c),
        n: s.length,
        step: t.stepM,
        offsetM: r.d,
      };
}
function ah(e = 96) {
  return {
    x: new Float32Array(e),
    y: new Float32Array(e),
    s: new Float32Array(e),
    n: 0,
    startS: 0,
    fitDeg: 0,
  };
}
function oh(e, t, n, r, i, a, o = d.ROUTE) {
  let { x: s, y: c, n: l, step: u } = e;
  a.n = 0;
  let f = Math.max(0, t / u),
    p = Math.floor(f);
  if (p >= l - 3) return null;
  let m = f - p,
    h = s[p] + (s[p + 1] - s[p]) * m,
    g = c[p] + (c[p + 1] - c[p]) * m,
    _ = Math.atan2(c[p + 2] - c[p], s[p + 2] - s[p]) - Math.atan2(c[2] - c[0], s[2] - s[0]),
    v = Math.cos(-_),
    y = Math.sin(-_),
    b = a.x.length,
    x = 0;
  (a.x[0] = 0), (a.y[0] = 0), (a.s[0] = 0), (x = 1);
  for (let e = p + 1; e < l && x < b; e += 1) {
    let t = (e - f) * u;
    if (t > o.aheadM) break;
    let n = s[e] - h,
      r = c[e] - g;
    (a.x[x] = n * v - r * y), (a.y[x] = n * y + r * v), (a.s[x] = t), (x += 1);
  }
  if (x < 3) return null;
  let S = 0;
  if (n && i > o.fitFromM + 2 * u) {
    let e = 0,
      t = 0,
      r = 0,
      s = Math.min(i, o.fitToM);
    for (let i = 1; i < x; i += 1) {
      let c = a.x[i];
      if (!(c < o.fitFromM)) {
        if (c > s || a.s[i] > s * 1.3) break;
        (e += c * nh(n(c) - a.y[i], -1.5, 1.5)), (t += c * c), (r += 1);
      }
    }
    r >= 3 && (S = nh(e / t, (-o.fitMaxDeg * Math.PI) / 180, (o.fitMaxDeg * Math.PI) / 180));
  }
  if (S !== 0) {
    let e = Math.cos(S),
      t = Math.sin(S);
    for (let n = 1; n < x; n += 1) {
      let r = a.x[n],
        i = a.y[n];
      (a.x[n] = r * e - i * t), (a.y[n] = r * t + i * e);
    }
  }
  (a.n = x), (a.fitDeg = (S * 180) / Math.PI);
  let C = -1;
  for (let e = 1; e < x; e += 1) {
    if (a.s[e] < o.minStartM) continue;
    let t = a.x[e];
    if (n && t <= i) {
      if (Math.abs(a.y[e] - n(t)) > o.divergeM) {
        C = Math.max(o.minStartM, a.s[e] - o.peelM);
        break;
      }
      if (t > r) {
        C = a.s[e];
        break;
      }
    } else if (t > r || !n) {
      C = a.s[e];
      break;
    }
  }
  return C < 0 ? null : ((a.startS = C), a);
}
function fg(e, t, n) {
  let r = d.WHEEL.maxStepFrac * ((2 * Math.PI) / d.WHEEL.spokes),
    i = (e / Math.max(0.1, n)) * t;
  return r * Math.tanh(i / r);
}
var pg = [`Body`, `Glass`, `Taillight`, `Tire`, `Trim`, `Rim`, `Headlight`, `BlinkerL`, `BlinkerR`];
var mg = {
  Tire: 4,
  Trim: 4,
  Rim: 5,
  Body: 5,
  Glass: 6,
  Taillight: 7,
  Headlight: 7,
  BlinkerL: 7,
  BlinkerR: 7,
};
var hg = 8006172;
function gg(e) {
  return (
    (e.onBeforeCompile = (e) => {
      (e.vertexShader = e.vertexShader
        .replace(
          `#include <common>`,
          `#include <common>
attribute float instanceOpacity;
varying float vInstOpacity;`,
        )
        .replace(
          `#include <begin_vertex>`,
          `#include <begin_vertex>
vInstOpacity = instanceOpacity;`,
        )),
        (e.fragmentShader = e.fragmentShader
          .replace(
            `#include <common>`,
            `#include <common>
varying float vInstOpacity;`,
          )
          .replace(
            `#include <color_fragment>`,
            `#include <color_fragment>
diffuseColor.a *= vInstOpacity;`,
          ));
    }),
    (e.customProgramCacheKey = () => `instance-opacity`),
    e
  );
}
function _g(e, { instanced: t = !1 } = {}) {
  let n = t,
    r = (e) => (t ? gg(e) : e);
  return {
    Body: r(
      new Pl({
        color: 16777215,
        roughness: 0.62,
        metalness: 0,
        envMapIntensity: 0.8,
        transparent: n,
      }),
    ),
    Glass: r(
      new Pl({
        color: e.carGlass,
        roughness: 0.06,
        metalness: 0,
        envMapIntensity: 1.6,
        transparent: n,
      }),
    ),
    Taillight: r(
      new Pl({
        color: e.carTail,
        emissive: e.carTail,
        emissiveIntensity: 0.6,
        roughness: 0.35,
        transparent: n,
      }),
    ),
    Tire: r(new Pl({ color: e.carTire, roughness: 0.92, envMapIntensity: 0.4, transparent: n })),
    Trim: r(new Pl({ color: e.carTrim, roughness: 0.7, envMapIntensity: 0.5, transparent: n })),
    Rim: r(
      new Pl({
        color: e.carRim,
        roughness: 0.32,
        metalness: 0.85,
        envMapIntensity: 1,
        transparent: n,
      }),
    ),
    Headlight: r(
      new Pl({
        color: 16054008,
        emissive: 16777215,
        emissiveIntensity: 0.18,
        roughness: 0.3,
        transparent: n,
      }),
    ),
    BlinkerL: r(
      new Pl({
        color: hg,
        emissive: 16752656,
        emissiveIntensity: 0,
        roughness: 0.35,
        transparent: n,
      }),
    ),
    BlinkerR: r(
      new Pl({
        color: hg,
        emissive: 16752656,
        emissiveIntensity: 0,
        roughness: 0.35,
        transparent: n,
      }),
    ),
  };
}
function vg(e, t) {
  e.Glass.color.set(t.carGlass),
    e.Taillight.color.set(t.carTail),
    e.Taillight.emissive.set(t.carTail),
    e.Tire.color.set(t.carTire),
    e.Trim.color.set(t.carTrim),
    e.Rim.color.set(t.carRim);
}
var yg = null;
function bg() {
  if (yg) return yg;
  let e = document.createElement(`canvas`);
  (e.width = 64), (e.height = 128);
  let t = e.getContext(`2d`),
    n = t.createImageData(64, 128),
    r = (e, t) => {
      let n = Math.max(0, Math.min(1, (1 - e) / (1 - t)));
      return n * n * (3 - 2 * n);
    };
  for (let e = 0; e < 128; e += 1)
    for (let t = 0; t < 64; t += 1) {
      let i = Math.abs(((t + 0.5) / 64) * 2 - 1),
        a = Math.abs(((e + 0.5) / 128) * 2 - 1),
        o = Math.round(255 * r(i, 0.5) * r(a, 0.66)),
        s = (e * 64 + t) * 4;
      (n.data[s] = o), (n.data[s + 1] = o), (n.data[s + 2] = o), (n.data[s + 3] = 255);
    }
  return t.putImageData(n, 0, 0), (yg = new ec(e)), yg;
}
var xg = { widthM: 2.2, lengthM: 3.4, gapM: 0.3, fullM: 15, maxLong: 3, maxWide: 1.3 };
function Sg(e, t = xg) {
  let n = Math.max(1, Math.min(t.maxLong, e / t.fullM));
  return { long: n, wide: 1 + ((n - 1) / (t.maxLong - 1)) * (t.maxWide - 1) };
}
var Cg = null;
function wg() {
  if (Cg) return Cg;
  let e = document.createElement(`canvas`);
  (e.width = 128), (e.height = 192);
  let t = e.getContext(`2d`),
    n = t.createImageData(128, 192),
    r = (e, t, n) => {
      let r = Math.max(0, Math.min(1, (n - e) / (t - e)));
      return r * r * (3 - 2 * r);
    },
    i = 0.55,
    a = Math.hypot(1, i),
    o = [1, 0.72, 0.46];
  for (let e = 0; e < 192; e += 1)
    for (let t = 0; t < 128; t += 1) {
      let s = Math.abs(((t + 0.5) / 128 - 0.5) * xg.widthM),
        c = ((e + 0.5) / 192) * xg.lengthM,
        l = 1 - r(0.78, 0.94, s),
        u = 0;
      for (let e = 0; e < 3; e += 1) {
        let t = Math.abs(c - (0.34 + e * 0.98 + i * s)) / a,
          n = 1 - r(0.1, 0.16, t),
          d = 0.34 * Math.exp(-((t / 0.26) ** 2));
        u = Math.max(u, o[e] * l * (n + d * (1 - n)));
      }
      let d = Math.round(255 * Math.min(1, u)),
        f = (e * 128 + t) * 4;
      (n.data[f] = d), (n.data[f + 1] = d), (n.data[f + 2] = d), (n.data[f + 3] = 255);
    }
  return t.putImageData(n, 0, 0), (Cg = new ec(e)), Cg;
}
async function Tg(e, t) {
  let n = await new fh().loadAsync(e);
  n.scene.updateMatrixWorld(!0);
  let r = new Map(pg.map((e) => [e, []])),
    i = [];
  n.scene.traverse((e) => {
    if (!e.isMesh || Array.isArray(e.material)) return;
    let t = e.geometry.clone();
    t.applyMatrix4(e.matrixWorld);
    for (let e of Object.keys(t.attributes))
      e !== `position` && e !== `normal` && t.deleteAttribute(e);
    t.attributes.normal || t.computeVertexNormals();
    let n = String(e.material?.name || `Body`).split(`.`)[0],
      a = pg.find((e) => e.toLowerCase() === n.toLowerCase()) || `Body`;
    r.get(a).push(t), i.push(t);
  });
  let a = i.every((e) => e.index),
    o = [],
    s = 0;
  for (let [e, t] of r) {
    if (!t.length) continue;
    let n = sh(a ? t : t.map((e) => (e.index ? e.toNonIndexed() : e)), !1);
    (s += (n.index ? n.index.count : n.attributes.position.count) / 3),
      o.push({ name: e, geometry: n });
  }
  if (!o.length) throw Error(`${e}: no meshes`);
  let c = new ka();
  for (let e of o) e.geometry.computeBoundingBox(), c.union(e.geometry.boundingBox);
  let l = c.getSize(new W()),
    u = {
      parts: o,
      length: l.z,
      width: l.x,
      height: l.y,
      triangles: s,
      box: c,
      fallback: !1,
      url: e,
    },
    d = Ng(u, t);
  return (
    d.length
      ? console.warn(`[model] ${e}:`, d.join(`; `))
      : console.info(
          `[model] ${e}: ${l.x.toFixed(2)}×${l.y.toFixed(2)}×${l.z.toFixed(2)} m (W×H×L incl. mirrors), ${s} tris`,
        ),
    u
  );
}
function Eg(e) {
  let t = e.parts.find((e) => e.name === `Tire`)?.geometry;
  if (!t?.attributes?.position) return null;
  let n = t.attributes.position;
  t.computeBoundingBox();
  let r = (t.boundingBox.min.z + t.boundingBox.max.z) / 2,
    i = [new ka(), new ka(), new ka(), new ka()],
    a = new W();
  for (let e = 0; e < n.count; e += 1)
    a.fromBufferAttribute(n, e), i[+(a.x > 0) + (a.z > r ? 2 : 0)].expandByPoint(a);
  if (i.some((e) => e.isEmpty())) return null;
  let o = i.map((e) => ({
      x: (e.min.x + e.max.x) / 2,
      y: (e.min.y + e.max.y) / 2,
      z: (e.min.z + e.max.z) / 2,
      r: (e.max.y - e.min.y) / 2,
      w: e.max.x - e.min.x,
      side: e.min.x + e.max.x > 0 ? 1 : -1,
    })),
    s = (e, t, n) => {
      for (let r = 0; r < 4; r += 1) {
        let i = o[r];
        if (Math.abs(e - i.x) < i.w * 0.75 && Math.hypot(t - i.y, n - i.z) < i.r * 1.02) return r;
      }
      return -1;
    },
    c = [],
    l = [];
  for (let t of e.parts) {
    let e = t.geometry;
    if ((t.name !== `Rim` && t.name !== `Trim`) || !e.index || !e.attributes.normal) {
      c.push(t);
      continue;
    }
    let n = e.attributes.position,
      r = e.attributes.normal,
      i = e.index,
      a = new Int8Array(n.count);
    for (let e = 0; e < n.count; e += 1) a[e] = s(n.getX(e), n.getY(e), n.getZ(e));
    let u = [],
      d = [];
    for (let e = 0; e < i.count; e += 3) {
      let t = i.getX(e),
        n = i.getX(e + 1),
        r = i.getX(e + 2),
        o = a[t];
      o >= 0 && a[n] === o && a[r] === o ? o === 0 && d.push(t, n, r) : u.push(t, n, r);
    }
    if (!d.length) {
      c.push(t);
      continue;
    }
    if (u.length) {
      let n = e.clone();
      n.setIndex(u), c.push({ name: t.name, geometry: n });
    }
    let f = new Map(),
      p = [],
      m = [],
      h = [];
    for (let e of d) {
      let t = f.get(e);
      t === void 0 &&
        ((t = f.size),
        f.set(e, t),
        p.push(n.getX(e) - o[0].x, n.getY(e) - o[0].y, n.getZ(e) - o[0].z),
        m.push(r.getX(e), r.getY(e), r.getZ(e))),
        h.push(t);
    }
    let g = new co();
    g.setAttribute(`position`, new Xa(p, 3)),
      g.setAttribute(`normal`, new Xa(m, 3)),
      g.setIndex(h),
      l.push({ name: t.name, geometry: g });
  }
  return l.length ? { bodyParts: c, wheelParts: l, sites: o } : null;
}
var Dg = new W(1, 0, 0);
var Og = new ui().setFromAxisAngle(new W(0, 1, 0), Math.PI);
var kg = new ui();
var Ag = new W();
var jg = new W(1, 1, 1);
function Mg(e, t, n) {
  return (
    kg.setFromAxisAngle(Dg, e.side < 0 ? -t : t),
    e.side > 0 && kg.premultiply(Og),
    n.compose(Ag.set(e.x, e.y, e.z), kg, jg)
  );
}
function Ng(e, t) {
  let n = [],
    r = e.box,
    i = t.startsWith(`ego`);
  Math.abs(r.min.y) > 0.05 && n.push(`ground is at y=${r.min.y.toFixed(3)} (expected 0)`),
    Math.abs((r.min.x + r.max.x) / 2) > 0.05 && n.push(`not centred on x`),
    !i &&
      Math.abs(r.max.z) > 0.08 &&
      n.push(`rear bumper at z=${r.max.z.toFixed(3)} (expected 0, car extends to -Z)`),
    i &&
      Math.abs(r.min.z) > 0.08 &&
      n.push(`front bumper at z=${r.min.z.toFixed(3)} (expected 0, ego extends to +Z)`),
    e.width > e.length && n.push(`wider than long — forward axis is probably wrong`);
  let a = d.TRI_LIMITS[t] ?? 2e4;
  return e.triangles > a && n.push(`${e.triangles} triangles > ${a}`), n;
}
var Pg = class {
  constructor(e, t, n, r, { spin: i = !1 } = {}) {
    (this.spin = i),
      (this.wheelMeshes = []),
      (this.sites = []),
      (this.radius = 0.33),
      (this.wLocal = new q()),
      (this.wWorld = new q()),
      (this.scene = e),
      (this.materials = t),
      (this.shadowMat = n),
      (this.max = r),
      (this.meshes = []),
      (this.length = d.CAR_DIMS.length),
      (this.ready = !1);
  }
  setTemplate(e, t) {
    for (let e of [...this.meshes, ...this.wheelMeshes])
      this.scene.remove(e), e.geometry.dispose(), e.dispose?.();
    (this.meshes = []), (this.wheelMeshes = []), (this.length = e.length);
    let n = this.spin ? Eg(e) : null;
    (this.sites = n ? n.sites : []), n && (this.radius = n.sites[0].r);
    for (let e of n ? n.wheelParts : []) {
      let t = e.geometry;
      t.setAttribute(`instanceOpacity`, new _s(new Float32Array(this.max * 4), 1).setUsage(wr));
      let n = new Ts(t, this.materials[e.name] || this.materials.Body, this.max * 4);
      n.instanceMatrix.setUsage(wr),
        (n.renderOrder = mg[e.name] ?? 5),
        (n.frustumCulled = !1),
        (n.count = 0),
        this.wheelMeshes.push(n),
        this.scene.add(n);
    }
    for (let r of n ? n.bodyParts : e.parts) {
      let e = r.geometry.clone();
      e.setAttribute(`instanceOpacity`, new _s(new Float32Array(this.max), 1).setUsage(wr));
      let n = new Ts(e, this.materials[r.name] || this.materials.Body, this.max);
      n.instanceMatrix.setUsage(wr),
        r.name === `Body` && n.setColorAt(0, t),
        (n.renderOrder = mg[r.name] ?? 5),
        (n.frustumCulled = !1),
        (n.count = 0),
        (n.userData.part = r.name),
        this.meshes.push(n),
        this.scene.add(n);
    }
    let r = new bl(Math.min(e.width, 1.95) + 0.7, e.length + 0.9);
    r.rotateX(-Math.PI / 2),
      r.translate(0, 0.012, -e.length / 2),
      r.setAttribute(`instanceOpacity`, new _s(new Float32Array(this.max), 1).setUsage(wr));
    let i = new Ts(r, this.shadowMat, this.max);
    (i.renderOrder = 3),
      (i.frustumCulled = !1),
      (i.count = 0),
      (i.userData.part = `Shadow`),
      this.meshes.push(i),
      this.scene.add(i),
      (this.ready = !0);
  }
  write(e, t, n, r, i = 0) {
    for (let i of this.meshes)
      i.setMatrixAt(e, t),
        (i.geometry.attributes.instanceOpacity.array[e] = n),
        i.userData.part === `Body` && i.setColorAt(e, r);
    if (this.wheelMeshes.length)
      for (let r = 0; r < 4; r += 1) {
        this.wWorld.multiplyMatrices(t, Mg(this.sites[r], i, this.wLocal));
        for (let t of this.wheelMeshes)
          t.setMatrixAt(e * 4 + r, this.wWorld),
            (t.geometry.attributes.instanceOpacity.array[e * 4 + r] = n);
      }
  }
  commit(e) {
    for (let t of this.meshes)
      (t.count = e),
        (t.instanceMatrix.needsUpdate = !0),
        (t.geometry.attributes.instanceOpacity.needsUpdate = !0),
        t.instanceColor && (t.instanceColor.needsUpdate = !0);
    for (let t of this.wheelMeshes)
      (t.count = e * 4),
        (t.instanceMatrix.needsUpdate = !0),
        (t.geometry.attributes.instanceOpacity.needsUpdate = !0);
  }
};
var Fg = class {
  constructor(e, t, n) {
    (this.world = e),
      (this.max = d.MAX_VEHICLES),
      (this.limit = this.max),
      (this.lod = { near: d.LOD.near, far: d.LOD.far }),
      (this.bodyColor = new J(t.carBody)),
      (this.accent = new J(n)),
      (this.tmpColor = new J()),
      (this.m4 = new q()),
      (this.q = new ui()),
      (this.pos = new W()),
      (this.scl = new W(1, 1, 1)),
      (this.yAxis = new W(0, 1, 0)),
      (this.materials = _g(t, { instanced: !0 })),
      (this.shadowMat = gg(
        new Vo({ color: 0, alphaMap: bg(), transparent: !0, depthWrite: !1, opacity: t.shadow }),
      )),
      (this.near = new Pg(e.scene, this.materials, this.shadowMat, this.max, { spin: !0 })),
      (this.wheelAngle = new Map()),
      (this.far = new Pg(e.scene, this.materials, this.shadowMat, this.max)),
      (this.isFar = new Map());
    let r = new bl(xg.widthM, xg.lengthM);
    r.rotateX(-Math.PI / 2),
      r.translate(0, 0, xg.lengthM / 2),
      (this.markerMat = new Vo({
        color: n,
        alphaMap: wg(),
        transparent: !0,
        depthWrite: !1,
        side: 2,
      })),
      (this.marker = new $o(r, this.markerMat)),
      (this.marker.renderOrder = 3),
      (this.marker.visible = !1),
      e.scene.add(this.marker),
      (this.lead = null),
      (this.maxPosts = 24);
    let i = new ac(0.15, 0.19, 0.62, 14);
    i.translate(0, 0.31, -0.19),
      i.setAttribute(`instanceOpacity`, new _s(new Float32Array(this.maxPosts), 1).setUsage(wr)),
      (this.postMat = gg(
        new Pl({ color: t.post, roughness: 0.85, envMapIntensity: 0.5, transparent: !0 }),
      )),
      (this.posts = new Ts(i, this.postMat, this.maxPosts)),
      this.posts.instanceMatrix.setUsage(wr),
      (this.posts.renderOrder = 4),
      (this.posts.frustumCulled = !1),
      (this.posts.count = 0),
      e.scene.add(this.posts),
      (this.noRot = new ui());
  }
  get length() {
    return this.near.length;
  }
  setTheme(e) {
    this.bodyColor.set(e.carBody),
      vg(this.materials, e),
      (this.shadowMat.opacity = e.shadow),
      this.postMat.color.set(e.post);
  }
  setAccent(e) {
    this.accent.set(e), this.markerMat.color.set(e);
  }
  setTemplate(e) {
    this.near.setTemplate(e, this.bodyColor);
  }
  setFarTemplate(e) {
    this.far.setTemplate(e, this.bodyColor);
  }
  setDetail({ vehicles: e, lodNear: t, lodFar: n }) {
    (this.limit = Math.max(1, Math.min(this.max, e))), (this.lod.near = t), (this.lod.far = n);
  }
  update(e, t, n = 1 / 60) {
    let r = 0;
    for (let t of e)
      !t.marker ||
        r >= this.maxPosts ||
        t.xf < -10 ||
        t.xf > d.MAX_RANGE_M ||
        (Xe(t.xf, t.yl, 0, this.pos),
        this.m4.compose(this.pos, this.noRot, this.scl),
        this.posts.setMatrixAt(r, this.m4),
        (this.posts.geometry.attributes.instanceOpacity.array[r] = t.opacity * 0.85),
        (r += 1));
    (this.posts.count = r),
      (this.posts.instanceMatrix.needsUpdate = !0),
      (this.posts.geometry.attributes.instanceOpacity.needsUpdate = !0);
    let i = e
        .filter((e) => !e.marker && e.xf > -40 && e.xf < d.MAX_RANGE_M)
        .sort((e, t) => Math.abs(e.xf) - Math.abs(t.xf))
        .slice(0, Math.min(this.max, this.limit))
        .sort((e, t) => t.xf - e.xf),
      a = new Map(),
      o = new Map(),
      s = 0,
      c = 0,
      l = null;
    for (let e of i) {
      let r = this.isFar.get(e.id) ?? e.xf > this.lod.far;
      r && e.xf < this.lod.near ? (r = !1) : !r && e.xf > this.lod.far && (r = !0),
        this.far.ready || (r = !1),
        a.set(e.id, r);
      let i = e.vAbs < -d.MOVING_ABS_SPEED,
        u = t(e.xf + this.length / 2) + (i ? Math.PI : Nt(e.vyl, e.vAbs));
      Xe(i ? e.xf + this.length : e.xf, e.yl, 0, this.pos),
        this.q.setFromAxisAngle(this.yAxis, u),
        this.m4.compose(this.pos, this.q, this.scl),
        this.tmpColor.copy(this.bodyColor).lerp(this.accent, 0.85 * e.leadBlend),
        r && this.far.write(c++, this.m4, e.opacity, this.tmpColor);
      let f =
        ((this.wheelAngle.get(e.id) ?? 0) + fg(i ? -e.vAbs : e.vAbs, n, this.near.radius)) %
        (Math.PI * 2);
      o.set(e.id, f),
        r || this.near.write(s++, this.m4, e.opacity, this.tmpColor, f),
        e.leadBlend > 0.01 && (!l || e.leadBlend > l.leadBlend) && (l = { ...e, yaw: u });
    }
    if (
      ((this.isFar = a),
      (this.wheelAngle = o),
      this.near.commit(s),
      this.far.commit(c),
      (this.lead = l),
      l)
    ) {
      let e = l.xf - xg.gapM,
        t = Sg(l.xf);
      this.marker.scale.set(t.wide, 1, t.long),
        Xe(e, l.yl, d.GROUND_LIFT_M * 2, this.marker.position),
        (this.marker.rotation.y = l.yaw),
        (this.markerMat.opacity = 0.95 * l.leadBlend * l.opacity),
        (this.marker.visible = !0);
    } else this.marker.visible = !1;
    return l;
  }
};
var Ig = 16718866;
var Lg = 16752656;
var Rg = 16774108;
var zg = null;
function Bg() {
  if (zg) return zg;
  let e = document.createElement(`canvas`);
  (e.width = 64), (e.height = 64);
  let t = e.getContext(`2d`),
    n = t.createRadialGradient(32, 32, 0, 32, 32, 32);
  return (
    n.addColorStop(0, `rgba(255,255,255,1)`),
    n.addColorStop(0.25, `rgba(255,255,255,0.55)`),
    n.addColorStop(0.6, `rgba(255,255,255,0.14)`),
    n.addColorStop(1, `rgba(255,255,255,0)`),
    (t.fillStyle = n),
    t.fillRect(0, 0, 64, 64),
    (zg = new ec(e)),
    zg
  );
}
function Vg(e, t, n = -1 / 0, r = 1 / 0) {
  let i = e?.attributes?.position;
  if (!i) return null;
  let a = new ka(),
    o = new W();
  for (let e = 0; e < i.count; e += 1)
    o.fromBufferAttribute(i, e), o.x * t > 0.05 && o.z > n && o.z < r && a.expandByPoint(o);
  return a.isEmpty() ? null : a;
}
var Hg = null;
function Ug() {
  if (Hg) return Hg;
  let e = document.createElement(`canvas`);
  (e.width = 64), (e.height = 128);
  let t = e.getContext(`2d`),
    n = t.createImageData(64, 128),
    r = (e, t, n) => {
      let r = Math.max(0, Math.min(1, (n - e) / (t - e)));
      return r * r * (3 - 2 * r);
    };
  for (let e = 0; e < 128; e += 1)
    for (let t = 0; t < 64; t += 1) {
      let i = (t + 0.5) / 64,
        a = (e + 0.5) / 128,
        o = r(0, 0.3, i) * r(0, 0.07, 1 - i),
        s = r(0, 0.26, a) * r(0, 0.26, 1 - a),
        c = 0.1 + 0.42 * i * i,
        l = 0.55 * Math.exp(-(((i - 0.9) / 0.03) ** 2)),
        u = Math.round(255 * Math.min(1, (c + l) * o * s)),
        d = (e * 64 + t) * 4;
      (n.data[d] = u), (n.data[d + 1] = u), (n.data[d + 2] = u), (n.data[d + 3] = 255);
    }
  return t.putImageData(n, 0, 0), (Hg = new ec(e)), Hg;
}
var Wg = class {
  get rearAxleXf() {
    let e = this.wheels?.sites;
    return e?.length ? -Math.max(...e.map((e) => e.z)) : null;
  }
  constructor(e, t) {
    (this.world = e),
      (this.group = new aa()),
      e.scene.add(this.group),
      (this.materials = _g(t)),
      Object.assign(this.materials.Body, {
        roughness: 0.34,
        metalness: 0.55,
        envMapIntensity: 1.5,
      }),
      this.materials.Body.color.set(d.EGO_COLORS[0].hex),
      this.materials.Taillight.emissive.set(Ig),
      (this.tailColor = new J(t.carTail)),
      (this.shadowMat = new Vo({
        color: 0,
        alphaMap: bg(),
        transparent: !0,
        depthWrite: !1,
        opacity: t.shadow + 0.1,
      })),
      (this.blinkMat = new Vo({ color: Lg })),
      (this.blinkers = { left: null, right: null }),
      (this.dims = { ...d.EGO_DIMS }),
      (this.brake = 0),
      (this.blinkLevel = { left: 0, right: 0 });
    let n = (e) =>
      new bo({
        map: Bg(),
        color: e,
        blending: 2,
        transparent: !0,
        opacity: 0,
        depthWrite: !1,
        depthTest: !1,
        fog: !1,
      });
    (this.haloMats = { brake: n(Ig), left: n(Lg), right: n(Lg) }),
      (this.halos = []),
      (this.stopMat = new Vo({ color: 3803917 })),
      (this.stopOff = new J(3803917)),
      (this.stopOn = new J(16725288)),
      (this.groundMat = new Vo({
        map: Bg(),
        vertexColors: !0,
        blending: 2,
        transparent: !0,
        depthWrite: !1,
      })),
      (this.groundGlow = null),
      (this.brakeCol = new J(Ig)),
      (this.headCol = new J(Rg)),
      (this.night = !1),
      (this.lamp = 0),
      (this.headMat = new bo({
        map: Bg(),
        color: Rg,
        blending: 2,
        transparent: !0,
        opacity: 0,
        depthWrite: !1,
        fog: !1,
      })),
      (this.zoneMats = {}),
      (this.zones = {}),
      (this.warnColor = new J(t.zone ?? t.warn)),
      (this.dangerColor = new J(t.danger));
    for (let t of [`left`, `right`]) {
      let n = new bl(3, 8.6);
      n.rotateX(-Math.PI / 2);
      let r = new Vo({
          color: this.warnColor,
          alphaMap: Ug(),
          transparent: !0,
          opacity: 0,
          depthWrite: !1,
          side: 2,
        }),
        i = new $o(n, r);
      i.position.set(t === `left` ? -3.4 : 3.4, 0.03, 3.4),
        t === `right` && (i.scale.x = -1),
        (i.renderOrder = 2),
        (i.visible = !1),
        e.scene.add(i),
        (this.zones[t] = i),
        (this.zoneMats[t] = r);
    }
    (this.zoneLevel = { left: 0, right: 0 }), (this.sceneLevel = 1);
  }
  setSceneLevel(e) {
    this.sceneLevel = e;
  }
  setTheme(e) {
    vg(this.materials, e),
      this.materials.Taillight.emissive.set(Ig),
      this.tailColor.set(e.carTail),
      (this.shadowMat.opacity = e.shadow + 0.1),
      this.warnColor.set(e.zone ?? e.warn),
      this.dangerColor.set(e.danger);
  }
  setColor(e) {
    this.materials.Body.color.set(e);
  }
  setTemplate(e, t = d.EGO_DIMS) {
    for (let e of [...this.group.children]) this.group.remove(e), e.isMesh && e.geometry?.dispose();
    (this.halos = []),
      (this.dims = { length: e.length, width: Math.min(e.width, t.width + 0.1), height: e.height });
    let n = Eg(e);
    for (let t of n ? n.bodyParts : e.parts)
      this.group.add(new $o(t.geometry, this.materials[t.name] || this.materials.Body));
    if (((this.wheels = null), n)) {
      let e = n.wheelParts.map((e) => {
        let t = new Ts(e.geometry, this.materials[e.name] || this.materials.Body, 4);
        return (t.frustumCulled = !1), this.group.add(t), t;
      });
      (this.wheels = { sites: n.sites, meshes: e, angle: 0, matrix: new q() }), this.placeWheels();
    }
    let r = new bl(this.dims.width + 0.8, e.length + 1);
    r.rotateX(-Math.PI / 2), r.translate(0, 0.012, e.length / 2);
    let i = new $o(r, this.shadowMat);
    (i.renderOrder = 3), this.group.add(i), (this.blinkers = { left: null, right: null });
    let a = (t) => e.parts.find((e) => e.name === t)?.geometry;
    if (!a(`BlinkerL`)) {
      let t = new ic(0.22, 0.09, 0.03);
      for (let n of [`left`, `right`]) {
        let r = new $o(t, this.blinkMat);
        r.position.set(
          (n === `left` ? -1 : 1) * (this.dims.width / 2 - 0.2),
          e.height * 0.55,
          e.length + 0.012,
        ),
          (r.visible = !1),
          this.group.add(r),
          (this.blinkers[n] = r);
      }
    }
    let o = (e, t, n) => {
        if (!e) return;
        let r = new Po(t),
          i = e.getSize(new W());
        r.position.set((e.min.x + e.max.x) / 2, (e.min.y + e.max.y) / 2, e.max.z + 0.04),
          r.scale.set(
            Math.max(n, Math.min(i.x * 2.6, i.x + 0.8)),
            Math.max(n * 0.8, Math.min(i.y * 5, i.y + 0.8)),
            1,
          ),
          (r.renderOrder = 6),
          this.group.add(r),
          this.halos.push(r);
      },
      s = e.length / 2;
    o(Vg(a(`Taillight`), -1, s), this.haloMats.brake, 0.95),
      o(Vg(a(`Taillight`), 1, s), this.haloMats.brake, 0.95);
    let c = this.blinkers.left
        ? new ka().setFromObject(this.blinkers.left)
        : Vg(a(`BlinkerL`), -1, s),
      l = this.blinkers.right
        ? new ka().setFromObject(this.blinkers.right)
        : Vg(a(`BlinkerR`), 1, s);
    o(c, this.haloMats.left, 0.8), o(l, this.haloMats.right, 0.8);
    let u = a(`Body`)?.attributes?.position;
    if (u) {
      let t = -1 / 0,
        n = e.height * 0.9;
      for (let r = 0; r < u.count; r += 1)
        u.getY(r) < e.height * 0.86 ||
          Math.abs(u.getX(r)) > 0.3 ||
          (u.getZ(r) > t && ((t = u.getZ(r)), (n = u.getY(r))));
      if (Number.isFinite(t)) {
        let e = new $o(new ic(0.5, 0.032, 0.03), this.stopMat);
        e.position.set(0, n - 0.028, t + 0.004), this.group.add(e);
        let r = new Po(this.haloMats.brake);
        r.position.set(0, n - 0.028, t + 0.05),
          r.scale.set(1.3, 0.5, 1),
          (r.renderOrder = 6),
          this.group.add(r),
          this.halos.push(r);
      }
    }
    this.headHalos = [];
    for (let e of [-1, 1]) {
      let t = Vg(a(`Headlight`), e, -1 / 0, s);
      if (!t) continue;
      let n = new Po(this.headMat);
      n.position.set((t.min.x + t.max.x) / 2, (t.min.y + t.max.y) / 2, t.min.z - 0.06),
        n.scale.set(0.62, 0.44, 1),
        (n.renderOrder = 6),
        (n.visible = !1),
        this.group.add(n),
        this.headHalos.push({ sprite: n, sign: e });
    }
    let f = (e, t, n) => {
        let r = new bl(e, t);
        return r.rotateX(-Math.PI / 2), r.translate(0, 0.035, n), r;
      },
      p = sh([f(this.dims.width + 1.4, 3.2, e.length + 1.1), f(this.dims.width + 2.8, 12, -5.6)]);
    p.setAttribute(`color`, new qa(new Float32Array(p.attributes.position.count * 3), 3)),
      (this.groundGlow = new $o(p, this.groundMat)),
      (this.groundGlow.frustumCulled = !1),
      (this.groundGlow.renderOrder = 4),
      this.group.add(this.groundGlow);
  }
  placeWheels() {
    let e = this.wheels;
    for (let t = 0; t < 4; t += 1) {
      Mg(e.sites[t], e.angle, e.matrix);
      for (let n of e.meshes) n.setMatrixAt(t, e.matrix);
    }
    for (let t of e.meshes) t.instanceMatrix.needsUpdate = !0;
  }
  update(e, t = 1 / 60, n = performance.now(), r = null) {
    for (let e of [`left`, `right`]) {
      let n = !!r?.[e];
      this.blinkLevel[e] += (+!!n - this.blinkLevel[e]) * Math.min(1, t * (n ? 60 : 28));
      let i = this.blinkLevel[e];
      this.blinkers[e] && (this.blinkers[e].visible = i > 0.5),
        (this.materials[e === `left` ? `BlinkerL` : `BlinkerR`].emissiveIntensity = 3.2 * i),
        (this.haloMats[e].opacity = 0.9 * i * this.sceneLevel);
    }
    this.wheels &&
      e &&
      ((this.wheels.angle =
        (this.wheels.angle + fg(e.vEgo, t, this.wheels.sites[0].r)) % (Math.PI * 2)),
      this.placeWheels()),
      (this.brake += (+!!e?.brakeLights - this.brake) * Math.min(1, t * 18));
    let i = this.brake;
    this.materials.Taillight.color.copy(this.tailColor).multiplyScalar(0.42 + 0.58 * i),
      (this.materials.Taillight.emissiveIntensity = 0.1 + 2.9 * i),
      (this.haloMats.brake.opacity = 0.85 * i * this.sceneLevel),
      this.stopMat.color.copy(this.stopOff).lerp(this.stopOn, i),
      (this.lamp += ((e && this.night ? 1 : 0) - this.lamp) * Math.min(1, t * 4));
    let a = this.lamp;
    (this.materials.Headlight.emissiveIntensity = 0.18 + 2.6 * a),
      (this.headMat.opacity = 0.5 * a * (1 - this.sceneLevel));
    let o = this.world.camera.position.x;
    for (let e of this.headHalos || [])
      e.sprite.visible = this.headMat.opacity > 0.01 && o * e.sign > -0.3;
    if (this.groundGlow) {
      let e = this.groundGlow.geometry.attributes.color,
        t = 0.42 * i,
        n = 0.34 * a;
      for (let n = 0; n < 4; n += 1)
        e.setXYZ(n, this.brakeCol.r * t, this.brakeCol.g * t, this.brakeCol.b * t);
      for (let t = 4; t < 8; t += 1)
        e.setXYZ(t, this.headCol.r * n, this.headCol.g * n, this.headCol.b * n);
      (e.needsUpdate = !0), (this.groundGlow.visible = i > 0.01 || a > 0.01);
    }
    for (let e of this.halos) e.visible = e.material.opacity > 0.01;
    for (let r of [`left`, `right`]) {
      let i = r === `left` ? e?.leftBlindspot : e?.rightBlindspot,
        a = r === `left` ? e?.leftBlinker : e?.rightBlinker;
      this.zoneLevel[r] += (+!!i - this.zoneLevel[r]) * Math.min(1, t * 6);
      let o = this.zoneMats[r],
        s = i && a;
      o.color.copy(s ? this.dangerColor : this.warnColor);
      let c = s ? 0.6 + 0.4 * Math.abs(Math.sin(n / 160)) : 1;
      (o.opacity = (s ? 0.9 : 0.62) * this.zoneLevel[r] * c * this.sceneLevel),
        (this.zones[r].visible = o.opacity > 0.01);
    }
  }
};
function Gg(e, t, n, r, i, a, o, s) {
  let c = new ic(1, 1, 1),
    l = c.attributes.position;
  for (let c = 0; c < l.count; c += 1) {
    let u = l.getY(c) > 0;
    l.setXYZ(c, l.getX(c) * (u ? n : e), u ? a : i, l.getZ(c) * (u ? r : t) + (u ? s : o));
  }
  return c.computeVertexNormals(), c;
}
function Kg(e, t, n, r, i, a) {
  let o = new ic(e, t, n);
  return o.translate(r, i, a), o;
}
function qg(e, t, n, r, i) {
  let a = new ac(e, e, t, 14, 1);
  return a.rotateZ(Math.PI / 2), a.translate(n, r, i), a;
}
function Jg(e) {
  for (let t of e)
    if ((t.deleteAttribute(`uv`), !t.index)) throw Error(`indexed geometry expected`);
  return sh(e, !1);
}
function Yg(e = `car`, t = null) {
  let n = t || (e === `ego` ? d.EGO_DIMS : d.CAR_DIMS),
    r = n.length,
    i = n.width,
    a = n.height,
    o = e === `ego`,
    s = o ? 0.92 : 0.86,
    c = -r * 0.5,
    l = o ? -r * 0.53 : -r * 0.48,
    u = [
      Gg(i, r, i - 0.08, r - 0.35, 0.2, s, c, c - 0.05),
      Kg(i - 0.5, 0.05, o ? 1.95 : 1.45, 0, a - 0.025, l + (o ? 0.12 : 0.05)),
    ],
    f = [
      Gg(i - 0.16, o ? 2.55 : 2.5, i - 0.48, o ? 2 : 1.5, s, a - 0.05, l, l + (o ? 0.12 : 0.05)),
    ],
    p = [
      Kg(0.42, 0.12, 0.04, i / 2 - 0.3, s - 0.16, 0),
      Kg(0.42, 0.12, 0.04, -(i / 2 - 0.3), s - 0.16, 0),
    ],
    m = o ? 0.35 : 0.33,
    h = i / 2 - 0.13,
    g = o ? -r + 0.85 : -r + 0.92,
    _ = o ? -0.75 : -0.95,
    v = [qg(m, 0.24, h, m, _), qg(m, 0.24, -h, m, _), qg(m, 0.24, h, m, g), qg(m, 0.24, -h, m, g)],
    y = [
      { name: `Body`, geometry: Jg(u) },
      { name: `Glass`, geometry: Jg(f) },
      { name: `Taillight`, geometry: Jg(p) },
      { name: `Tire`, geometry: Jg(v) },
    ];
  if (e === `ego`) for (let e of y) e.geometry.translate(0, 0, r);
  return { parts: y, length: r, width: i, height: a, fallback: !0 };
}
var Xg = (e) => document.getElementById(e);
function Zg(e, t) {
  e.textContent !== t && (e.textContent = t);
}
function Qg(e, t) {
  e.hidden !== t && (e.hidden = t);
}
var $g = {
  0: `안내`,
  1: `좌회전`,
  2: `우회전`,
  3: `왼쪽 분기`,
  4: `오른쪽 분기`,
  5: `회전교차로`,
  6: `톨게이트`,
  7: `유턴`,
  8: `목적지`,
};
var e_ = {
  0: `<path d="M12 20V5"/><path d="M7 10l5-5 5 5"/>`,
  1: `<path d="M17 20v-7a4 4 0 0 0-4-4H6"/><path d="M10 5 6 9l4 4"/>`,
  2: `<path d="M7 20v-7a4 4 0 0 1 4-4h7"/><path d="M14 5l4 4-4 4"/>`,
  3: `<path d="M15 21v-7L8 7"/><path d="M8 12V7h5"/>`,
  4: `<path d="M9 21v-7l7-7"/><path d="M16 12V7h-5"/>`,
  5: `<circle cx="12" cy="10" r="4"/><path d="M12 21v-7"/><path d="M16 10h4"/><path d="M18 8l2 2-2 2"/>`,
  6: `<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>`,
  7: `<path d="M8 20V10a4 4 0 0 1 8 0v6"/><path d="M12 13l4 4 4-4"/>`,
  8: `<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>`,
};
var t_ = `<path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .5-7.57 5.6 5.6 0 0 0-10.7 1.2A3.3 3.3 0 0 0 7.5 18.5z"/>`;
var n_ = `<path d="M7.5 15.5h9.2a3.8 3.8 0 0 0 .5-7.57 5.6 5.6 0 0 0-10.7 1.2A3.3 3.3 0 0 0 7.5 15.5z"/>`;
var r_ = {
  clear: `<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.5 1.5M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/>`,
  night: `<path d="M19.5 14.2A7.8 7.8 0 1 1 9.8 4.5a6.2 6.2 0 0 0 9.7 9.7z"/>`,
  partly: `<circle cx="8.5" cy="8" r="3"/><path d="M8.5 2.6v1.2M3.1 8h1.2M4.7 4.2l.9.9M12.3 4.2l-.9.9"/><path d="M9 19.5h8a3.3 3.3 0 0 0 .4-6.57 4.9 4.9 0 0 0-9.3 1.05A2.9 2.9 0 0 0 9 19.5z"/>`,
  cloudy: t_,
  fog: `<path d="M4 9h16M4 13h12M7 17h13"/>`,
  drizzle: n_ + `<path d="M9 18.5v1M12.5 18.5v1M16 18.5v1"/>`,
  rain: n_ + `<path d="M9 18l-1 3M12.5 18l-1 3M16 18l-1 3"/>`,
  snow:
    n_ +
    `<path d="M8.5 19.5h.01M12 19.5h.01M15.5 19.5h.01M10.2 21.8h.01M13.8 21.8h.01" stroke-width="2.2"/>`,
  thunder: n_ + `<path d="M12.8 16.5 10.5 20h3l-1.6 3"/>`,
};
function i_(e) {
  return Number.isFinite(e) ? (e >= 1e3 ? `${(e / 1e3).toFixed(1)} km` : `${Math.round(e)} m`) : ``;
}
var a_ = class {
  constructor() {
    (this.el = {
      connText: Xg(`connText`),
      cardNav: Xg(`cardNav`),
      roadName: Xg(`roadName`),
      navCam: Xg(`navCam`),
      navCamText: Xg(`navCamText`),
      navCamDist: Xg(`navCamDist`),
      navCamName: Xg(`navCamName`),
      navCamLimit: Xg(`navCamLimit`),
      navTurn: Xg(`navTurn`),
      navTurnIcon: Xg(`navTurnIcon`),
      navTurnText: Xg(`navTurnText`),
      navTurnDist: Xg(`navTurnDist`),
      navDest: Xg(`navDest`),
      navDestText: Xg(`navDestText`),
      btnNavi: Xg(`btnNavi`),
      cardStatus: Xg(`cardStatus`),
      clockTime: Xg(`clockTime`),
      clockDate: Xg(`clockDate`),
      statusNote: Xg(`statusNote`),
      statusRows: Xg(`statusRows`),
      wx: Xg(`wx`),
      wxIcon: Xg(`wxIcon`),
      wxLabel: Xg(`wxLabel`),
      wxSrc: Xg(`wxSrc`),
      wxTemp: Xg(`wxTemp`),
    }),
      (this.turnCode = null),
      (this.statusKeys = ``),
      (this.wxIconKey = ``),
      (this.timeFmt = new Intl.DateTimeFormat(`ko-KR`, { hour: `numeric`, minute: `2-digit` })),
      (this.dateFmt = new Intl.DateTimeFormat(`ko-KR`, {
        month: `long`,
        day: `numeric`,
        weekday: `long`,
      }));
  }
  updateStatus(e, t = null, n = new Date()) {
    let r = this.el;
    if (
      (Zg(r.clockTime, this.timeFmt.format(n)),
      Zg(r.clockDate, this.dateFmt.format(n)),
      Qg(r.wx, !t),
      t)
    ) {
      let e = t.note !== void 0;
      if ((r.wx.classList.toggle(`is-note`, e), Zg(r.wxLabel, e ? t.note : t.label), !e)) {
        let e = t.kind === `clear` && !t.isDay ? `night` : t.kind;
        e !== this.wxIconKey && ((this.wxIconKey = e), (r.wxIcon.innerHTML = r_[e] || r_.cloudy)),
          Zg(r.wxTemp, `${Math.round(t.tempC)}°C`),
          Zg(r.wxSrc, `Open-Meteo${t.timeText ? ` · ${t.timeText} 기준` : ``}`);
      }
    }
    let i = e?.rows || [],
      a = i.map((e) => e.key).join();
    a !== this.statusKeys &&
      ((this.statusKeys = a),
      r.statusRows.replaceChildren(
        ...(i.length
          ? i.map((e) => {
              let t = document.createElement(`div`);
              return (
                (t.className = `st-row`),
                (t.innerHTML = `<span class="st-dot"></span><span class="st-label"></span><span class="st-value num"></span>`),
                (t.querySelector(`.st-label`).textContent = e.label),
                t
              );
            })
          : [
              Object.assign(document.createElement(`div`), {
                className: `st-empty`,
                textContent: `차량 데이터를 기다리는 중`,
              }),
            ]),
      )),
      i.forEach((e, t) => {
        let n = r.statusRows.children[t];
        n.dataset.state !== e.state && (n.dataset.state = e.state), Zg(n.lastChild, e.value);
      });
    let o = e?.problems || 0;
    Zg(r.statusNote, i.length ? (o ? `확인 필요 ${o}` : `이상 없음`) : ``),
      r.statusNote.classList.toggle(`ok`, i.length > 0 && !o),
      r.statusNote.classList.toggle(`warn`, o > 0);
  }
  update(e) {
    let t = this.el;
    Zg(t.connText, e.connText || ``);
    let n = !!e.parked;
    Qg(t.cardStatus, !n), n && this.updateStatus(e.status, e.weather);
    let r = e.nav,
      i = r?.camera;
    Qg(t.navCam, !i),
      i &&
        (Zg(t.navCamName, i.descr || `과속 카메라`),
        Zg(t.navCamLimit, i.limitKph ? `${i.limitKph} km/h` : ``),
        t.navCamText.classList.toggle(`has-limit`, !!i.limitKph),
        Zg(t.navCamDist, i_(i.distM)));
    let a = r?.turn;
    Qg(t.navTurn, !a),
      a &&
        (this.turnCode !== a.code &&
          ((t.navTurnIcon.innerHTML = e_[a.code] || e_[0]), (this.turnCode = a.code)),
        Zg(t.navTurnText, `${$g[a.code] || `안내`}${a.text ? ` · ${a.text}` : ``}`),
        Zg(t.navTurnDist, i_(a.distM)));
    let o = r?.dest;
    if ((Qg(t.navDest, !o), o)) {
      let e = Math.round(o.timeS / 60),
        n = e >= 60 ? `${Math.floor(e / 60)}시간 ${e % 60}분` : `${e}분`;
      Zg(t.navDestText, o.timeS > 0 ? `${i_(o.distM)} · ${n}` : i_(o.distM));
    }
    let s = !!(i || a || o);
    Qg(t.cardNav, !s || n || !!e.reverse),
      Zg(t.roadName, (s && r?.roadName) || ``),
      Qg(t.btnNavi, !e.naviApp || s);
  }
};
function o_(e, t, n) {
  let r = d.STATUS,
    i = d.REVERSE,
    a = Array.isArray(e?.cpuTempC) ? e.cpuTempC.filter((e) => z(e) && e > -40 && e < 150) : [],
    o = z(t?.voltage) ? t.voltage / 1e3 : NaN,
    s = e?.freeSpacePercent,
    c = n?.steerRatio;
  return {
    tempC: a.length ? Math.max(...a) : null,
    freePct: e && z(s) && s >= 0 && s <= 100 ? s : null,
    battV: o >= r.battMinV && o <= r.battMaxV ? o : null,
    steerRatio: z(c) && c >= i.steerRatioMin && c <= i.steerRatioMax ? c : null,
  };
}
function s_({ device: e = null, calib: t = null, sd: n = null } = {}) {
  let r = d.STATUS,
    i = [];
  if (e?.battV !== null && e?.battV !== void 0) {
    let t = e.battV < r.battLowV;
    i.push({
      key: `batt`,
      label: `12V 배터리`,
      value: `${e.battV.toFixed(1)} V${t ? ` · 낮음` : ``}`,
      state: t ? `warn` : `ok`,
    });
  }
  if (e?.tempC !== null && e?.tempC !== void 0) {
    let t = e.tempC;
    i.push({
      key: `temp`,
      label: `콤마 온도`,
      value: `${Math.round(t)}°C${t > r.tempHotC ? ` · 과열` : t > r.tempWarnC ? ` · 높음` : ``}`,
      state: t > r.tempHotC ? `bad` : t > r.tempWarnC ? `warn` : `ok`,
    });
  }
  if (
    (e?.freePct !== null &&
      e?.freePct !== void 0 &&
      e.freePct < r.freeLowPct &&
      i.push({
        key: `space`,
        label: `콤마 저장 공간`,
        value: `부족 · ${Math.round(e.freePct)}% 남음`,
        state: `warn`,
      }),
    t?.known)
  ) {
    let e = t.status === `calibrated`;
    i.push({
      key: `calib`,
      label: `카메라 보정`,
      value: e
        ? `완료`
        : t.status === `invalid`
          ? `다시 필요`
          : `진행 중${t.perc === null ? `` : ` ${Math.round(t.perc)}%`}`,
      state: e ? `ok` : `warn`,
    });
  }
  if (n) {
    let e = [n.alertText1, n.alertText2].filter(Boolean).join(` · `);
    i.push({
      key: `alert`,
      label: `주행 보조 알림`,
      value: e || `없음`,
      state: e ? (n.alertStatus === 2 ? `bad` : `warn`) : `ok`,
    });
  }
  return { rows: i, problems: i.filter((e) => e.state !== `ok`).length };
}
function c_(e) {
  return e ? { letters: [`P`, `R`, `N`, [`P`, `R`, `N`].includes(e) ? `D` : e], current: e } : null;
}
var l_ = (e) => document.getElementById(e);
var u_ = [`red`, `left`, `green`, `right`, `uturn`];
var d_ = /조향|핸들|steer|wheel|hands/i;
var f_ = { red: `tsRed`, left: `tsLeft`, green: `tsGreen`, right: `tsRight`, uturn: `tsUturn` };
var p_ = {
  red: {
    distM: null,
    counterS: null,
    lamps: {
      red: { on: !0, remainS: 0 },
      left: null,
      green: { on: !1, remainS: 0 },
      right: null,
      uturn: null,
    },
  },
  green: {
    distM: null,
    counterS: null,
    lamps: {
      red: { on: !1, remainS: 0 },
      left: null,
      green: { on: !0, remainS: 0 },
      right: null,
      uturn: null,
    },
  },
};
var m_ = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 11l6-6 6 6"/></svg>`;
function h_(e, t) {
  e.textContent !== t && (e.textContent = t);
}
function g_(e, t) {
  e.hidden !== t && (e.hidden = t);
}
function __(e, t, n) {
  e.classList.contains(t) !== n && e.classList.toggle(t, n);
}
function v_(e) {
  return Math.max(0.72, Math.min(1, 1 - ((e - 45) / 105) * 0.28));
}
var y_ = class {
  constructor() {
    (this.el = {
      view: l_(`view`),
      speed: l_(`speed`),
      speedRow: l_(`speed`).closest(`.speed-row`),
      gears: l_(`gears`),
      gearEls: [...l_(`gears`).children],
      revNote: l_(`revNote`),
      chip: l_(`chipEngaged`),
      chipText: l_(`chipEngagedText`),
      cruiseChip: l_(`chipCruise`),
      cruise: l_(`cruise`),
      sigL: l_(`sigLeft`),
      sigR: l_(`sigRight`),
      limitWrap: l_(`limitWrap`),
      limit: l_(`limitSign`),
      lc: l_(`lcChip`),
      leadTag: l_(`leadTag`),
      alert: l_(`alert`),
      alert1: l_(`alert1`),
      alert2: l_(`alert2`),
      stale: l_(`stale`),
      staleTitle: l_(`staleTitle`),
      staleSub: l_(`staleSub`),
      hud: l_(`hud`),
      ts: l_(`tsWrap`),
      tsSec: l_(`tsSec`),
      tsDist: l_(`tsDist`),
      tsLamp: Object.fromEntries(u_.map((e) => [e, l_(f_[e])])),
      lg: l_(`laneGuide`),
      lgCells: l_(`lgCells`),
      lgDist: l_(`lgDist`),
    }),
      (this.lanesKey = ``),
      (this.leadText = ``);
  }
  update({
    ego: e,
    sd: t,
    nav: n,
    lc: r,
    stale: i,
    guide: a = null,
    carSignal: o = null,
    view: s = `driving`,
  }) {
    let c = this.el,
      l = c_(e?.gear),
      u = s === `parked` && e?.gear === `P`;
    h_(c.speed, u ? `P` : e ? String(Math.round(e.speedKph)) : `–`),
      __(c.speedRow, `is-gear`, u),
      g_(c.gears, !l),
      l &&
        c.gearEls.forEach((e, t) => {
          h_(e, l.letters[t]),
            __(e, `on`, l.letters[t] === l.current),
            __(e, `rev`, l.letters[t] === `R`);
        }),
      g_(c.revNote, s !== `reverse` || !!i);
    let d = !!t?.enabled;
    __(c.chip, `on`, d),
      h_(c.chipText, d ? `작동 중` : `대기`),
      h_(c.cruise, e?.cruiseKph ? String(Math.round(e.cruiseKph)) : `–`);
    for (let [t, n, r] of [
      [c.sigL, e?.leftBlinker, e?.leftBlindspot],
      [c.sigR, e?.rightBlinker, e?.rightBlindspot],
    ])
      __(t, `on`, !!n), __(t, `bsd-on`, !!r), __(t, `bsd-warn`, !!(r && n) && !i);
    let f = !!r && r.state > 0 && r.dir > 0;
    if ((g_(c.lc, !f), f)) {
      let e = r.dir === 1 ? `왼쪽` : `오른쪽`;
      h_(c.lc, r.state === 1 ? `${e} 차로 변경 준비` : `${e}으로 차로 변경 중`);
    }
    let p = n?.roadLimitKph;
    g_(c.limitWrap, !p), p && (h_(c.limit, String(p)), __(c.limit, `small-text`, p >= 100));
    let m = a?.signal ?? p_[o] ?? null;
    if ((g_(c.ts, !m), m)) {
      let e = a?.signal ? `navi` : `car`;
      c.ts.dataset.src !== e && (c.ts.dataset.src = e);
    }
    if (m) {
      let e = ``;
      for (let t of u_) {
        let n = m.lamps[t];
        g_(c.tsLamp[t], !n), n && (__(c.tsLamp[t], `on`, n.on), n.on && !e && (e = t));
      }
      let t = m.counterS > 0 ? m.counterS : e ? m.lamps[e].remainS : 0;
      h_(c.tsSec, t > 0 ? String(t) : ``);
      let n = e === `red` ? `stop` : e ? `go` : ``;
      c.ts.dataset.tone !== n && (c.ts.dataset.tone = n), h_(c.tsDist, m.distM ? i_(m.distM) : ``);
    }
    let h = a?.lanes ?? null;
    if ((g_(c.lg, !h), __(c.hud, `has-lanes`, !!h), h)) {
      let e = h.recommended.map((e) => (e ? `1` : `0`)).join(``);
      e !== this.lanesKey &&
        ((this.lanesKey = e),
        (c.lgCells.innerHTML = h.recommended
          .map((e) => `<span class="lg-cell${e ? ` on` : ``}">${m_}</span>`)
          .join(``))),
        h_(c.lgDist, h.distM ? i_(h.distM) : ``);
    }
    let g = t?.alertText1 || ``,
      _ = t?.alertText2 || ``;
    if ((g_(c.alert, !g && !_), g || _)) {
      h_(c.alert1, g || _), h_(c.alert2, g ? _ : ``);
      let e = t.alertStatus === 2 ? `critical` : t.alertStatus === 1 ? `prompt` : `note`;
      c.alert.dataset.status !== e && (c.alert.dataset.status = e);
      let n = d_.test(`${g} ${_}`) ? `wheel` : e === `note` ? `info` : `warn`;
      c.alert.dataset.kind !== n && (c.alert.dataset.kind = n);
    }
    __(c.view, `is-stale`, !!i),
      g_(c.stale, !i),
      i && (h_(c.staleTitle, i.title), h_(c.staleSub, i.sub || ``));
  }
  setBlink(e, t) {
    __(this.el.sigL, `lit`, !!e), __(this.el.sigR, `lit`, !!t);
  }
  placeLeadTag(e, t, n) {
    let r = this.el.leadTag;
    if (!e || n < 0.05) {
      g_(r, !0);
      return;
    }
    g_(r, !1);
    let i = `${t >= 100 ? t.toFixed(0) : t.toFixed(1)} m`;
    i !== this.leadText && ((r.textContent = i), (this.leadText = i)),
      (r.style.transform = `translate3d(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px, 0) translate(-50%, calc(-100% - 12px)) scale(${v_(t).toFixed(3)})`),
      (r.style.opacity = n.toFixed(2));
  }
};
var b_ = class {
  constructor(e) {
    (this.bus = e),
      (this.el = document.getElementById(`debug`)),
      (this.enabled = !1),
      (this.stats = document.getElementById("debugStats")),
      (this.lastDraw = 0);
  }
  setEnabled(e) {
    (this.enabled = !!e), (this.el.hidden = !this.enabled);
  }
  draw(e, t) {
    if (!this.enabled || e - this.lastDraw < 250) return;
    this.lastDraw = e;
    let n = [];
    n.push(`${t.sourceLabel}  ${t.connText}`),
      n.push(
        `draw ${t.calls}   tris ${(t.triangles / 1e3).toFixed(1)}k   dpr ${t.dpr}`,
      ),
      n.push(`service          Hz   nominal  age ms   frames`);
    let r = [...d.SERVICES];
    t.tracksOn && r.push(d.TRACK_SERVICE);
    for (let t of r) {
      let r = this.bus.entry(t),
        i = this.bus.hz(t, e),
        a = this.bus.age(t, e),
        o = 1 / d.INTERVALS[t];
      n.push(
        `${t.padEnd(16)} ${i.toFixed(1).padStart(5)}  ${o.toFixed(1).padStart(6)}  ${Number.isFinite(a) ? a.toFixed(0).padStart(6) : `     –`}  ${String(r?.count ?? 0).padStart(7)}`,
      );
    }
    n.push(
      `objects  shown ${t.tracker.visible}  hidden(stationary) ${t.tracker.hiddenStationary}  tracks ${t.tracker.total}`,
    ),
      t.recording && n.push(`REC ${t.recording}`),
      t.extra && n.push(t.extra),
      (this.stats.textContent = n.join(`
`));
  }
};
var x_ = Math.PI / 180;
function S_(e, t, n) {
  let r = e / 864e5 - 10957.5,
    i = (357.529 + 0.98560028 * r) * x_,
    a = (280.459 + 0.98564736 * r + 1.915 * Math.sin(i) + 0.02 * Math.sin(2 * i)) * x_,
    o = (23.439 - 36e-8 * r) * x_,
    s = Math.atan2(Math.cos(o) * Math.sin(a), Math.cos(a)),
    c = Math.asin(Math.sin(o) * Math.sin(a)),
    l = ((18.697374558 + 24.06570982441908 * r) * 15 + n) * x_ - s,
    u = t * x_;
  return Math.asin(Math.sin(u) * Math.sin(c) + Math.cos(u) * Math.cos(c) * Math.cos(l)) / x_;
}
function C_(e, t = `dark`, n = d.AUTO_THEME) {
  return e < n.darkBelowDeg ? `dark` : e > n.lightAboveDeg || t === `light` ? `light` : `dark`;
}
var E_ = 16;
var D_ = `blur(7px) saturate(175%)`;
var O_ = (() => {
  if (typeof navigator > `u` || typeof CSS > `u`) return !1;
  let e = navigator.userAgent || ``;
  return (
    /Chrome\/\d+/.test(e) &&
    !/CriOS|FxiOS|EdgiOS/.test(e) &&
    CSS.supports(`backdrop-filter`, `blur(1px)`)
  );
})();
function k_(e, t, n) {
  let r = document.createElement(`canvas`);
  (r.width = e), (r.height = t);
  let i = r.getContext(`2d`),
    a = i.createImageData(e, t),
    o = a.data,
    s = e / 2,
    c = t / 2,
    l = Math.min(n, s, c);
  for (let n = 0; n < t; n += 1) {
    let t = n + 0.5 - c,
      r = Math.abs(t) - (c - l);
    for (let i = 0; i < e; i += 1) {
      let a = i + 0.5 - s,
        c = Math.abs(a) - (s - l),
        u,
        d,
        f;
      if (c > 0 && r > 0) {
        let e = Math.hypot(c, r);
        (u = e - l), (d = (c / e) * Math.sign(a)), (f = (r / e) * Math.sign(t));
      } else
        c > r
          ? ((u = c - l), (d = Math.sign(a)), (f = 0))
          : ((u = r - l), (d = 0), (f = Math.sign(t)));
      let p = -u,
        m = 0;
      if (p >= 0 && p < E_) {
        let e = 1 - p / E_;
        m = e * e;
      }
      let h = (n * e + i) * 4;
      (o[h] = Math.round(127.5 - 127.5 * d * m)),
        (o[h + 1] = Math.round(127.5 - 127.5 * f * m)),
        (o[h + 2] = 0),
        (o[h + 3] = 255);
    }
  }
  return i.putImageData(a, 0, 0), r.toDataURL(`image/png`);
}
var A_ = class {
  constructor() {
    (this.enabled = !1),
      (this.items = new Map()),
      (this.seq = 0),
      (this.pending = new Set()),
      (this.timer = 0),
      (this.svg = null),
      (this.observer =
        typeof ResizeObserver < `u`
          ? new ResizeObserver((e) => {
              for (let t of e) this.pending.add(t.target);
              this.schedule();
            })
          : null);
  }
  set(e) {
    if (((e = !!e && O_ && !!this.observer), e !== this.enabled)) {
      if (((this.enabled = e), e)) {
        this.svg ||
          ((this.svg = document.createElementNS(`http://www.w3.org/2000/svg`, `svg`)),
          this.svg.setAttribute(`width`, `0`),
          this.svg.setAttribute(`height`, `0`),
          this.svg.setAttribute(`aria-hidden`, `true`),
          (this.svg.style.cssText = `position:absolute;left:0;top:0;pointer-events:none`),
          document.body.appendChild(this.svg));
        for (let e of document.querySelectorAll(`.glass`))
          this.observer.observe(e), this.pending.add(e);
        this.schedule();
      } else {
        this.observer.disconnect();
        for (let [e, t] of this.items) (e.style.backdropFilter = ``), t.filter.remove();
        this.items.clear(), this.pending.clear();
      }
    }
  }
  schedule() {
    this.timer ||
      (this.timer = setTimeout(() => {
        this.timer = 0;
        let e = [...this.pending];
        this.pending.clear();
        for (let t of e) this.update(t);
      }, 60));
  }
  update(e) {
    if (!this.enabled || !e.isConnected) return;
    let t = Math.round(e.offsetWidth),
      n = Math.round(e.offsetHeight);
    if (t < 8 || n < 8) return;
    let r = Math.round(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0),
      i = this.items.get(e);
    if (!(i && i.w === t && i.h === n && i.r === r)) {
      if (!i) {
        let t = `http://www.w3.org/2000/svg`,
          n = document.createElementNS(t, `filter`),
          r = `lg-${++this.seq}`;
        n.setAttribute(`id`, r),
          n.setAttribute(`x`, `0`),
          n.setAttribute(`y`, `0`),
          n.setAttribute(`width`, `100%`),
          n.setAttribute(`height`, `100%`),
          n.setAttribute(`color-interpolation-filters`, `sRGB`);
        let a = document.createElementNS(t, `feImage`);
        a.setAttribute(`x`, `0`),
          a.setAttribute(`y`, `0`),
          a.setAttribute(`preserveAspectRatio`, `none`),
          a.setAttribute(`result`, `map`);
        let o = document.createElementNS(t, `feDisplacementMap`);
        o.setAttribute(`in`, `SourceGraphic`),
          o.setAttribute(`in2`, `map`),
          o.setAttribute(`scale`, `44`),
          o.setAttribute(`xChannelSelector`, `R`),
          o.setAttribute(`yChannelSelector`, `G`),
          n.append(a, o),
          this.svg.appendChild(n),
          (i = { id: r, filter: n, image: a }),
          this.items.set(e, i);
      }
      (i.w = t),
        (i.h = n),
        (i.r = r),
        i.image.setAttribute(`width`, String(t)),
        i.image.setAttribute(`height`, String(n)),
        i.image.setAttribute(`href`, k_(t, n, r)),
        (e.style.backdropFilter = `url(#${i.id}) ${D_}`);
    }
  }
};
function j_(e, t, n = `auto`) {
  let r = d.LAYOUT,
    i = e > t,
    a = Math.min(e, t),
    o = Math.max(e, t);
  return n === `phone` || (n !== `tablet` && a < r.compactBelowPx)
    ? o < r.miniBelowPx
      ? `mini`
      : i
        ? `phone-land`
        : `phone-port`
    : i
      ? `wide`
      : `tall`;
}
var M_ = (e) => e === `phone-land` || e === `phone-port` || e === `mini`;
function N_(e, t) {
  let n = d.LAYOUT;
  return e < (M_(t) ? n.narrowCompactBelowPx : n.narrowBelowPx);
}
var P_ = (e) => document.getElementById(e);
var F_ = {
  finding: [`콤마를 찾는 중`, `같은 Wi-Fi(핫스팟)에서 콤마를 찾고 있습니다.`],
  connecting: [`콤마에 연결하는 중`, ``],
  notfound: [
    `콤마를 찾지 못했습니다`,
    `콤마가 켜져 있고, 이 기기와 같은 Wi-Fi(핫스팟)에 연결돼 있는지 확인하세요.`,
  ],
  many: [`콤마가 여러 대 보입니다`, `연결할 기기를 고르세요.`],
  needhost: [`콤마 IP를 입력하세요`, `콤마 화면의 네트워크 설정에서 IP 주소를 볼 수 있습니다.`],
};
var I_ = { finding: `busy`, connecting: `busy`, notfound: `warn`, many: `warn`, needhost: `warn` };
var L_ = class {
  constructor(e) {
    (this.h = e),
      (this.el = {
        root: P_(`connect`),
        view: P_(`view`),
        icon: P_(`connectIcon`),
        title: P_(`connectTitle`),
        sub: P_(`connectSub`),
        list: P_(`connectList`),
        host: P_(`connectHost`),
        ip: P_(`connectIp`),
        go: P_(`connectGo`),
        err: P_(`connectErr`),
        retry: P_(`connectRetry`),
        manual: P_(`connectManual`),
        sim: P_(`connectSim`),
      }),
      (this.key = ``),
      (this.manual = !1);
    let t = this.el;
    t.retry.addEventListener(`click`, () => this.h.onRetry()),
      t.sim.addEventListener(`click`, () => this.h.onSim()),
      t.manual.addEventListener(`click`, () => {
        (this.manual = !0), (this.key = ``), this.set(this.state), t.ip.focus();
      });
    let n = () => {
      let e = Oe(
        t.ip.value
          .trim()
          .replace(/^[a-z]+:\/\//i, ``)
          .replace(/[/?#].*$/, ``)
          .replace(/:\d+$/, ``),
      );
      t.ip.setAttribute(`aria-invalid`, String(!e)),
        (t.err.hidden = !!e),
        e && ((this.manual = !1), this.h.onHost(e));
    };
    t.go.addEventListener(`click`, n),
      t.ip.addEventListener(`keydown`, (e) => {
        e.key === `Enter` && n();
      });
  }
  get visible() {
    return !this.el.root.hidden;
  }
  set(e) {
    this.state = e;
    let t = this.el,
      n = e
        ? `${e.kind}|${e.host || ``}|${(e.hosts || []).join(`,`)}|${e.detail || ``}|${+!!e.canFind}|${+!!this.manual}`
        : ``;
    if (n === this.key) return;
    if (((this.key = n), (t.root.hidden = !e), t.view.classList.toggle(`connecting`, !!e), !e)) {
      this.manual = !1;
      return;
    }
    let [r, i] = F_[e.kind] || F_.connecting;
    if (
      ((t.title.textContent = r),
      (t.sub.textContent = e.detail || i),
      (t.icon.dataset.kind = I_[e.kind] || `busy`),
      t.list.replaceChildren(),
      (t.list.hidden = e.kind !== `many`),
      e.kind === `many`)
    )
      for (let n of e.hosts || []) {
        let r = document.createElement(`button`);
        (r.type = `button`),
          (r.className = n === e.host ? `btn tint` : `btn`),
          (r.textContent = n),
          r.addEventListener(`click`, () => this.h.onHost(n)),
          t.list.appendChild(r);
      }
    let a = e.kind === `needhost` || this.manual;
    (t.host.hidden = !a),
      a && document.activeElement !== t.ip && !t.ip.value && (t.ip.value = e.host || ``),
      a || (t.err.hidden = !0),
      (t.retry.hidden = !e.canFind || e.kind === `finding`),
      (t.manual.hidden = a);
  }
};
function R_(e, t) {
  let n = d.REVERSE,
    r = t >= n.steerRatioMin && t <= n.steerRatioMax ? t : n.steerRatio;
  return (
    (Math.max(-n.maxWheelDeg, Math.min(n.maxWheelDeg, (Number.isFinite(e) ? e : 0) / r)) *
      Math.PI) /
    180
  );
}
function z_(e, t, n, r = {}) {
  let i = d.REVERSE,
    a = i.segments;
  (r.left && r.left.length === (a + 1) * 2) ||
    ((r.left = new Float32Array((a + 1) * 2)),
    (r.right = new Float32Array((a + 1) * 2)),
    (r.s = new Float32Array(a + 1)),
    (r.ticks = i.tickM.map((e) => ({ s: e, lx: 0, ly: 0, rx: 0, ry: 0 }))));
  let o = R_(e, t),
    s = n.width / 2 + i.marginM,
    c = -n.length,
    l = Number.isFinite(n.rearAxleXf)
      ? n.rearAxleXf
      : -(n.wheelbase + (n.length - n.wheelbase) * 0.55),
    u = Math.abs(o) < 0.002,
    f = u ? 1 / 0 : n.wheelbase / Math.tan(o);
  r.radius = f;
  let p = (e, t, n, r, i) => {
    if (u) {
      (r[i] = e - n), (r[i + 1] = t);
      return;
    }
    let a = -n / f,
      o = Math.cos(a),
      s = Math.sin(a),
      c = e - l,
      d = t - f;
    (r[i] = l + c * o - d * s), (r[i + 1] = f + c * s + d * o);
  };
  for (let e = 0; e <= a; e += 1) {
    let t = (i.guideM * e) / a;
    (r.s[e] = t), p(c, s, t, r.left, e * 2), p(c, -s, t, r.right, e * 2);
  }
  let m = z_.tmp || (z_.tmp = new Float32Array(2));
  for (let e of r.ticks)
    p(c, s, e.s, m, 0),
      (e.lx = m[0]),
      (e.ly = m[1]),
      p(c, -s, e.s, m, 0),
      (e.rx = m[0]),
      (e.ry = m[1]);
  return r;
}
var B_ = class {
  constructor(e, t) {
    let n = d.REVERSE,
      r = n.segments;
    this.stripVerts = (r + 1) * 2;
    let i = n.tickM.length * 2,
      a = this.stripVerts * 2 + i * 4;
    (this.pos = new Float32Array(a * 3)), (this.col = new Float32Array(a * 4));
    let o = [];
    for (let e = 0; e < 2; e += 1) {
      let t = e * this.stripVerts;
      for (let e = 0; e < r; e += 1) {
        let n = t + e * 2;
        o.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
    for (let e = 0; e < i; e += 1) {
      let t = this.stripVerts * 2 + e * 4;
      o.push(t, t + 1, t + 2, t + 1, t + 3, t + 2);
    }
    let s = new co();
    (this.posAttr = new qa(this.pos, 3).setUsage(wr)),
      (this.colAttr = new qa(this.col, 4).setUsage(wr)),
      s.setAttribute(`position`, this.posAttr),
      s.setAttribute(`color`, this.colAttr),
      s.setIndex(o),
      (this.mesh = new $o(
        s,
        new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2 }),
      )),
      (this.mesh.frustumCulled = !1),
      (this.mesh.renderOrder = 3),
      (this.mesh.visible = !1),
      e.scene.add(this.mesh),
      (this.color = new J(t)),
      (this.path = {});
  }
  setAccent(e) {
    this.color.set(e);
  }
  update(e, t, n, r) {
    if (((this.mesh.visible = e > 0.01), !this.mesh.visible)) return;
    let i = d.REVERSE,
      a = i.segments,
      o = z_(t, n, r, this.path),
      s = d.GROUND_LIFT_M + 0.02,
      c = i.guideWidthM / 2,
      { r: l, g: u, b: f } = this.color,
      p = (e, t, n, r) => {
        (this.pos[e * 3] = -n),
          (this.pos[e * 3 + 1] = s),
          (this.pos[e * 3 + 2] = -t),
          (this.col[e * 4] = l),
          (this.col[e * 4 + 1] = u),
          (this.col[e * 4 + 2] = f),
          (this.col[e * 4 + 3] = r);
      };
    [o.left, o.right].forEach((t, n) => {
      let r = n * this.stripVerts;
      for (let n = 0; n <= a; n += 1) {
        let s = Math.min(a - 1, n),
          l = s + 1,
          u = t[l * 2] - t[s * 2],
          d = t[l * 2 + 1] - t[s * 2 + 1],
          f = Math.hypot(u, d) || 1;
        (u /= f), (d /= f);
        let m = o.s[n] / i.guideM,
          h = e * 0.92 * Math.min(1, (1 - m) / 0.35) * Math.min(1, m / 0.03 + 0.25);
        p(r + n * 2, t[n * 2] - d * c, t[n * 2 + 1] + u * c, h),
          p(r + n * 2 + 1, t[n * 2] + d * c, t[n * 2 + 1] - u * c, h);
      }
    });
    let m = this.stripVerts * 2;
    for (let t of o.ticks) {
      let n = t.rx - t.lx,
        r = t.ry - t.ly,
        a = Math.hypot(n, r) || 1;
      (n /= a), (r /= a);
      let o = e * 0.8 * Math.min(1, (1 - t.s / i.guideM) / 0.35);
      for (let [e, a, s] of [
        [t.lx, t.ly, 1],
        [t.rx, t.ry, -1],
      ]) {
        let t = e + n * s * i.tickLenM,
          l = a + r * s * i.tickLenM;
        p(m, e + r * c, a - n * c, o),
          p(m + 1, e - r * c, a + n * c, o),
          p(m + 2, t + r * c, l - n * c, o),
          p(m + 3, t - r * c, l + n * c, o),
          (m += 4);
      }
    }
    (this.posAttr.needsUpdate = !0), (this.colAttr.needsUpdate = !0);
  }
};
var V_ = (e) => Math.max(0, Math.min(1, e));
var H_ = { 1: `left`, 2: `right`, 3: `forkLeft`, 4: `forkRight`, 7: `uturn` };
function U_(e) {
  return H_[e] || null;
}
function W_() {
  return { d: null, code: 0, report: null };
}
function G_(e, t, n, r, i = d.INTENT.turn) {
  if (!t || !U_(t.code)) return (e.d = null), (e.code = 0), (e.report = null), null;
  if (e.d === null || e.code !== t.code)
    return (e.d = t.distM), (e.code = t.code), (e.report = t.distM), e.d;
  if (((e.d -= Math.max(0, n) * r), t.distM !== e.report)) {
    e.report = t.distM;
    let n = t.distM - e.d;
    e.d += Math.abs(n) > i.snapM ? n : n * i.gain;
  }
  return e.d;
}
function K_(e, t, n, r = {}) {
  if (t && t.n >= 3 && e <= t.s[t.n - 1]) {
    let n = 1;
    for (; n < t.n - 1 && t.s[n] < e; ) n += 1;
    let i = V_((e - t.s[n - 1]) / Math.max(0.001, t.s[n] - t.s[n - 1]));
    return (
      (r.xf = t.x[n - 1] + (t.x[n] - t.x[n - 1]) * i),
      (r.yl = t.y[n - 1] + (t.y[n] - t.y[n - 1]) * i),
      (r.onRoute = !0),
      r
    );
  }
  return (r.xf = e), (r.yl = n ? n(Math.min(e, d.REF_MAX_M)) : 0), (r.onRoute = !1), r;
}
function q_(e, t = d.INTENT.turn) {
  return e === null || !(e > t.goneM) || e > t.showM
    ? 0
    : V_((t.showM - e) / t.fadeInM) * V_((e - t.goneM) / t.fadeOutM);
}
function J_(e, t = d.INTENT.turn) {
  return Math.max(t.sizeM[0], Math.min(t.sizeM[1], t.sizeM[0] + t.sizePerM * (e - t.sizeFromM)));
}
function Y_() {
  return { level: 0, dir: 0, crossed: !1 };
}
function X_(e, t, n, r, i = d.INTENT.laneChange) {
  let a = !!t && t.state > 0 && (t.dir === 1 || t.dir === 2);
  a
    ? (t.dir !== e.dir && ((e.dir = t.dir), (e.crossed = !1)),
      (t.state >= 3 || (t.state === 2 && n !== null && Math.abs(n) < i.atLineM)) &&
        (e.crossed = !0))
    : (e.crossed = !1);
  let o = a && !e.crossed ? 1 : 0;
  return (
    (e.level += (o - e.level) * (1 - Math.exp(-Math.max(0, r) / i.easeS))),
    !o && e.level < 0.01 && (e.level = 0),
    e.level
  );
}
function Z_(e, t, n, r, i = {}, a = d.INTENT.laneChange) {
  let o = e === 1 ? 1 : -1,
    s = t?.[e === 1 ? 1 : 2],
    c = t?.[e === 1 ? 0 : 3],
    l = t?.[e === 1 ? 2 : 1],
    u = (e) => e && e.xf.length > 1 && r <= e.xf[e.xf.length - 1];
  if (!u(s) || (n && !n[e === 1 ? 1 : 2])) return null;
  let f = Mt(s, r),
    p = a.laneM;
  u(l) &&
    (!n || n[e === 1 ? 2 : 1]) &&
    (p = Math.max(a.minLaneM, Math.min(a.maxLaneM, Math.abs(f - Mt(l, r)))));
  let m = f + o * p;
  if (u(c) && (!n || n[e === 1 ? 0 : 3])) {
    let e = (Mt(c, r) - f) * o;
    e >= a.minLaneM && e <= a.maxLaneM && (m = f + o * e);
  }
  return (i.inner = f), (i.outer = m), i;
}
var Q_ = {
  right: [
    [-0.2, 0],
    [-0.2, 0.62],
    [0.18, 0.62],
  ],
  forkRight: [
    [-0.1, 0],
    [-0.1, 0.36],
    [0.22, 0.72],
  ],
  uturn: [
    [0.24, 0],
    ...((e, t, n, r, i, a) =>
      Array.from({ length: 9 }, (i, o) => {
        let s = ((r + (o / a) * 180) * Math.PI) / 180;
        return [e + n * Math.cos(s), t + n * Math.sin(s)];
      }))(0, 0.58, 0.24, 0, 180, 8),
    [-0.24, 0.4],
  ],
};
var $_ = (e) => e.map(([e, t]) => [-e, t]);
(Q_.left = $_(Q_.right)), (Q_.forkLeft = $_(Q_.forkRight));
function ev(e, t, n, r) {
  let i = e.length,
    a = [],
    o = [];
  for (let n = 0; n < i; n += 1) {
    let r = e[Math.max(0, n - 1)],
      s = e[n],
      c = e[Math.min(i - 1, n + 1)],
      l = n > 0 ? [s[0] - r[0], s[1] - r[1]] : [c[0] - s[0], c[1] - s[1]],
      u = n < i - 1 ? [c[0] - s[0], c[1] - s[1]] : l,
      d = Math.hypot(l[0], l[1]) || 1,
      f = Math.hypot(u[0], u[1]) || 1,
      p = [-l[1] / d, l[0] / d],
      m = [-u[1] / f, u[0] / f],
      h = p[0] + m[0],
      g = p[1] + m[1],
      _ = Math.hypot(h, g) || 1;
    (h /= _), (g /= _);
    let v = Math.min(2.2, 1 / Math.max(0.2, h * p[0] + g * p[1])) * (t / 2);
    a.push([s[0] + h * v, s[1] + g * v]), o.push([s[0] - h * v, s[1] - g * v]);
  }
  let s = e[i - 1],
    c = e[i - 2],
    l = Math.hypot(s[0] - c[0], s[1] - c[1]) || 1,
    u = [(s[0] - c[0]) / l, (s[1] - c[1]) / l],
    d = [-u[1], u[0]];
  return [
    ...a,
    [s[0] + (d[0] * n) / 2, s[1] + (d[1] * n) / 2],
    [s[0] + u[0] * r, s[1] + u[1] * r],
    [s[0] - (d[0] * n) / 2, s[1] - (d[1] * n) / 2],
    ...o.reverse(),
  ];
}
function tv(e, t) {
  let n = [],
    r = [],
    i = Q_[e][0][0],
    a = (e, a, o) => {
      let s = new xl(new Ic(e.map(([e, t]) => new U(e, t)))),
        c = s.attributes.position,
        l = s.index;
      for (let e = 0; e < l.count; e += 1) {
        let s = l.getX(e);
        n.push(c.getX(s) - i, c.getY(s) + t.liftFrac, a), r.push(o);
      }
      s.dispose();
    };
  a(ev(Q_[e], 0.2 + t.rimFrac * 2, 0.5 + t.rimFrac * 3.2, 0.3 + t.rimFrac * 2.4), -0.012, 0),
    a(ev(Q_[e], 0.2, 0.5, 0.3), 0, 1);
  let o = t.poleFrac / 2;
  n.push(
    -o,
    0.02,
    -0.006,
    o,
    0.02,
    -0.006,
    o,
    t.liftFrac,
    -0.006,
    -o,
    0.02,
    -0.006,
    o,
    t.liftFrac,
    -0.006,
    -o,
    t.liftFrac,
    -0.006,
  ),
    r.push(1, 1, 1, 1, 1, 1);
  let s = t.discFrac;
  for (let e = 0; e < 20; e += 1) {
    let t = (e / 20) * Math.PI * 2,
      i = ((e + 1) / 20) * Math.PI * 2;
    n.push(
      0,
      0.012,
      0,
      s * Math.cos(t),
      0.012,
      s * Math.sin(t),
      s * Math.cos(i),
      0.012,
      s * Math.sin(i),
    ),
      r.push(1, 1, 1);
  }
  let c = new co();
  return (
    c.setAttribute(`position`, new Xa(n, 3)),
    c.setAttribute(`color`, new Xa(new Float32Array(r.length * 3), 3)),
    (c.userData.kind = r),
    c
  );
}
var nv = {
  right: `Turn_right`,
  left: `Turn_left`,
  forkRight: `Turn_forkRight`,
  forkLeft: `Turn_forkLeft`,
  uturn: `Turn_uturn`,
};
async function rv(e) {
  let t = await new fh().loadAsync(e);
  t.scene.updateWorldMatrix(!0, !0);
  let n = {};
  for (let [e, r] of Object.entries(nv)) {
    let i = t.scene.getObjectByName(r);
    if (!i) throw Error(`signs: ${r} is missing`);
    let a = new q().copy(i.matrixWorld).invert(),
      o = [],
      s = [];
    if (
      (i.traverse((e) => {
        if (!e.isMesh) return;
        let t = e.geometry.index ? e.geometry.toNonIndexed() : e.geometry.clone();
        t.applyMatrix4(new q().multiplyMatrices(a, e.matrixWorld));
        for (let e of Object.keys(t.attributes))
          e !== `position` && e !== `normal` && t.deleteAttribute(e);
        o.push(t);
        let n = +(e.material?.name === `Arrow`);
        for (let e = 0; e < t.attributes.position.count; e += 1) s.push(n);
      }),
      !o.length)
    )
      throw Error(`signs: ${r} has no mesh`);
    let c = sh(o);
    c.setAttribute(`color`, new Xa(new Float32Array(s.length * 3), 3)),
      (c.userData.kind = s),
      (n[e] = c);
  }
  return n;
}
var iv = class {
  constructor(e, t) {
    let n = d.INTENT.turn;
    (this.world = e),
      (this.geos = Object.fromEntries(Object.keys(Q_).map((e) => [e, tv(e, n)]))),
      (this.mat = new Vo({
        vertexColors: !0,
        transparent: !0,
        opacity: 0,
        depthWrite: !1,
        side: 2,
        fog: !1,
      })),
      (this.mesh = new $o(this.geos.right, this.mat)),
      (this.mesh.frustumCulled = !1),
      (this.mesh.renderOrder = 4),
      (this.mesh.visible = !1),
      e.scene.add(this.mesh),
      (this.p = new W()),
      (this.glyph = `right`),
      (this.solid = !1),
      this.setAccent(t);
  }
  setModels(e) {
    for (let e of Object.values(this.geos)) e.dispose();
    (this.geos = e),
      (this.solid = !0),
      this.mat.dispose(),
      (this.mat = new Pl({
        vertexColors: !0,
        roughness: 0.36,
        metalness: 0,
        transparent: !0,
        opacity: 0,
        fog: !1,
      })),
      (this.mesh.material = this.mat),
      (this.mesh.geometry = this.geos[this.glyph] || this.geos.right),
      this.setAccent(this.accent);
  }
  setAccent(e) {
    this.accent = e;
    let t = new J(e);
    this.solid && this.mat.emissive.copy(t).multiplyScalar(0.3);
    for (let e of Object.values(this.geos)) {
      let n = e.attributes.color,
        r = e.userData.kind;
      for (let e = 0; e < r.length; e += 1)
        n.setXYZ(e, r[e] ? t.r : 1, r[e] ? t.g : 1, r[e] ? t.b : 1);
      n.needsUpdate = !0;
    }
  }
  update(e, t, n) {
    if (!e || !t || !(n > 0.01) || !this.geos[e]) {
      this.mesh.visible = !1;
      return;
    }
    e !== this.glyph && ((this.glyph = e), (this.mesh.geometry = this.geos[e]));
    let r = this.world.camera.position;
    Xe(t.xf, t.yl, 0, this.p);
    let i = J_(Math.hypot(r.x - this.p.x, r.z - this.p.z));
    this.mesh.position.copy(this.p),
      this.mesh.scale.setScalar(i),
      (this.mesh.rotation.y = Math.atan2(r.x - this.p.x, r.z - this.p.z)),
      (this.mat.opacity = d.INTENT.turn.opacity * n),
      (this.mesh.visible = !0);
  }
};
var av = [
  [-0.5, 0.5],
  [-0.04, 0.5],
  [0.5, 0],
  [-0.04, -0.5],
  [-0.5, -0.5],
  [0.04, 0],
];
var ov = [0, 1, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5];
var sv = class {
  constructor(e, t) {
    let n = d.INTENT.laneChange;
    this.xs = [];
    for (let e = n.fromM; e <= n.toM + 1e-6; e += n.stepM) this.xs.push(e);
    let r = this.xs.length,
      i = n.chevronsAtM.length;
    (this.nVerts = r * 2 + i * 6),
      (this.pos = new Float32Array(this.nVerts * 3)),
      (this.col = new Float32Array(this.nVerts * 4));
    let a = [];
    for (let e = 0; e < r - 1; e += 1) {
      let t = e * 2;
      a.push(t, t + 1, t + 2, t + 1, t + 3, t + 2);
    }
    for (let e = 0; e < i; e += 1) for (let t of ov) a.push(r * 2 + e * 6 + t);
    (this.geometry = new co()),
      this.geometry.setAttribute(`position`, new qa(this.pos, 3).setUsage(wr)),
      this.geometry.setAttribute(`color`, new qa(this.col, 4).setUsage(wr)),
      this.geometry.setIndex(a),
      (this.mesh = new $o(
        this.geometry,
        new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2 }),
      )),
      (this.mesh.frustumCulled = !1),
      (this.mesh.renderOrder = 1.5),
      (this.mesh.visible = !1),
      e.scene.add(this.mesh),
      (this.color = new J(t)),
      (this.tmp = new W()),
      (this.side = {});
  }
  setAccent(e) {
    this.color.set(e);
  }
  vert(e, t, n, r) {
    let i = Xe(t, n, d.GROUND_LIFT_M + 0.004, this.tmp);
    (this.pos[e * 3] = i.x),
      (this.pos[e * 3 + 1] = i.y),
      (this.pos[e * 3 + 2] = i.z),
      (this.col[e * 4] = this.color.r),
      (this.col[e * 4 + 1] = this.color.g),
      (this.col[e * 4 + 2] = this.color.b),
      (this.col[e * 4 + 3] = r);
  }
  update(e, t, n, r) {
    let i = d.INTENT.laneChange;
    if (!(e > 0.01) || (t !== 1 && t !== 2) || !n?.lanes) {
      this.mesh.visible = !1;
      return;
    }
    let a = t === 1 ? 1 : -1,
      o = this.xs,
      s = o.length,
      c = !1,
      l = null;
    for (let a = 0; a < s; a += 1) {
      let s = Z_(t, n.lanes, r, o[a], this.side);
      s && ((l = { inner: s.inner, outer: s.outer }), (c = !0));
      let u = (o[a] - i.fromM) / (i.toM - i.fromM),
        d = s ? i.bandAlpha * e * Math.min(1, u * 8) * (1 - u) ** 0.8 : 0,
        f = s || l || { inner: 0, outer: 0 };
      this.vert(a * 2, o[a], f.inner, d), this.vert(a * 2 + 1, o[a], f.outer, d);
    }
    if (!c) {
      this.mesh.visible = !1;
      return;
    }
    let u = n.lanes[t === 1 ? 1 : 2];
    i.chevronsAtM.forEach((o, c) => {
      let l = Z_(t, n.lanes, r, o, this.side),
        d = s * 2 + c * 6;
      if (!l) {
        for (let e = 0; e < 6; e += 1) this.vert(d + e, o, 0, 0);
        return;
      }
      let f = (l.inner + l.outer) / 2,
        p = (Mt(u, o + 2) - Mt(u, o - 2)) / 4,
        m = Math.hypot(1, p),
        h = 1 / m,
        g = p / m;
      for (let t = 0; t < 6; t += 1) {
        let n = av[t][0] * i.chevronWideM * a,
          r = av[t][1] * i.chevronLongM;
        this.vert(d + t, o + h * r - g * n, f + g * r + h * n, i.chevronAlpha * e);
      }
    }),
      (this.geometry.attributes.position.needsUpdate = !0),
      (this.geometry.attributes.color.needsUpdate = !0),
      (this.mesh.visible = !0);
  }
};
var cv = { treeBroad: 0, treeConifer: 1, buildingLow: 2, buildingTall: 3 };
var lv = (e) => e >= 2;
function uv(e) {
  let t = e >>> 0;
  return () => {
    t = (t + 1831565813) >>> 0;
    let e = t;
    return (
      (e = Math.imul(e ^ (e >>> 15), e | 1)),
      (e ^= e + Math.imul(e ^ (e >>> 7), e | 61)),
      ((e ^ (e >>> 14)) >>> 0) / 4294967296
    );
  };
}
function dv(e = d.SCENERY) {
  let t = uv(e.seed),
    n = (e, n) => e + (n - e) * t(),
    r = [];
  for (let i of [1, -1]) {
    for (let a = n(0, e.treeGapM[1]); a < e.periodM; a += n(e.treeGapM[0], e.treeGapM[1]))
      r.push({
        s: a,
        side: i,
        back: n(e.treeBackM[0], e.treeBackM[1]),
        kind: t() < e.coniferShare ? cv.treeConifer : cv.treeBroad,
        scale: n(0.78, 1.22),
        tall: n(0.85, 1.2),
        yaw: n(0, Math.PI * 2),
        shade: n(0.9, 1.08),
      });
    for (
      let a = n(0, e.buildingGapM[1]);
      a < e.periodM;
      a += n(e.buildingGapM[0], e.buildingGapM[1])
    )
      r.push({
        s: a,
        side: i,
        back: n(e.buildingBackM[0], e.buildingBackM[1]),
        kind: t() < e.tallShare ? cv.buildingTall : cv.buildingLow,
        scale: n(0.85, 1.25),
        tall: n(0.8, 1.2),
        yaw: (Math.floor(t() * 2) * Math.PI) / 2,
        shade: n(0.94, 1.05),
      });
  }
  return r;
}
function fv(e, t, n = d.SCENERY) {
  let r = n.periodM,
    i = ((((e.s - t + n.behindM) % r) + r) % r) - n.behindM;
  return i <= n.aheadM ? i : null;
}
function pv(e, t, n, r = d.SCENERY) {
  return t + e.side * (e.back + (n ? r.assumedExtraM : 0));
}
function mv(e, t, n, r = d.SCENERY) {
  return t !== `trees` && t !== `full` ? !1 : !lv(e) || (t === `full` && !(n > r.buildingMaxKph));
}
function hv(e, t = d.SCENERY) {
  return lv(e.kind)
    ? 0
    : Math.min(
        t.shadow.treeM[+(e.kind === cv.treeConifer)] * e.scale,
        2 * (e.back - t.shadow.clearM),
      );
}
function gv() {
  return { t: 0, left: -1 / 0, right: -1 / 0 };
}
function _v(e, t, n, r = d.SCENERY, i = d) {
  e.t += Math.max(0, n);
  for (let n of t || [])
    !(n.vAbs < -i.MOVING_ABS_SPEED) ||
      n.xf < 0 ||
      Math.abs(n.off) < r.oncomingMinM ||
      (n.off > 0 ? (e.left = e.t) : (e.right = e.t));
  return { left: e.t - e.left <= r.oncomingMemS, right: e.t - e.right <= r.oncomingMemS };
}
function vv(e, t, n, r = d.SCENERY) {
  for (let i of n)
    if (Math.abs(i.xf + 2 - e) < r.clearAlongM && Math.abs(i.yl - t) < r.clearAcrossM) return !0;
  return !1;
}
var yv = [`TreeBroad`, `TreeConifer`, `BuildingLow`, `BuildingTall`];
function bv() {
  let e = document.createElement(`canvas`);
  (e.width = 64), (e.height = 64);
  let t = e.getContext(`2d`),
    n = t.createImageData(64, 64);
  for (let e = 0; e < 64; e += 1)
    for (let t = 0; t < 64; t += 1) {
      let r = 1 - Math.min(1, Math.hypot(((t + 0.5) / 64) * 2 - 1, ((e + 0.5) / 64) * 2 - 1)),
        i = Math.round(255 * r * r * (3 - 2 * r)),
        a = (e * 64 + t) * 4;
      (n.data[a] = i), (n.data[a + 1] = i), (n.data[a + 2] = i), (n.data[a + 3] = 255);
    }
  return t.putImageData(n, 0, 0), new ec(e);
}
var xv = [`Trunk`, `Leaf`, `LeafDark`, `Wall`, `WallB`, `Window`, `Roof`];
var Sv = Z.length;
async function Cv(e) {
  let t = await new fh().loadAsync(e);
  t.scene.updateMatrixWorld(!0);
  let n = [],
    r = 0;
  if (
    (t.scene.traverse((e) => {
      if (!e.isMesh || Array.isArray(e.material)) return;
      let t = e,
        i = -1;
      for (; t && i < 0; )
        (i = yv.findIndex((e) => t.name === e || t.name.startsWith(e))), (t = t.parent);
      let a = xv.indexOf(String(e.material?.name || ``).split(`.`)[0]);
      if (i < 0 || a < 0) return;
      let o = e.geometry.index ? e.geometry.toNonIndexed() : e.geometry.clone();
      o.applyMatrix4(e.matrixWorld), o.computeVertexNormals();
      let s = o.attributes.position.count,
        c = new Float32Array(s * 3);
      for (let e = 0; e < s; e += 1)
        (c[e * 3] = a), (c[e * 3 + 1] = i), (c[e * 3 + 2] = o.attributes.normal.getY(e));
      for (let e of Object.keys(o.attributes)) e !== `position` && o.deleteAttribute(e);
      o.setAttribute(`meta`, new qa(c, 3)), n.push(o), (r += s / 3);
    }),
    !n.length)
  )
    throw Error(`${e}: no scenery meshes`);
  let i = sh(n, !1),
    a = i.attributes.meta,
    o = new Float32Array(a.count);
  for (let e = 0; e < a.count; e += 1) o[e] = a.getY(e);
  return (
    i.setAttribute(`shape`, new qa(o, 1)),
    i.setAttribute(`color`, new qa(new Float32Array(a.count * 3), 3)),
    console.info(`[model] ${e}: ${r} tris (decoration)`),
    { geometry: i, triangles: r }
  );
}
var wv = class {
  constructor(e, t) {
    let n = d.SCENERY;
    (this.world = e),
      (this.pattern = dv()),
      (this.grow = new Float32Array(this.pattern.length)),
      (this.mesh = null),
      (this.theme = t),
      (this.max = n.maxInstances),
      (this.side = [new Float32Array(Sv), new Float32Array(Sv)]),
      (this.sideOk = [!1, !1]),
      (this.m4 = new q()),
      (this.q = new ui()),
      (this.pos = new W()),
      (this.scl = new W()),
      (this.yAxis = new W(0, 1, 0)),
      (this.tint = new J()),
      (this.shown = 0);
  }
  setModels({ geometry: e }) {
    let t = new Vo({ vertexColors: !0, fog: !0 });
    (t.onBeforeCompile = (e) => {
      e.vertexShader = e.vertexShader
        .replace(
          `#include <common>`,
          `#include <common>
attribute float shape;
attribute float iShape;`,
        )
        .replace(
          `#include <begin_vertex>`,
          `#include <begin_vertex>
transformed *= step(abs(shape - iShape), 0.5);`,
        );
    }),
      (this.iShape = new _s(new Float32Array(this.max), 1)),
      this.iShape.setUsage(wr),
      e.setAttribute(`iShape`, this.iShape),
      (this.mesh = new Ts(e, t, this.max)),
      this.mesh.instanceMatrix.setUsage(wr),
      (this.mesh.frustumCulled = !1),
      (this.mesh.count = 0),
      (this.mesh.renderOrder = -4),
      this.world.scene.add(this.mesh);
    let n = new bl(1, 1);
    n.rotateX(-Math.PI / 2),
      (this.shadowMat = new Vo({
        color: 0,
        alphaMap: bv(),
        transparent: !0,
        depthWrite: !1,
        opacity: 0,
      })),
      (this.shadows = new Ts(n, this.shadowMat, this.max)),
      this.shadows.instanceMatrix.setUsage(wr),
      (this.shadows.frustumCulled = !1),
      (this.shadows.count = 0),
      (this.shadows.renderOrder = -3),
      this.world.scene.add(this.shadows),
      this.setTheme(this.theme);
  }
  setTheme(e) {
    if (((this.theme = e), !this.mesh)) return;
    let t = this.mesh.geometry,
      n = t.attributes.meta,
      r = t.attributes.color,
      i = xv.map((t) => new J(e.scenery[t]));
    for (let e = 0; e < n.count; e += 1) {
      let t = i[n.getX(e)],
        a = n.getZ(e),
        o = a > 0.5 ? 1.07 : a < -0.3 ? 0.78 : 0.9 + 0.1 * a;
      r.setXYZ(e, Math.min(1, t.r * o), Math.min(1, t.g * o), Math.min(1, t.b * o));
    }
    (r.needsUpdate = !0), (this.shadowMat.opacity = e.shadow * d.SCENERY.shadow.strength);
  }
  sideAt(e, t) {
    let n = this.side[e];
    if (t <= Z[0]) return n[0];
    if (t >= Z[Sv - 1]) return n[Sv - 1];
    let r = 0,
      i = Sv - 1;
    for (; i - r > 1; ) {
      let e = (r + i) >> 1;
      Z[e] <= t ? (r = e) : (i = e);
    }
    return n[r] + (n[i] - n[r]) * ((t - Z[r]) / (Z[i] - Z[r]));
  }
  update(
    e,
    {
      level: t,
      travelM: n,
      bounds: r,
      assumed: i,
      objects: a,
      mode: o,
      limitKph: s,
      closed: c = null,
    },
  ) {
    if (!this.mesh) return;
    let l = d.SCENERY,
      u = !!(r?.left && r?.right) && o !== `off`;
    if (u) {
      let t = 1 - Math.exp(-Math.min(e, 0.1) / l.sideEaseS);
      [r.left, r.right].forEach((e, n) => {
        let r = this.side[n],
          i = null;
        for (let t = 0; t < Sv; t += 1)
          if (e.valid[t]) {
            i = e.yl[t];
            break;
          }
        for (let a = 0; a < Sv; a += 1)
          e.valid[a] && (i = e.yl[a]), (r[a] = this.sideOk[n] ? r[a] + (i - r[a]) * t : i);
        this.sideOk[n] = !0;
      });
    }
    let f = 1 - Math.exp(-Math.min(e, 0.1) / l.growS),
      p = 0,
      m = 0;
    for (let e = 0; e < this.pattern.length; e += 1) {
      let r = this.pattern[e],
        h = u ? fv(r, n) : null,
        g = 0,
        _ = 0;
      if (h !== null && mv(r.kind, o, s)) {
        let e = r.side > 0 ? 0 : 1;
        (_ = pv(r, this.sideAt(e, h), r.side > 0 ? !!i?.left : !!i?.right)),
          (g = (r.side > 0 ? c?.left : c?.right) || vv(h, _, a) ? 0 : t);
      }
      if (
        (h !== null && h > l.aheadM - 12 && this.grow[e] < g && (this.grow[e] = g),
        (this.grow[e] += (g - this.grow[e]) * f),
        h === null)
      ) {
        this.grow[e] = 0;
        continue;
      }
      if (this.grow[e] < 0.02 || p >= this.max) continue;
      let v = this.grow[e];
      Xe(h, _, 0, this.pos);
      let y = r.yaw;
      if (lv(r.kind)) {
        let e = r.side > 0 ? 0 : 1;
        y += Math.atan2(this.sideAt(e, h + 4) - this.sideAt(e, h - 4), 8);
      }
      if (
        (this.q.setFromAxisAngle(this.yAxis, y),
        this.scl.set(r.scale, r.scale * r.tall * v, r.scale),
        this.m4.compose(this.pos, this.q, this.scl),
        this.mesh.setMatrixAt(p, this.m4),
        this.mesh.setColorAt(p, this.tint.setScalar(r.shade)),
        (this.iShape.array[p] = r.kind),
        (p += 1),
        !lv(r.kind))
      ) {
        let e = hv(r) * v;
        (this.pos.y = d.GROUND_LIFT_M + 0.01),
          this.scl.set(e, 1, e),
          this.m4.compose(this.pos, this.q, this.scl),
          this.shadows.setMatrixAt(m, this.m4),
          (m += 1);
      }
    }
    (this.mesh.count = p),
      (this.shown = p),
      (this.mesh.visible = p > 0),
      (this.shadows.count = m),
      (this.shadows.visible = m > 0),
      m && (this.shadows.instanceMatrix.needsUpdate = !0),
      p &&
        ((this.mesh.instanceMatrix.needsUpdate = !0),
        (this.iShape.needsUpdate = !0),
        this.mesh.instanceColor && (this.mesh.instanceColor.needsUpdate = !0));
  }
};
var Tv = [
  [[0], `맑음`, `clear`],
  [[1], `대체로 맑음`, `clear`],
  [[2], `구름 조금`, `partly`],
  [[3], `흐림`, `cloudy`],
  [[45, 48], `안개`, `fog`],
  [[51, 53, 55], `이슬비`, `drizzle`],
  [[56, 57], `어는 이슬비`, `drizzle`],
  [[61, 63, 65], `비`, `rain`],
  [[66, 67], `어는 비`, `rain`],
  [[80, 81, 82], `소나기`, `rain`],
  [[71, 73, 75], `눈`, `snow`],
  [[77], `싸락눈`, `snow`],
  [[85, 86], `소낙눈`, `snow`],
  [[95], `뇌우`, `thunder`],
  [[96, 99], `우박을 동반한 뇌우`, `thunder`],
];
function Ev(e) {
  let t = Tv.find((t) => t[0].includes(e));
  return t ? { label: t[1], kind: t[2] } : null;
}
var Dv = (e, t) => {
  let n = 10 ** t;
  return Math.round(e * n) / n;
};
function Ov(e, t) {
  let n = d.WEATHER,
    r = new URLSearchParams({
      latitude: String(Dv(e, n.coordDecimals)),
      longitude: String(Dv(t, n.coordDecimals)),
      current: `temperature_2m,weather_code,is_day`,
      timezone: `auto`,
    });
  return `${n.url}?${r.toString()}`;
}
function kv(e) {
  let t = e?.current;
  if (!t || typeof t != `object`) return null;
  let n = t.temperature_2m,
    r = t.weather_code;
  if (typeof n != `number` || !Number.isFinite(n) || n < -70 || n > 60) return null;
  let i = Ev(r);
  if (!i) return null;
  let a = /T(\d{2}):(\d{2})/.exec(String(t.time || ``));
  return {
    tempC: n,
    code: r,
    ...i,
    isDay: t.is_day !== 0,
    timeText: a ? `${Number(a[1])}:${a[2]}` : ``,
  };
}
function Av(e, t, n, r) {
  let i = 111.32;
  return Math.hypot((n - e) * i, (r - t) * i * Math.cos((e * Math.PI) / 180));
}
function jv(e, t, n, r, i) {
  let a = d.WEATHER;
  return !r ||
    !i ||
    !n ||
    e.busy ||
    !Number.isFinite(n.lat) ||
    !Number.isFinite(n.lon) ||
    t - e.triedAt < a.retryMs
    ? !1
    : e.lat === null || t - e.fetchedAt > a.refreshMs || Av(e.lat, e.lon, n.lat, n.lon) > a.moveKm;
}
function Mv(e, t) {
  return e.lat !== null && t - e.fetchedAt < d.WEATHER.maxAgeMs;
}
var Nv = class {
  constructor() {
    (this.st = {
      busy: !1,
      fetchedAt: 0,
      triedAt: -0xe8d4a51000,
      lat: null,
      lon: null,
      failed: !1,
    }),
      (this.data = null);
  }
  update(e, t, n, r) {
    t
      ? jv(this.st, e, r, t, n) && this.ask(r, e)
      : ((this.data = null),
        (this.st.lat = null),
        (this.st.failed = !1),
        this.st.busy || (this.st.triedAt = -0xe8d4a51000));
  }
  async ask(e, t) {
    let n = this.st;
    (n.busy = !0), (n.triedAt = t);
    let r = typeof AbortController < `u` ? new AbortController() : null,
      i = setTimeout(() => r?.abort(), d.WEATHER.timeoutMs);
    try {
      let t = await fetch(Ov(e.lat, e.lon), {
        signal: r?.signal,
        credentials: `omit`,
        referrerPolicy: `no-referrer`,
        cache: `no-store`,
      });
      if (!t.ok) throw Error(String(t.status));
      let i = kv(await t.json());
      if (!i) throw Error(`unexpected answer`);
      (this.data = i),
        (n.fetchedAt = performance.now()),
        (n.lat = e.lat),
        (n.lon = e.lon),
        (n.failed = !1);
    } catch {
      n.failed = !0;
    }
    clearTimeout(i), (n.busy = !1);
  }
  view(e, t, n) {
    return t
      ? this.data && Mv(this.st, e)
        ? this.data
        : n
          ? { note: this.st.failed ? `날씨 · 인터넷 연결 없음` : `날씨 확인 중` }
          : { note: `날씨 · 위치를 기다리는 중` }
      : null;
  }
};
function Pv(e, t, n, r) {
  if (!(e > d.MODEL_STALE_MS)) return null;
  let i = !Number.isFinite(e);
  if (!i && e < d.STALL.showMs && n !== `failed`) return null;
  let a = i ? t.state === `live` || t.state === `open` : t.idle === !0;
  return {
    standby: a,
    title: a
      ? `주행 대기 중`
      : i
        ? r === `live`
          ? `연결 대기 중`
          : `데이터 대기 중`
        : `데이터 끊김`,
    sub: a ? `콤마에 연결됨 · 주행을 시작하면 화면이 바뀝니다` : t.text,
  };
}
if (document.documentElement.hasAttribute("data-car-projection")) {
  import("./projection-scene.js").then(({startProjection}) => startProjection({
    World: Lm, Road: Qm, PathRibbon: $m, Ego: Wg,
    parseReplay: P, roadGeometry: vt, carState: it, loadVehicle: Tg,
    themes: d.THEMES, accent: d.ACCENT_DEFAULT,
    vehicle: d.EGO_MODELS.find(model => model.id === "santafe-tm-2021"),
    projectionFov: (width, height) => wm(width, height).fov,
    mapEngine: {Group: aa, Mesh: $o, Geometry: co, Attribute: qa, Path: Fc,
      Shape: Ic, ShapeGeometry: xl, StandardMaterial: Pl, BasicMaterial: Vo},
  })).catch(() => {
    const previous = window.__carProjection.snapshot();
    window.__carProjection.snapshot = () => ({...previous, ready:false, error:"장면 모듈을 열 수 없습니다."});
  });
} else {
  startHandset();
}

function startHandset() {
  var Fv = new URLSearchParams(location.search);
  var Iv = location.port === String(d.LIVE_PORT);
  var Lv = !!window.CarrotNative;
  var $ = ke(Fv, { lockHost: Iv ? location.hostname : null });
  function Rv(e) {
    if (!e) return null;
    try {
      let t = new URL(e, location.href);
      return t.origin === location.origin ? t.href : null;
    } catch {
      return null;
    }
  }
  var zv = new _();
  var Bv = new Pt();
  (Bv.showStationary = $.showStationary), Bv.setNoise($.noise);
  var Vv = 0;
  var Hv = d.ROAD_FLOW.cellsM[0] * d.ROAD_FLOW.cellsM[1] * d.ROAD_FLOW.seamM * d.ROAD_FLOW.wrapCells;
  var Uv = new Ft();
  var Wv = new we(zv);
  var Gv = new Ce(zv);
  const appVersion = "2.19";
  var qv = `carrot-vision3d.sunpos`;
  var Jv = {
    lat: d.AUTO_THEME.defaultLat,
    lon: d.AUTO_THEME.defaultLon,
    savedAt: 0,
    real: !1,
    naviRx: -0xe8d4a51000,
  };
  try {
    let e = JSON.parse(localStorage.getItem(qv) || `null`);
    e &&
      Number.isFinite(e.lat) &&
      Number.isFinite(e.lon) &&
      Math.abs(e.lat) <= 90 &&
      Math.abs(e.lon) <= 180 &&
      ((Jv.lat = e.lat), (Jv.lon = e.lon), (Jv.real = !0));
  } catch {}
  function Yv(e, t) {
    if (
      ((Jv.lat = e.lat),
      (Jv.lon = e.lon),
      (Jv.real = Ny !== `replay`),
      Ny === `live` && (t - Jv.savedAt > 6e5 || !Jv.savedAt))
    ) {
      Jv.savedAt = t;
      try {
        localStorage.setItem(
          qv,
          JSON.stringify({ lat: Math.round(e.lat * 100) / 100, lon: Math.round(e.lon * 100) / 100 }),
        );
      } catch {}
    }
  }
  var Xv = new Nv();
  var Zv = `dark`;
  var Qv = () => S_(Date.now(), Jv.lat, Jv.lon);
  var $v = () => ($.theme === `auto` ? C_(Qv(), Zv) : $.theme);
  Zv = $v();
  var ey = () => d.THEMES[Zv];
  var ty = new Lm(document.getElementById(`view`), ey(), {
    savedView: $.orbitView,
    saveView(view) {
      $.orbitView = view;
      Ae('orbitView', view);
    },
  });
  var ny = new Qm(ty, ey());
  var ry = new $m(ty, $.accent, ey());
  ry.setStyle($.pathStyle);
  var iy = 0;
  let thermalEffects = d.QUALITY.levels.high;
  let refractionShed = false;

  function updateGlassEffects() {
    const glass = $.glass !== false && thermalEffects.glass;
    document.documentElement.dataset.glass = glass ? "on" : "off";
    by.set(glass && $.refract !== false && thermalEffects.refract && !refractionShed);
    document.documentElement.dataset.refract = by.enabled ? "on" : "off";
  }

  function applyRenderQuality(quality, thermalCeiling) {
    const detail = d.QUALITY.levels[quality];
    thermalEffects = d.QUALITY.levels[thermalCeiling];
    ty.setMaxDpr(detail.maxDpr);
    iy = detail.fps;
    my.setDetail(detail);
    ny.setFlowEnabled($.roadFlow !== false && thermalEffects.roadFlow);
    updateGlassEffects();
  }
  var oy = new th(ty, $.accent);
  var sy = new B_(ty, $.accent);
  var cy = new iv(ty, $.accent);
  rv(`./models/signs.glb`)
    .then((e) => cy.setModels(e))
    .catch((e) => console.warn(`signs.glb not loaded, flat arrows are used`, e?.message || e));
  var ly = new sv(ty, $.accent);
  var uy = { turn: W_(), lc: Y_(), anchor: {}, navRx: -1, nav: null };
  var dy = new wv(ty, ey());
  var fy = gv();
  var py = { route: null, guide: null, rx: 0, placed: ah(), shown: null };
  var my = new Fg(ty, ey(), $.accent);
  var hy = new Wg(ty, ey());
  my.setTemplate(Yg(`car`));
  var gy = { car: `fallback`, ego: `fallback` };
  var _y = () => d.EGO_MODELS.find((e) => e.id === $.egoModel) || d.EGO_MODELS[0];
  var vy = 0;
  function yy(e = !1) {
    let t = _y(),
      n = ++vy;
    ty.setEgoLength(t.length), e && (hy.setTemplate(Yg(`ego`, t), t), (gy.ego = `fallback`));
    let r = t.privateFile ? [t.privateFile, t.file] : [t.file],
      i = (e) =>
        Tg(`./models/${r[e]}`, r[e] === t.file ? `ego` : `egoPrivate`)
          .then((t) => ({ t, file: r[e] }))
          .catch((t) => {
            if (e + 1 < r.length) return i(e + 1);
            throw t;
          });
    i(0)
      .then(({ t: e, file: r }) => {
        n === vy &&
          (hy.setTemplate(e, t),
          (gy.ego = `${t.id}:${e.triangles}${r === t.file ? `` : ` (private)`}`));
      })
      .catch((e) => {
        console.warn(`[model] ${t.file} not loaded, using box car:`, e.message || e),
          n === vy && (hy.setTemplate(Yg(`ego`, t), t), (gy.ego = `fallback`));
      });
  }
  yy(!0);
  var by = new A_();
  var xy = new y_();
  var Sy = new a_();
  var Cy = new b_(zv);
  Cy.setEnabled($.debug),
    Cv(`./models/scenery.glb`)
      .then((e) => {
        dy.setModels(e), (gy.scenery = `${e.triangles}`);
      })
      .catch((e) =>
        console.warn(`[model] scenery not loaded, the roadside stays bare:`, e.message || e),
      ),
    Tg(`./models/car.glb`, `car`)
      .then(
        (e) => (
          my.setTemplate(e),
          (gy.car = `${e.triangles}`),
          Tg(`./models/car_far.glb`, `car_far`).then((e) => {
            my.setFarTemplate(e), (gy.car += `/${e.triangles}`);
          })
        ),
      )
      .catch((e) =>
        console.warn(
          `[model] car model not (fully) loaded, using what is available:`,
          e.message || e,
        ),
      );
  var wy = { everData: !1, parkedView: null };
  var Ty = Em();
  var Ey = [`0`, `1`].includes(Fv.get(`park`)) ? Fv.get(`park`) : null;
  var Dy = [`P`, `R`, `N`, `D`].includes((Fv.get(`gear`) || ``).toUpperCase())
    ? Fv.get(`gear`).toUpperCase()
    : null;
  var Oy = o_(null, null, null);
  var ky = { length: 0, width: 0, wheelbase: 0, rearAxleXf: null };
  var Ay = [];
  function laneClockNow() {
    return Ny === "replay" ? My.position * 1000 : performance.now();
  }
  function jy() {
    if (!laneDisplay.fresh(laneClockNow())) return null;
    let e = Uv.samples[Uv.samples.length - 1]?.geo?.path;
    return e && e.xf.length > 1 ? (t) => Mt(e, t) : null;
  }
  const roadLaneStatus = new RoadLaneStatus(document.getElementById("roadLaneStatus"));
  const laneDisplay = new LaneDisplay();
  const modelFrames = new ModelFrameClock();
  let laneStream;
  let streamStartedAt = -Infinity;
  let laneObservation = null;

  function resetLaneScene() {
    hdOverlay.reset();
    hdPaint.update(null, 0);
    laneDisplay.reset();
    roadLaneStatus.reset();
    Uv.clear();
    ny.laneGate = Rm();
    ny.centre = Wm();
    laneObservation = null;
  }

  function syncLaneStream(receivedAt = performance.now()) {
    // A rescue socket can replace the original without changing the source selector.
    const stream = Ny === "live" ? My?.ws : Ny === "replay" ? My?.loops : My;
    if (stream !== laneStream) {
      resetLaneScene();
      modelFrames.reset();
      mapScenery.resetPose();
      passageMotion.reset();
      streamStartedAt = receivedAt;
      laneStream = stream;
    }
  }

  const mapScenery = new SceneryMapLayer(
    {
      Group: aa,
      Mesh: $o,
      Geometry: co,
      Attribute: qa,
      Path: Fc,
      Shape: Ic,
      ShapeGeometry: xl,
      StandardMaterial: Pl,
      BasicMaterial: Vo,
    },
    ty.scene,
  );
  let importedScenery = null;
  let replayScenery = null;
  let simulatedScenery = null;
  let networkScenery = null;
  let networkScenerySource = "map";
  function selectBackdrop() {
    const userMap = networkScenerySource === "map" ? importedScenery : networkScenery;
    const map = simulatedScenery?.map ?? replayScenery ?? userMap;
    const source = simulatedScenery ? "simulation" : replayScenery ? "demo" : networkScenerySource;
    mapScenery.use(map, source);
  }
  const passageMotion = new PassageMotion();
  const hdOverlay = new HdOverlay();
  const hdPaint = new HdPaint({ Mesh: $o, Geometry: co, Attribute: qa, Material: Vo, Color: J },
    ty.scene, ny, d.LANE_WIDTH_M / 2);
  const hdStatus = document.getElementById("hdLaneStatus");
  const hdLabels = {
    off: "", matched: "지도 도색 표시", no_tile: "콤마 차선 · 지도 구간 밖 또는 읽는 중",
    no_pose: "콤마 차선 · 현재 위치·방향 대기", no_vision: "콤마 차선 · 양쪽 차선 관측 대기",
    no_link: "콤마 차선 · 같은 방향의 차로 없음", no_boundary: "콤마 차선 · 지도 경계 부족",
    mismatch: "콤마 차선 · 형상 불일치", ambiguous: "콤마 차선 · 복수 후보",
  };
  const navigationRoad = new NavigationRoadScene(
    {
      Geometry: co,
      Attribute: qa,
      Material: Vo,
      Mesh: $o,
      Vector: W,
      DynamicDraw: wr,
    },
    ty,
  );
  const laneChangeActive = (now) =>
    zv.age("lateralPlan", now) < 300 && ot(zv.get("lateralPlan")).state >= 2;
  zv.on((e, t) => {
    syncLaneStream(t);
    if (e.service === "carState" && Ny === "live") passageMotion.observe(e.decoded?.vEgo, t);
    if (((wy.everData = !0), e.service === `modelV2`)) {
      const modelAt = Ny === "replay" ? e.t * 1000 : t;
      if (modelAt < modelFrames.receipt) {
        resetLaneScene();
        modelFrames.reset();
      }
      if ($.hdLanePaint === true) hdOverlay.observe(e.decoded, t, d.RADAR_TO_CAMERA_M);
      if (!modelFrames.accept(e.decoded?.frameId, modelAt)) return;
      const modelGap = modelAt - laneDisplay.modelAt > d.MODEL_STALE_MS;
      let n = st(zv.get(`liveCalibration`)),
        r = it(zv.get(`carState`)),
        i = (r?.useLaneLineSpeed ?? 0) > 0;
      const geometry = vt(e.decoded, {
        height: n.height,
        lateralPlan: zv.get("lateralPlan"),
        laneMode: i,
      });
      laneObservation = geometry;
      laneDisplay.observe(geometry, modelAt);
      roadLaneStatus.observe(geometry, modelAt, laneChangeActive(t));
      if (modelGap || !geometry) Uv.clear();
      if (geometry) Uv.push(geometry, t);
      if (r && !modelGap && zv.age(`radarState`, t) > d.RADAR_STALE_MS) {
        let n = r.vEgo;
        Bv.ingest(yt(e.decoded, n), t, n, jy());
      }
    } else if (e.service === `carrotNavi`) {
      if ($.hdLanePaint === true) hdOverlay.navigation(e.decoded, t);
      (py.route = ih(ut(e.decoded)?.pts)), (py.guide = ht(e.decoded));
      let n = dt(e.decoded);
      n && (Yv(n, t), (Jv.naviRx = t)), (py.rx = t);
    } else if (e.service === `carrotMan`) {
      if ($.hdLanePaint === true) hdOverlay.vehicle(e.decoded, t);
      if (t - Jv.naviRx > 5e3) {
        let n = ft(e.decoded);
        n && Yv(n, t);
      }
    } else if (e.service === `radarState`) {
      let n = it(zv.get(`carState`));
      if (!n) return;
      let r = n.vEgo,
        i = zv.age(`liveTracks`, t),
        a = $.tracks && i < d.TRACKS_MAX_AGE_MS,
        { objects: o } = selectRadarTargets({
          radarState: e.decoded,
          liveTracks: a ? zv.get(`liveTracks`) : null,
          tracksAgeS: a ? i / 1e3 : 0,
          vEgo: r,
        }, d);
      Bv.ingest(o, t, r, jy());
    }
  });
  var My = null;
  var Ny = `sim`;
  var Py = !1;
  function Fy(e, t = {}) {
    if (e === `live`) return new Ke(zv, { host: t.host ?? $.host, tracks: $.tracks });
    if (e === `replay`) return new Te(zv, { url: t.url ?? null, file: t.file ?? null, rate: $.rate });
    let n = new ge(zv, { tracks: $.tracks, intro: !Fv.has(`simStart`) });
    return (
      Fv.has(`simStart`) &&
        n.fastForward(Math.max(0, Math.min(600, Number(Fv.get(`simStart`)) || 0))),
      n
    );
  }
  function Iy(e, t = {}) {
    My?.stop(), resetLaneScene(), modelFrames.reset(), navigationRoad.clear();
    ty.driveOrbit.reset(performance.now());
    replayScenery = t.mapDemo ?? null;
    simulatedScenery = e === "sim" ? new SimulationMap(te, w) : null;
    selectBackdrop();
    mapScenery.resetPose();
    passageMotion.reset();
    zv.clear(),
      Bv.reset(),
      (wy.everData = !1),
      Object.assign(Ty, Em()),
      Object.assign(uy.turn, W_()),
      Object.assign(uy.lc, Y_()),
      (uy.navRx = -1),
      (uy.nav = null),
      (py.route = null),
      (py.guide = null),
      (py.rx = 0),
      (Py = !1),
      Gv.clear(),
      (Ny = e),
      (My = Fy(e, t)),
      My.start();
    let n = new URL(location.href);
    n.searchParams.set(`src`, e),
      e === `live` && My.host ? n.searchParams.set(`host`, My.host) : n.searchParams.delete(`host`),
      e !== `replay` && n.searchParams.delete(`file`),
      history.replaceState(null, ``, n),
      e !== `replay` && ($.src = e),
      Ry?.setSourceKind(e);
  }
  function Ly() {
    let e = ey(),
      t = {
        "--sky": e.sky,
        "--text": e.text,
        "--muted": e.muted,
        "--ok": e.ok,
        "--ok-bg": e.okBg,
        "--track": e.track,
        "--bar": e.bar,
        "--accent": $.accent,
        "--warn": e.warn,
        "--danger": e.danger,
      },
      n = document.documentElement;
    for (let [e, r] of Object.entries(t)) n.style.setProperty(e, r);
    (n.dataset.theme = Zv),
      updateGlassEffects(),
      hy.setColor(F($.egoColor)),
      document.querySelector(`meta[name="theme-color"]`)?.setAttribute(`content`, e.sky),
      ty.setTheme(e),
      ny.setTheme(e),
      my.setTheme(e),
      hy.setTheme(e),
      dy.setTheme(e),
      ry.setAccent($.accent),
      oy.setAccent($.accent),
      my.setAccent($.accent),
      sy.setAccent($.accent),
      cy.setAccent($.accent),
      ly.setAccent($.accent),
      ry.setTheme(e);
  }
  var Ry = new je($, {
    onChange(e, t) {
      if (e === "refract") refractionShed = false;
      e === `theme` && (Zv = $v()),
        e === `egoModel` && (yy(), Ly()),
        (e === `theme` || e === `accent` || e === `egoColor` || e === `glass` || e === `refract`) &&
          Ly(),
        e === `tracks` && My?.setTracks?.(t),
        e === "hdLanePaint" && hdOverlay.reset(),
        e === `showStationary` && (Bv.showStationary = t),
        e === `noise` && Bv.setNoise(t),
        e === `pathStyle` && ry.setStyle(t),
        e === `quality` && phoneDiagnostics.refreshQuality(),
        e === `roadFlow` && ny.setFlowEnabled(t !== false && thermalEffects.roadFlow),
        e === `layout` && Qy(),
        e === `debug` && Cy.setEnabled(t),
        e === `rate` && My instanceof Te && My.setRate(t);
    },
    onSource(e, t) {
      Iy(e, t), e !== `replay` && Ae(`src`, e);
    },
    refractionSupported: O_,
    canFind: () => fb(),
    onFind() {
      hb(!0);
    },
    onSaveAgain() {
      Wv.last && zy(Wv.last);
    },
    onRecord() {
      if (Wv.active) {
        let e = Wv.stop();
        (wy.recUi = !1), e ? zy(e) : Ry.setRecording(!1, ``, !1);
      } else
        Wv.start({
          source: Ny,
          services: My?.services?.() ?? d.SERVICES,
          decoder: Re,
          carrotCommit: `171f80b`,
        }),
          Ry.setRecording(!0, `녹화 중`),
          (wy.recUi = !0);
    },
  });
  const networkMaps = connectNetworkMaps((map, source, activate) => {
    networkScenery = map;
    networkScenerySource = source;
    if (activate) {
      replayScenery = null;
      Ry.set("scenery", "map");
    }
    selectBackdrop();
  });
  connectScenerySettings(
    (map, activate) => {
      importedScenery = map;
      if (activate) {
        replayScenery = null;
        networkMaps.selectMode("file", false);
        Ry.set("scenery", "map");
      }
      selectBackdrop();
    },
    (map) => {
      Ry.set("scenery", "map");
      Iy("replay", { url: new URL("./demo/map-demo.ndjson", location.href).href, mapDemo: map });
      Ry.close();
    },
  );
  function zy(e) {
    Lv
      ? (Ry.setRecording(!1, `저장 중…`, !1),
        we
          .saveNative(e)
          .then((e) => Ry.setRecording(!1, `저장됨: ${e}`, !0))
          .catch(() => Ry.setRecording(!1, `저장하지 못했습니다`, !0)))
      : (we.download(e), Ry.setRecording(!1, e.filename, !0));
  }
  var By = 0;
  function Vy(e, t = 5e3) {
    (document.getElementById(`toastText`).textContent = e),
      (document.getElementById(`toast`).hidden = !1),
      clearTimeout(By),
      (By = setTimeout(() => {
        document.getElementById(`toastText`).textContent === e &&
          (document.getElementById(`toast`).hidden = !0);
      }, t));
  }
  var Hy = !1;
  async function Uy() {
    if (Hy) return;
    let e = Gv.export({
      app: appVersion,
      source: Ny,
      services: My?.services?.() ?? d.SERVICES,
      decoder: Re,
      settings: {
        noise: $.noise,
        quality: $.quality,
        tracks: $.tracks,
        showStationary: $.showStationary,
        egoModel: $.egoModel,
      },
      device: navigator.userAgent,
    });
    if (!e || e.seconds < 3) Vy(`저장할 주행 데이터가 아직 없습니다.`);
    else {
      Hy = !0;
      try {
        let t = await xe(e),
          n = t.filename;
        Lv ? (n = await we.saveNative(t)) : we.download(t),
          Vy(`최근 ${Math.round(t.seconds)}초를 저장했습니다 · ${n}`, 6e3);
      } catch {
        Vy(`저장하지 못했습니다.`);
      }
      Hy = !1;
    }
  }
  const phoneDiagnostics = startPhoneDiagnostics({
    getQuality: () => $.quality,
    applyQuality: applyRenderQuality,
  });
  document.getElementById(`btnSnap`).addEventListener(`click`, Uy),
    document.getElementById(`btnSnapSheet`).addEventListener(`click`, Uy),
    (document.getElementById(`appVersion`).textContent =
      `Carrot Vision 3D v${appVersion} · 싼타페 TM${u ? ` · 개인용` : ``}`),
    (window.__cvBack = () => !Ry.sheet.hidden && (Ry.close(), !0)),
    Ly(),
    setInterval(() => {
      let e = $v();
      e !== Zv && ((Zv = e), Ly());
    }, d.AUTO_THEME.checkMs),
    (ty.onShedLoad = () =>
      by.enabled
        ? ((refractionShed = true),
          updateGlassEffects(),
          console.info(`[perf] frame rate dropped: glass refraction switched off for this session`),
          !0)
        : !1);
  var Wy = document.getElementById(`view`);
  var Gy = document.querySelector(`#connect .connect-card`);
  var Ky = document.getElementById(`cardStatus`);
  var qy = document.querySelector(`.hud-tl`);
  var Jy = ``;
  var Yy = !1;
  var Xy = 0;
  var Zy = 0;
  function Qy() {
    let e = j_(window.innerWidth, window.innerHeight, $.layout),
      t = document.documentElement;
    e !== Jy && ((Jy = e), (t.dataset.layout = Jy), t.toggleAttribute(`data-compact`, M_(Jy))),
      (Yy = N_(window.innerWidth, Jy)),
      t.toggleAttribute(`data-narrow`, Yy);
  }
  window.addEventListener(`resize`, Qy), Qy();
  var $y = Fv.get(`src`) || (Iv || $.src !== `sim` ? `live` : `sim`);
  Iy([`sim`, `live`, `replay`].includes($y) ? $y : `sim`, { url: Rv(Fv.get(`file`)) });
  var eb = Jm(null);
  var tb = Jm(null);
  var nb = new W();
  var rb = { x: 0, y: 0 };
  function ib(e) {
    let t = 0,
      n = Z.length - 1;
    for (; n - t > 1; ) {
      let r = (t + n) >> 1;
      Z[r] <= e ? (t = r) : (n = r);
    }
    return t;
  }
  function ab(e, t) {
    if (!e.count) return 0;
    let n = Math.min(ib(t), e.count - 2);
    if (n < 0) return e.yl[0];
    let r = Math.max(0, Math.min(1, (t - Z[n]) / (Z[n + 1] - Z[n])));
    return e.yl[n] + (e.yl[n + 1] - e.yl[n]) * r;
  }
  var ob = (e) => ab(tb, e);
  function sb(e) {
    if (eb.count < 3) return 0;
    let t = Math.max(1, Math.min(ib(Math.min(e, d.REF_MAX_M)), eb.count - 2));
    return Math.atan2(eb.yl[t + 1] - eb.yl[t - 1], Z[t + 1] - Z[t - 1]);
  }
  function cb(e) {
    let t = e?.lanes?.[1],
      n = e?.lanes?.[2];
    if (t && n && t.prob > 0.3 && n.prob > 0.3 && t.xf.length > 1 && n.xf.length > 1) {
      let e = Jm(t, Z, eb),
        r = Jm(n, Z, tb);
      for (let t = 0; t < Z.length; t += 1)
        (e.yl[t] = (e.yl[t] + r.yl[t]) / 2), (e.valid[t] = e.valid[t] && r.valid[t]);
      e.count = Math.min(e.count, r.count);
    } else e?.path?.xf.length > 1 ? Jm(e.path, Z, eb) : (eb.count = 0);
    e?.path?.xf.length > 1 ? Jm(e.path, Z, tb) : (tb.count = 0);
  }
  var lb = { since: 0, left: !1, right: !1 };
  function ub(e, t) {
    if (!(e && (e.leftBlinker || e.rightBlinker)))
      return (lb.since = 0), (lb.left = !1), (lb.right = !1), lb;
    lb.since || (lb.since = t);
    let n = (t - lb.since) % d.BLINK.periodMs < d.BLINK.onMs;
    return (lb.left = n && !!e.leftBlinker), (lb.right = n && !!e.rightBlinker), lb;
  }
  var db = () => typeof window.CarrotNative?.openNavi == `function`;
  function fb() {
    return !Iv && typeof window.CarrotNative?.findDevices == `function`;
  }
  var pb = {
    busy: !1,
    manual: !1,
    last: -1e9,
    downSince: 0,
    timer: 0,
    misses: 0,
    result: ``,
    hosts: [],
  };
  var mb = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  function hb(e = !1) {
    if (!fb() || pb.busy) return !1;
    (pb.busy = !0), (pb.manual = e), (pb.last = performance.now()), Ry.setFound(`searching`);
    try {
      window.CarrotNative.findDevices();
    } catch {
      return (pb.busy = !1), !1;
    }
    return (
      clearTimeout(pb.timer),
      (pb.timer = setTimeout(() => {
        pb.busy && window.__cvDevices([]);
      }, d.FIND.timeoutMs)),
      !0
    );
  }
  window.__cvDevices = (e) => {
    clearTimeout(pb.timer), (pb.busy = !1);
    let t = [...new Set((Array.isArray(e) ? e : []).map(Oe).filter((e) => mb.test(e)))].slice(0, 8);
    if (
      ((pb.misses = t.length ? 0 : pb.misses + 1),
      (pb.result = t.length === 0 ? `none` : t.length === 1 ? `one` : `many`),
      (pb.hosts = t),
      Ry.setFound(`done`, t, $.host),
      t.length !== 1)
    )
      return;
    let n = t[0];
    if ((Ny === `live` && My?.host === n) || (!pb.manual && Ny !== `live`)) return;
    let r = Py;
    _b(n),
      r &&
        ((document.getElementById(`toastText`).textContent = `콤마를 찾아 연결합니다 · ${n}`),
        (Pb.hidden = !1),
        setTimeout(() => {
          document.getElementById(`toastText`).textContent.startsWith(`콤마를 찾아`) &&
            (Pb.hidden = !0);
        }, 5e3));
  };
  function gb(e, t) {
    if (Ny !== `live` || e.state === `live`) {
      (pb.downSince = 0), (pb.misses = 0);
      return;
    }
    pb.downSince || (pb.downSince = t);
    let n = Math.min(d.FIND.everyMs * 2 ** pb.misses, d.FIND.maxEveryMs),
      r = My?.host ? d.FIND.afterMs : 300;
    t - pb.downSince > r && t - pb.last > n && !My?.paused && hb(!1);
  }
  function _b(e) {
    ($.host = e),
      Ae(`host`, e),
      Ae(`src`, `live`),
      (pb.result = ``),
      Iy(`live`, { host: e }),
      Ry.refresh();
  }
  var vb = new L_({
    onRetry() {
      (pb.misses = 0), hb(!0);
    },
    onSim() {
      Iy(`sim`);
    },
    onHost(e) {
      _b(e);
    },
  });
  function yb(e, t) {
    if (Ny !== `live` || (t && (Py = !0), Py)) return null;
    let n = My?.host || ``,
      r = { host: n, canFind: fb() };
    if (e.state === `live` || e.state === `open`) return null;
    if (pb.busy) return { ...r, kind: `finding` };
    if (!n)
      return r.canFind
        ? pb.result === `many`
          ? { ...r, kind: `many`, hosts: pb.hosts }
          : { ...r, kind: pb.result === `none` ? `notfound` : `finding` }
        : { ...r, kind: `needhost` };
    if (pb.result === `many`) return { ...r, kind: `many`, hosts: pb.hosts };
    let i = e.state === `waiting`;
    return {
      ...r,
      kind: `connecting`,
      detail: `${n} · ${i ? `응답이 없습니다. 다시 시도하는 중` : `연결 중`}`,
    };
  }
  var bb = 0;
  var xb = !1;
  var Sb = 0;
  var Cb = 0;
  var wb = 0;
  var Tb = 0;
  var Eb = 0;
  function Db(e) {
    if (xb && ((bb = requestAnimationFrame(Db)), !(iy > 0 && e - Eb < 1e3 / iy - 3))) {
      Eb = e;
      try {
        kb(e), (Tb = 0);
      } catch (e) {
        (Tb += 1),
          Tb === 1 && console.error(`[render]`, e),
          Tb >= 30 &&
            (jb(),
            xy.update({
              ego: null,
              sd: null,
              nav: null,
              lc: null,
              stale: { title: `화면 오류`, sub: `앱을 다시 열어 주세요` },
            }));
      }
    }
  }
  function Ob(e) {
    if (tb.count < 2) return null;
    let t = (e?.edges || []).filter((e) => e && e.xf.length > 1 && e.std <= d.NOISE.edgeMaxStd);
    return t.length
      ? (e) => {
          let n = ob(e),
            r = null,
            i = null;
          for (let a of t) {
            let t = Mt(a, e) - n;
            t > 0 ? (r = r === null ? t : Math.min(r, t)) : (i = i === null ? t : Math.max(i, t));
          }
          return { left: r, right: i };
        }
      : null;
  }
  function kb(e) {
    let t = Sb ? Math.min(0.1, (e - Sb) / 1e3) : 1 / 60;
    Sb = e;
    let n = it(zv.get(`carState`));
    n && Dy && (n.gear = Dy), Dm(Ty, n, zv.age(`carState`, e), e);
    let r = Ey ? Ey === `1` : Ty.parked;
    ty.setParked(r), ty.setReverse(!r && Ty.reverse);
    let i = ty.reverseLevel,
      a = ty.sceneLevel * (1 - i);
    ny.setLevel(a), ry.setLevel(a), oy.setLevel(a), hy.setSceneLevel(ty.sceneLevel);
    syncLaneStream();
    const modelClock = laneClockNow();
    const sampled = Uv.sample(e);
    const painted = laneDisplay.paint(sampled, modelClock);
    let o = painted ? sampled : null;
    cb(o),
      (ny.kerbsOn = thermalEffects.scenery !== "off" && ($.scenery === `trees` || $.scenery === `full`)),
      (ny.centreOn = $.centreLine !== !1);
    let s = Bv.traffic(tb.count > 1 ? ob : null);
    (ny.traffic = ny.centreOn ? s : null), ny.update(painted, t, laneObservation);
    let c = Bv.sample(e, tb.count > 1 ? ob : null, Ob(o)),
      l = ty.vehicleLevel * (1 - i),
      u = l >= 0.999 ? c : l <= 0.01 ? Ay : c.map((e) => ({ ...e, opacity: e.opacity * l })),
      f = my.update(u, sb, t);
    ry.update(o?.path, f && f.leadBlend > 0.5 ? f.xf : null, t, Vv);
    let p = zv.age(`modelV2`, e),
      m = My?.connection ?? { state: `idle`, text: `` };
    const laneClock = performance.now();
    roadLaneStatus.update({
      traffic: s,
      changingLanes: laneChangeActive(laneClock),
      now: modelClock,
      driving:
        !r &&
        !Ty.reverse &&
        zv.age("carState", laneClock) < 500 &&
        ["D", "S", "L", "B", "E", "M"].includes(n?.gear),
      nav: zv.get("carrotNavi"),
      navAge: zv.age("carrotNavi", laneClock),
    });
    gb(m, e);
    let h = Pv(p, m, My?.recovery, Ny),
      g = h ? null : at(zv.get(`selfdriveState`));
    if (
      (ry.setEngaged(!!g?.enabled),
      (py.shown = null),
      (py.placed.n = 0),
      py.route && !h && e - py.rx < d.ROUTE.staleMs)
    ) {
      let t = tb.count > 1 && o?.path?.xf.length > 1,
        r = t ? Math.min(o.path.xf[o.path.xf.length - 1], d.MAX_RANGE_M - 4) : 0,
        i = f && f.leadBlend > 0.5 ? 1 / 0 : Math.min(r, 110);
      py.shown = oh(py.route, ((n?.vEgo ?? 0) * (e - py.rx)) / 1e3, t ? ob : null, i, r, py.placed);
    }
    oy.draw(py.shown, t);
    let _ = zv.entry(`carrotMan`)?.rx ?? -1;
    _ !== uy.navRx && ((uy.navRx = _), (uy.nav = ct(zv.get(`carrotMan`))));
    let v = !h && zv.age(`carrotMan`, e) < d.INTENT.turn.maxAgeMs,
      y = G_(uy.turn, v ? (uy.nav?.turn ?? null) : null, n?.vEgo ?? 0, t),
      b = y === null ? 0 : q_(y) * a;
    cy.update(
      b > 0.01 ? U_(uy.turn.code) : null,
      b > 0.01 ? K_(y, py.placed, tb.count > 1 ? ob : null, uy.anchor) : null,
      b,
    );
    let x = !h && zv.age(`lateralPlan`, e) < 1e3 ? ot(zv.get(`lateralPlan`)) : null,
      S = x && x.dir ? o?.lanes?.[x.dir === 1 ? 1 : 2] : null,
      C = X_(uy.lc, x, S && S.xf.length > 1 ? Mt(S, 3) : null, t);
    ly.update(C * a, uy.lc.dir, o, ny.laneGate.on),
      dy.update(t, {
        level: h ? 0 : a,
        travelM: Vv,
        bounds: ny.bounds,
        assumed: ny.assumed,
        objects: u,
        mode:
          thermalEffects.scenery === "off" || $.scenery === `map`
            ? `off`
            : simulatedScenery && $.scenery === `full`
              ? `trees`
              : $.scenery,
        limitKph: v ? (uy.nav?.roadLimitKph ?? null) : null,
        closed: _v(fy, h ? null : s, t),
      }),
      !h && n && ((Vv = (Vv + n.vEgo * t) % Hv), ny.setTravel(Vv, n.vEgo, t));
    let w = ub(h ? null : n, e);
    if (((hy.night = Zv === `dark`), hy.update(h ? null : n, t, e, w), i > 0.01)) {
      let e = _y();
      (ky.length = e.length),
        (ky.width = e.width),
        (ky.wheelbase = e.wheelbase),
        (ky.rearAxleXf = hy.rearAxleXf);
    }
    sy.update(h ? 0 : i, n?.steerDeg ?? 0, Oy.steerRatio, ky),
      xy.setBlink(w.left, w.right);
    ty.driveOrbit.update({
      now: laneClock,
      driving: !r && !Ty.reverse && n?.gear !== 'P' && n?.gear !== 'R',
      automatic: $.automaticCamera !== false,
      car: zv.get('carState'), carAge: zv.age('carState', laneClock),
      model: zv.get('modelV2'), modelAge: zv.age('modelV2', laneClock),
      nav: zv.get('carrotNavi'), navAge: zv.age('carrotNavi', laneClock),
      man: zv.get('carrotMan'), manAge: zv.age('carrotMan', laneClock), displayManM: y,
    });
    ty.updateCamera(t, ab(tb, 10), ab(tb, d.CAMERA.lookAhead));
    let T = ty.showcase > 0.5;
    const navAge = zv.entry("carrotNavi")?.rx >= streamStartedAt ? zv.age("carrotNavi", laneClock) : Infinity;
    const carStateAge = zv.age("carState", laneClock);
    const forwardGear = ["D", "S", "L", "B", "E", "M"].includes(n?.gear);
    const roadActive =
      o !== null &&
      !h &&
      !r &&
      !T &&
      !Ty.reverse &&
      i < 0.1 &&
      forwardGear &&
      carStateAge < 650 &&
      zv.age("modelV2", laneClock) < 600;
    const roadGuide = roadActive && navAge >= 0 && navAge < 1800 ? py.guide : null;
    const vehicleNavAge = zv.entry("carrotMan")?.rx >= streamStartedAt ? zv.age("carrotMan", laneClock) : Infinity;
    const mapFix =
      Ny === "live"
        ? mapPosition(zv.get("carrotNavi"), navAge, zv.get("carrotMan"), vehicleNavAge, mapScenery.passage.independent)
        : null;
    const mapSpeed = forwardGear && carStateAge >= 0 && carStateAge < 1500 ? n.vEgo : 0;
    networkMaps.update({
      fix: mapFix,
      speedMps: mapSpeed,
      enabled: Ny === "live" && $.scenery === "map",
      now: laneClock,
    });
    const reportedJunction =
      roadGuide?.junction ?? readVehicleJunction(zv.get("carrotMan"), vehicleNavAge);
    const travelAfter = (age) =>
      Number.isFinite(age) ? (Math.max(0, n?.vEgo ?? 0) * Math.max(0, age)) / 1000 : 0;
    navigationRoad.update({
      active: roadActive,
      geo: o,
      route: roadGuide && py.route ? py.placed : null,
      nav: roadGuide,
      junction: reportedJunction,
      estimate: roadLaneStatus.estimate,
      theme: Zv,
      navTravel: travelAfter(navAge),
      junctionTravel: travelAfter(roadGuide?.junction ? navAge : vehicleNavAge),
    });
    const continuingPassage = Ny === "live" && mapScenery.passageState?.confirmedInside &&
      (carStateAge >= 650 || forwardGear) && !Ty.reverse;
    const useSceneryMap =
      (roadActive || continuingPassage) && ($.scenery === "map" || (simulatedScenery && $.scenery === "full"));
    const sceneryPose = !useSceneryMap
      ? null
      : simulatedScenery
        ? simulatedScenery.pose(My?.ego)
        : mapPose(zv.get("carrotNavi"), navAge, zv.get("carrotMan"), vehicleNavAge, n?.vEgo);
    mapScenery.update({
      enabled: useSceneryMap,
      trackPassage: Ny === "live",
      motion: passageMotion.at(laneClock),
      yawRate: passageYawRate(zv.get("livePose"), zv.age("livePose", laneClock)),
      now: laneClock,
      dt: t,
      theme: Zv,
      low: phoneDiagnostics.effectiveQuality === "low",
      pose: sceneryPose,
    });
    const hd = hdOverlay.sample($.hdLanePaint === true && roadActive, laneClock, mapScenery.passageState);
    hdPaint.update(hd, Vv);
    if (hdStatus.dataset.status !== hd.status) {
      hdStatus.dataset.status = hd.status;
      hdStatus.textContent = hdLabels[hd.status] || "";
    }
    if (
      (T !== wy.parkedView && ((wy.parkedView = T), Wy.classList.toggle(`is-parked`, T)),
      ty.adaptResolution(t, e),
      ty.render() && phoneDiagnostics.frame(),
      f
        ? (Xe(f.xf + my.length * 0.5, f.yl, 2.25, nb),
          xy.placeLeadTag(ty.project(nb, rb), f.xf, f.leadBlend * f.opacity))
        : xy.placeLeadTag(null),
      e - Cb > 50 &&
        ((Cb = e),
        xy.update({
          ego: n,
          sd: g,
          nav: ct(zv.get(`carrotMan`)),
          guide:
            roadGuide?.signal && !roadGuide.signal.known ? { ...roadGuide, signal: null } : roadGuide,
          carSignal:
            !h && zv.age(`longitudinalPlan`, e) < 1500 ? gt(zv.get(`longitudinalPlan`)) : null,
          lc: zv.age(`lateralPlan`, e) < 1e3 ? ot(zv.get(`lateralPlan`)) : null,
          stale: h,
          view: T ? `parked` : i > 0.5 && Ty.reverse ? `reverse` : `driving`,
        })),
      e - wb > 200)
    ) {
      (wb = e), vb.set(yb(m, Number.isFinite(p)));
      let t = vb.visible && !M_(Jy) ? Gy.getBoundingClientRect().top : 0,
        n = t > 0 ? Math.max(0, Math.round(window.innerHeight - t + 8)) : 0;
      Math.abs(n - Xy) > 1 && ((Xy = n), ty.setLift(n, !0));
      let r = zv.hz(`modelV2`, e),
        a = st(zv.get(`liveCalibration`)),
        o = (t) => (zv.age(t, e) < d.STATUS.maxAgeMs ? zv.get(t) : null);
      Oy = o_(o(`deviceState`), o(`peripheralState`), o(`liveParameters`));
      let s = $.weather !== !1,
        c = Jv.real && Ny !== `replay` ? Jv : null,
        l = T && Jy !== `mini`;
      Xv.update(e, s, l, c);
      let u =
        !h && a.known && a.status !== `calibrated`
          ? ` · 카메라 보정 중${a.perc === null ? `` : ` ${a.perc}%`}`
          : ``;
      Sy.update({
        connText:
          m.text +
          u +
          (r > 0 && Number.isFinite(p) ? ` · ${r.toFixed(0)} Hz · ${Math.round(p)} ms` : ``),
        parked: T,
        reverse: !T && i > 0.5,
        weather: l ? Xv.view(e, s, c) : null,
        status: l ? s_({ device: Oy, calib: o(`liveCalibration`) ? a : null, sd: g }) : null,
        naviApp: db(),
        nav: h ? null : ct(zv.get(`carrotMan`)),
      });
      let f = T && Ky.offsetParent ? Ky.getBoundingClientRect() : null,
        _ = f
          ? Math.round(
              Tm(window.innerHeight, Yy ? qy.getBoundingClientRect().bottom + 8 : 0, f.top - 8),
            )
          : 0;
      Math.abs(_ - Zy) > 1 && ((Zy = _), ty.setRise(_, !0)),
        Wv.active
          ? (Ry.setRecording(
              !0,
              `녹화 중 ${Math.floor(Wv.elapsed)}초 · ${Wv.count} 프레임 · ${(Wv.bytes / 1048576).toFixed(1)} MB`,
            ),
            (wy.recUi = !0))
          : wy.recUi && (Ry.setRecording(!1, ``, !!Wv.last), (wy.recUi = !1)),
        My instanceof Te && Ry.setReplayInfo(m.text);
    }
    let E = ty.info;
    Cy.draw(e, {
      sourceLabel: My?.label ?? ``,
      connText: m.text,
      calls: E.calls,
      triangles: E.triangles,
      dpr: ty.dpr,
      tracker: Bv.stats,
      tracksOn: $.tracks,
      recording: Wv.active ? `${Math.floor(Wv.elapsed)} s, ${Wv.count} frames` : ``,
      extra: `theme:${$.theme === `auto` ? `auto→${Zv} (sun ${Qv().toFixed(1)}°)` : Zv}  route:${py.route ? (py.shown ? `from ${py.shown.startS.toFixed(0)} m, fit ${py.shown.fitDeg.toFixed(1)}°` : `on path`) : `-`}  models car:${gy.car} ego:${gy.ego}${My instanceof Ke ? `  decoder:${Re ?? `-`} reconnects:${Math.max(0, My.connects - 1)} (${My.rescues} quiet) decodeErr:${My.decodeErrors}` : ``}`,
    });
  }
  function Ab() {
    xb || ((xb = !0), (Sb = 0), (bb = requestAnimationFrame(Db)));
  }
  function jb() {
    (xb = !1), cancelAnimationFrame(bb);
  }
  var Mb = 0;
  document.addEventListener(`visibilitychange`, () => {
    resetLaneScene();
    if (document.hidden) {
      mapScenery.resetPose();
      passageMotion.reset();
    }
    clearTimeout(Mb),
      document.hidden
        ? (jb(),
          ty.driveOrbit.pause(performance.now()),
          (Mb = setTimeout(() => {
            document.hidden && !Wv.active && My?.pause?.();
          }, d.HIDDEN_DISCONNECT_MS)))
        : (My?.resume?.(), Ab(), Ib());
  }),
    Ab();
  var Nb = new T_.default();
  var Pb = document.getElementById(`toast`);
  var Fb = !1;
  async function Ib(e = !1) {
    if (Lv || (Nb.isEnabled && !document.hidden)) return !0;
    try {
      return await Nb.enable(), (Pb.hidden = !0), !0;
    } catch {
      if (e) {
        let e = !1;
        try {
          e = localStorage.getItem(`carrot-vision3d.wakeNotice`) === `1`;
        } catch {}
        if (e) Pb.hidden = !0;
        else {
          (document.getElementById(`toastText`).textContent =
            `이 브라우저에서는 화면 꺼짐 방지를 쓸 수 없습니다. 아이패드 설정 › 디스플레이 및 밝기 › 자동 잠금을 ‘안 함’으로 바꿔 주세요.`),
            (Pb.hidden = !1);
          try {
            localStorage.setItem(`carrot-vision3d.wakeNotice`, `1`);
          } catch {}
        }
      } else
        Fb ||
          ((Fb = !0),
          (document.getElementById(`toastText`).textContent =
            `화면을 한 번 터치하면 주행 중 화면이 꺼지지 않습니다.`),
          (Pb.hidden = !1));
      return !1;
    }
  }
  document.getElementById(`toastOk`).addEventListener(`click`, () => {
    Pb.hidden = !0;
  }),
    window.addEventListener(
      `pointerdown`,
      () => {
        !Lv && !Nb.isEnabled && Ib(!0);
      },
      { passive: !0 },
    ),
    Ib();
  var Lb = { tmap: `당근내비(TMap)`, naver: `네이버 지도(CarrotNM)` };
  var Rb = () => (Lb[$.naviApp] ? $.naviApp : `tmap`);
  var zb = Fv.has(`navi`) && !db();
  function Bb(e) {
    if (zb)
      return (
        (document.getElementById(`toastText`).textContent =
          `내비 앱은 안드로이드 앱(APK)에서만 열 수 있습니다. 여기는 미리보기입니다.`),
        (Pb.hidden = !1),
        !1
      );
    if (!db()) return;
    let t = Rb(),
      n = !1;
    try {
      n =
        typeof window.CarrotNative.openNaviApp == `function`
          ? window.CarrotNative.openNaviApp(t, !!e) === !0
          : t === `tmap` && window.CarrotNative.openNavi(!!e) === !0;
    } catch {
      n = !1;
    }
    return (
      n ||
        ((document.getElementById(`toastText`).textContent =
          `${Lb[t]}: 이 기기에 설치되어 있지 않습니다.`),
        (Pb.hidden = !1)),
      n
    );
  }
  function Vb() {
    let e = Rb();
    for (let t of document.querySelectorAll(`[data-navi-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.naviOpt === e));
    document.getElementById(`btnNavi`).textContent = `${Lb[e]} 열기`;
  }
  for (let e of document.querySelectorAll(`[data-navi-opt]`))
    e.addEventListener(`click`, () => {
      ($.naviApp = e.dataset.naviOpt), Ae(`naviApp`, $.naviApp), Vb();
    });
  Vb(),
    document.getElementById(`btnNavi`).addEventListener(`click`, () => Bb(!0)),
    document.getElementById(`btnNaviSplit`).addEventListener(`click`, () => {
      Bb(!0) && Ry.close();
    }),
    document.getElementById(`btnNaviFull`).addEventListener(`click`, () => Bb(!1)),
    (document.getElementById(`naviGroup`).hidden = !db() && !zb),
    document.addEventListener(`gesturestart`, (e) => e.preventDefault()),
    (window.__cv = {
      bus: zv,
      tracker: Bv,
      world: ty,
      geoBuf: Uv,
      get source() {
        return My;
      },
      settings: $,
      recorder: Wv,
      rolling: Gv,
      config: d,
      vehicles: my,
      ego: hy,
      road: ny,
      drive: Ty,
      reverseGuide: sy,
      weather: Xv,
    });
}
