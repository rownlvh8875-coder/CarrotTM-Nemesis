import { markingWear } from "./road-dressing.mjs";
import { DirectionBoard } from "./road-dressing.mjs";
import { SteadyPose } from "./steady-pose.mjs";
import { themes, pathBand, leadSpot, gradeCue, GradeWindow, bendScene, roadLift } from "./fsd-look.mjs";
import { farHaze, Hills, PathArrows } from "./road-dressing.mjs";
import { connectKind, pickHost, scanDue, mayOpenPanel, ConnectCard, PhonePanel } from "./connect-flow.mjs";
import { curveLens, endPaint, bendInnovation, suspension } from "./drive-view.mjs";
import { ApproachCue, LeadPresence, LeadReadout, driveFrame, followView, leadLabel, retainedLabel, adaptView, primaryTurn, curvePreview, fusedBend, orbitRoad, previewYaw, pathAim, cornerView, cornerStrength, liftEye, crossingNearRight, laneGlance, sampleRibbon, roadFraming } from "./drive-view.mjs";
import { bindUpdates, updateAllowed } from './phone-updates.mjs';
import { SurroundingsPosition } from "./surroundings-position.mjs";
import { startPhoneDiagnostics } from "./phone-diagnostics.js";
import { PhoneOrbitCamera } from './auto-camera.js';
import { HdOverlay } from "./hd-lanes/overlay.mjs";
import { HdPaint } from "./hd-lanes/paint.mjs";
import { connectPacks } from "./hd-lanes/packs-panel.mjs";
import { compactDecoder } from './compact-decoder.js';
import { openState, connectionProblem } from './state-socket.mjs';
import { selectRadarTargets } from './radar-targets.mjs';
import { TrafficTracker, trafficDefaults } from './traffic-tracker.mjs';
import { TrafficPlan, sceneVehicles } from './traffic-plan.mjs';
import { VehicleCamera } from './vehicle-camera.mjs';
import { RoadUserFigures } from './road-user-figures.mjs';
import { fitContact, carFinish, projectedShade, axleAngle, frontSteer, trafficYaw, laneBodyYaw, slowTurn, beamOffset } from "./car-finish.mjs";
import { LeadBrake, LeadBrakeGlow } from "./lead-brake.mjs";
import { CutIn, CutInWay } from "./cut-in.mjs";
import { kinds, shadeWidth, treeGeometry, paintTree, treeMaterial, uploadTrees } from "./trees.mjs";
import { SmallWindow } from "./small-window.mjs";
import { NightLights } from "./night-lights.mjs";
import { TurnGuide, turnGuide } from "./turn-guide.mjs";
import { FramePace, ageAt } from "./frame-pace.mjs";
import { Backdrop, gridTexture, headLight, roadHaze } from "./backdrop.mjs";
import { ownSpan, parapet } from "./road-levels.mjs";
import { branchPaint } from './hd-lanes/match.mjs';
import { leadEnvelope } from "./drive-view.mjs";
import {bendNeighbour} from "./live-finish.mjs";
import {branchDivider} from "./live-finish.mjs";
import {exitGaze} from "./live-finish.mjs";
import {dayVector,shadeProgram} from "./live-finish.mjs";
import {coveredSun} from "./live-finish.mjs";
import {lineOpacity} from "./live-depth.mjs";
import {gradeSlices} from "./live-depth.mjs";
import {advanceWidth} from "./live-finish.mjs";
import {sceneryBudget,fixtureContrast,sideMotion,settleWidth,cornerOpening,turnPaint} from "./live-detail.mjs";
import {accessView,restBody,garageSignal} from "./facilities.mjs";
import { fitDrawingBuffer, lensTransition, wearSection, trafficMotion, divergingMask, junctionFade, doubleBend, regainEdge, busDivider, approachingAxis, branchMouth, sideStreetFade, coastWidth, sampleOpenings } from "./live-road.mjs";
import { vehicleSky, duskLook, duskAmount } from "./dusk.mjs";
import { bindSignalReview } from "./signal-panel.mjs";
import { pictureService, SignalPictures } from "./signal-pictures.mjs";
import { dry, Falling, fallingDemo, demoSun, surfaceWet, fallingNow, weatherHaze, greyShare, greySky } from "./falling.mjs";
import { LeadAway, Chime } from "./lead-away.mjs";
import { DriveCheck, driveLines, driveNote } from "./drive-check.mjs";
import { postedLimit, LimitSign } from "./speed-limit.mjs";
import { names as vehicleNames } from './vehicle-types.mjs';
import { vehicleBody } from './vehicle-bodies.mjs';
import { finishSantaFe } from './santafe-finish.mjs';
import { santaFe, loadSantaFe } from './santafe-tm.mjs';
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
import { PassageMotion, passageYawRate, portalLight, portalAdapt, enclosedVerge } from "./passage-layer.js";
import { gazeBend } from "./drive-view.mjs";
import { bridgeAhead, lightWindow, rampView, matchedCrossing, insideCrossing, dividerEvidence, settleEdge, curveMemory, parkedBodies } from "./live-road.mjs";
import { deckHeight } from "./road-levels.mjs";
import { mergeCar, highwayFrame, onMotorway, upperTraffic } from "./demo-interchange.mjs";
import { cityGuide } from "./demo-boulevard.mjs";
import { leadMetres, demoAxles, joinStreet, tourWeight, citySection, streetFrame, tourTraffic, tourBend, straightPath, bendBuffer } from "./demo-street.mjs";
import {tourStops,startTour,courtMix,courtyard} from "./demo-tour.mjs";
import { DemoCrossing, demoTurn, demoBend, cityYaw, demoPace, demoBlink, lapType, lapLength } from "./demo-corners.mjs";
import { SimulationMap, nextExit, structurePreview, structureZone, onTownStreet } from "./simulation-map.js";
import { FirstDraw } from "./first-draw.mjs";
import { edgeRelief } from "./surface-roads.mjs";
import { SceneryMapLayer, mapPose, mapPosition, connectScenerySettings } from "./map-scenery.js";
import { connectNetworkMaps } from "./map-network.js";
import { LaneDisplay, ModelFrameClock } from "./lane-display.js";
import { RoadLaneStatus } from "./road-lane-status.js";
import { LaneTrialDiagnostics } from "./lane-trial-diagnostics.js";
import { SettingsMenu } from "./settings-menu.mjs";
import { VehiclePreview } from "./vehicle-preview.js";
(function () {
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
var d = {
  RADAR_TO_CAMERA_M: 1.52,
  ...trafficDefaults,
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
    `gpsLocationExternal`,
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
    gpsLocationExternal: 0.2,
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
  STALL: { fadeMs: 600, showMs: 1500, silenceMs: 900, tries: 3, tryMs: 700 },
  RADAR_STALE_MS: 1e3,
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
      showM: 300,
      fadeInM: 25,
      goneM: 4,
      fadeOutM: 10,
      snapM: 40,
      gain: 0.4,
      maxAgeMs: 3e3,
      sizeM: [2.8, 6],
      sizePerM: 0.04,
      sizeFromM: 30,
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
    treeGapM: [5, 15],
    treeBackM: [5, 13],
    pineShare: 0.22,
    slimShare: 0.33,
    assumedExtraM: 7,
    clearAlongM: 7,
    clearAcrossM: 3.2,
    sideEaseS: 0.7,
    growS: 0.35,
    maxInstances: 72,
    default: `full`,
    shadow: { clearM: 0.3, strength: 1.3 },
  },
  SKY: { radiusM: 390, topDeg: 26, curve: 0.75 },
  ROAD_FLOW: {
    cellsM: [7, 19],
    laneM: 3.4,
    seamM: 12,
    seamWidthM: 0.14,
    fadeFromM: 60,
    fadeToM: 140,
    wrapCells: 256,
    grainM: 0.3,
    grainFine: 2.7,
    grainWrap: 1024,
    grainBlurS: 0.05,
  },
  KERB: { heightM: .075, vergeM: .46 },
  WHEEL: { spokes: 5, maxStepFrac: 0.3 },
  AUTO_THEME: {
    darkBelowDeg: -1,
    lightAboveDeg: 1,
    checkMs: 3e4,
    defaultLat: 36.5,
    defaultLon: 127.8,
  },
  FIND: { timeoutMs: 9e3 },
  LAYOUT: { compactBelowPx: 520, miniBelowPx: 560, narrowBelowPx: 800, narrowCompactBelowPx: 640 },
  MAX_VEHICLES: 16,
  CAMERA: {
    back: 13,
    height: 4.2,
    lookAhead: 25,
    fov: 45,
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
    coordStep: 0.05,
    refreshMs: 6e5,
    retryMs: 12e4,
    maxAgeMs: 18e5,
    moveKm: 4,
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
    band: pathBand,
  },
  PATH_END_BEFORE_LEAD_M: 3,
  LANE_FADE_START_M: 55,
  LANE_FADE_END_M: 150,
  LANE_BEHIND_M: 22,
  ROAD_FALLBACK_MARGIN_M: 1.2,
  FOG_NEAR: 70,
  FOG_FAR: 185,
  MAX_DPR: 2.5,
  SNAPSHOT: { seconds: 120, carStateEvery: 3 },
  QUALITY: {
    default: `high`,
    levels: {
      high: {
        maxDpr: 2.25,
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
  EGO_DIMS: santaFe,
  CAR_DIMS: { length: 4.6, width: 1.85, height: 1.45 },
  TRI_LIMITS: { car: 2e4, car_far: 8e3 },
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
  THEMES: themes,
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
    return ageAt(n?.rx, t);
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
var te = (e) => demoBend(e) + cityYaw(e) +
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
var le = (e) => demoBend(e,true) + cityYaw(e,true) +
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
      (this.crossing = new DemoCrossing()),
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
      this.spawnAt(1, 32, 25.6, 0, { vDesBase: 25.6, kind: `lead`, vehicleType: 'suv' }),
      this.spawnAt(1, 78, 26, 0, { vDesBase: 27 }),
      this.spawnAt(2, 55, 22.4, 0, { vDesBase: 22.4, vehicleType: 'van' }),
      this.spawnAt(2, 120, 22, 0, { vDesBase: 22, vehicleType: 'truck' }),
      this.spawnAt(0, -20, 30, 0, { vDesBase: 31 });
  }
  // Fixed cast for the built-in simulation only. A sensor ID has no
  // relationship to vehicle type in a recording or on a real road.
  styleDemo(cars) {
    for(const car of cars) {
      if(car.marker || car.rangeOnly || car.vehicleType || !car.sensorId)continue;
      const actor=this.agents.find(a=>a.demoId===car.sensorId);
      if(actor) car.vehicleType=actor.vehicleType;
    }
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
    a.demoId='r'+a.id;
    a.vehicleType=i.vehicleType ?? 'car';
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
      (this.timer = setInterval(() => { if(performance.now()-this.wall>75)this.tick(); }, 50)));
  }
  stop() {
    clearInterval(this.timer), (this.timer = null), (this.state = `idle`);
  }
  tick(e = performance.now()) {
    if(e<=this.wall)return;
    let t = (e - this.wall) / 1e3;
    // After a pause go on from there: making up for it all at once is the next pause.
    for (this.wall = e, t > 0.1 && (t = 0.1); t > 0; ) {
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
      c = Math.min(.45*(k-n.v),.95*(demoPace(n.s+n.v*.85)-n.v));
    if (s) {
      let e = 1.25 + 0.32 * Math.sin((2 * Math.PI * this.time) / 37),
        t = s.s - n.s;
      c = Math.min(c, 0.12 * (t - (4 + e * n.v)) + 0.6 * (s.v - n.v));
    }
    const limit=this.crossing.limit(n.s,e),v0=n.v;
    const city=this.crossing.at!==null;
    n.a += (Math.max(-3, Math.min(1.2,c))-n.a)*Math.min(1,e*4);
    n.v=Math.min(limit,Math.max(city?0:lapType(n.s)?4:22.5,Math.min(k,n.v+n.a*e)));
    if(this.crossing.waiting)n.v=0;
    if(city)n.a=(n.v-v0)/e;
    n.s+=n.v*e;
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
      const pace=demoPace(t.s+t.v*.85);
      let a = Math.min(this.idm(t, r, o, 1.2),pace<k ? Math.max(-4,pace-t.v) : 2);
      const before = t.v;
      t.v=Math.max(city?0:lapType(t.s)?3:15,t.v+a*e);
      if(city && t.crossingAt!==this.crossing.at){
        t.crossingAt=this.crossing.at;
        t.beforeWalk=t.s>n.s+5;
      }
      if(city && this.crossing.elapsed<10 && !t.beforeWalk){
        const stop=t.lane===1?this.crossing.at-9:this.crossing.at;
        t.v=Math.min(t.v,Math.sqrt(4*Math.max(0,stop-t.s)));
      }
      t.s+=t.v*e;t.a=(t.v-before)/e;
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
    if(lapType(this.ego.s))return {d:0,state:0,dir:0,blinker:demoBlink(this.ego.s)};
    // The original time loop no longer lines up with the street after a slow
    // turn. Run both changes as one distance-based pair on the straight.
    if(this.ego.s>=3*lapLength)e=65+(this.ego.s%lapLength-436)/25;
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
  events(e, skipPast=false) {
    let t = (t, n, r) => {
      e >= n && !this.firedEvents.has(t) && (this.firedEvents.add(t), !skipPast && r());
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
        if(lapType(t.s)===1 && t.s%lapLength<360)return;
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
        e && !this.brakes.has(e.id) && this.brakes.set(e.id, { until: this.time + 2.5, amount: 6 });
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
      r[a] = te(o + A/2) - te(i);
      let s = (r[a] + r[a - 1]) / 2;
      (t[a] = t[a - 1] + Math.cos(s) * A), (n[a] = n[a - 1] + Math.sin(s) * A);
    }
    for (let a = 19; a >= 0; --a) {
      let o = i + (a - e + 0.5) * A;
      r[a] = te(o - A/2) - te(i);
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
    // End every ribbon at the same forward station. No floating
    // paint beyond a short inner edge, folded samples or int16 clipping.
    if(n.horizon===undefined){
      let horizon=0;
      for(let j=n.n0+1;j<n.N;j++){
        const theta=n.th[j]-n.psi;
        if(Math.abs(theta)>1.19)break;
        const dx=n.px[j],dy=n.py[j]-this.ego.d;
        const x=n.cos*dx+n.sin*dy,y=n.cos*dy-n.sin*dx;
        if(Math.abs(y)+6*Math.abs(Math.cos(theta))>32.5)break;
        const inner=x-6*Math.abs(Math.sin(theta));
        if(inner<=horizon)break;
        horizon=inner;
      }
      n.horizon=horizon;
    }
    const stop=Math.min(n.horizon,t.at(-1)-T);
    for (let t = n.n0-4; t < n.N; t += 1) {
      let i = n.s + (t - n.n0) * A;
      const point=this.toEgo(i, typeof e == `function` ? e(i) : e);
      if(t>n.n0 && (Math.abs(point.th)>1.2 || point.xf<=r.at(-1).xf))break;
      r.push(point);
      if(t>n.n0 && point.xf>=stop)break;
    }
    let i = { x: [], y: [], z: [] },
      a = 0;
    for (let e of t) {
      let t = e - T;
      if(t>stop||t>r.at(-1).xf)break;
      for (; a < r.length - 2 && r[a + 1].xf < t; ) a += 1;
      let n = r[a],
        o = r[a + 1],
        s = (t - n.xf) / Math.max(0.001, o.xf - n.xf),
        c = n.yl + (o.yl - n.yl) * s;
      if(Math.abs(c)>32.6)break;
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
      vCruiseCluster: courtMix(n.s)>.4 ? 20 : lapType(n.s) && n.s%lapLength<410 ? 50 : 100,
      steeringAngleDeg: i + (this.rand() - 0.5) * 0.1,
      brakeHoldActive: !1,
      softHoldActive: 0,
      carrotCruise: 0,
      gearStep: 0,
      useLaneLineSpeed: 0,
      brakeLights: this.crossing.waiting || n.a < -0.8,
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
    n = t.state >= 1 ? (t.dir === 1 ? S[0] : S[1]) : t.d;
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
      g = p.map((e) => Math.max(2.4*e, h * e + 0.5 * t.a * e * e * 0.2));
    for (let e = 1; e < g.length; e += 1) g[e] <= g[e - 1] && (g[e] = g[e - 1] + 0.01);
    let _ = this.modelLine(this.pathOffsets(), g),
      v = this.leadAgent(),
      b = this.agents.find((e) => e.kind === `cutin`),
      x = (e, t) => {
        if (!e) return { prob: 0.02 + this.rand() * 0.02, x: [0], y: [0], v: [0] };
        let n = this.toEgo(e.s, e.d);
        return Math.abs(n.th)>1.16 || n.xf > 140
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
      Math.abs(r.th)>1.16 || r.xf < -20 ||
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
        aLeadK: n.a?.a ?? 0,
        fcw: !1,
        status: !0,
        aLeadTau: 1.5,
        // No camera takes a post beside the road for a car.
        modelProb: n.moving ? r : 0,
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
    return { activeCarrot: 2, xPosLat: 0, xPosLon: 0, xPosSpeed: this.ego.v * 3.6, trafficState: 0,
      nRoadLimitSpeed: courtMix(this.ego.s)>.4 ? 20 : lapType(this.ego.s) && this.ego.s%lapLength<410 ? 50 : this.loopT() > 45 && this.loopT() < 75 ? 80 : 100,
      xTurnInfo: lapType(this.ego.s)!==2 && nextExit(this.ego.s) < 700 ? 4 : -1, xDistToTurn: Math.round(nextExit(this.ego.s)) };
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
    if (e.service === "gpsLocationExternal") return;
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
    if (e.service === "gpsLocationExternal") return;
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
    ((r = r.filter((e) => Number.isFinite(e.t) && e.service && e.service !== pictureService && e.decoded)),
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
  /** Jumps by some seconds. A new loop number makes the scene start afresh. */
  skip(seconds) {
    if (!this.rec || this.stopped) return;
    this.offset = Math.max(0, Math.min(this.rec.duration - 1, this.position + seconds));
    this.base = this.lastTick = performance.now();
    const at = this.rec.frames.findIndex(frame => frame.t >= this.offset);
    this.index = Math.max(0, at);
    this.loops += 1;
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
  tracks: !0,
  showStationary: !1,
  hdLanePaint: true,
  debug: !1,
  host: ``,
  src: `live`,
  rate: 1,
  roadFlow: !0,
  centreLine: !0,
  automaticCamera: true,
  layout: `auto`,
  egoModel: santaFe.id,
  noise: d.NOISE.default,
  pathStyle: `accent`,
  quality: d.QUALITY.default,
  weather: false,
  scenery: "map",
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
// Surveyed lanes are on from the first start of 2.43. Switching them off afterwards is kept.
function hdLanesOn(saved) {
  const key = "carrot-tm-hd-on";
  try {
    if (localStorage.getItem(key)) return saved !== false;
    localStorage.setItem(key, "1");
  } catch {}
  Ae("hdLanePaint", true);
  return true;
}
function ke(e, { lockHost: t = null } = {}) {
  let n = {};
  try {
    n = JSON.parse(localStorage.getItem(Ee) || `{}`) || {};
  } catch {
    n = {};
  }
  // Everything else is automatic now. Values saved by the old settings are left alone.
  n = Object.fromEntries(["host", "egoModel", "egoColor", "egoColors", "hdLanePaint"].filter((key) => key in n).map((key) => [key, n[key]]));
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
    // Old trial installs may still point at a removed model or a URL
    // may name one. Only paint is retained from the old selector.
    (r.egoModel = santaFe.id),
    (r.egoColor = n.egoModel === santaFe.id ? n.egoColor : n.egoColors?.[santaFe.id] ?? r.egoColor),
    delete r.egoColors,
    d.EGO_COLORS.some((e) => e.id === r.egoColor) || (r.egoColor = d.EGO_COLORS[0].id),
    r.theme !== `auto` && !d.THEMES[r.theme] && (r.theme = `auto`),
    i.has(`layout`) && (r.layout = i.get(`layout`)),
    [`auto`, `tablet`, `phone`].includes(r.layout) || (r.layout = `auto`),
    i.has(`noise`) && (r.noise = i.get(`noise`)),
    d.NOISE.levels[r.noise] || (r.noise = d.NOISE.default),
    (r.hdLanePaint = hdLanesOn(r.hdLanePaint)),
    (r.pathStyle = "accent"),
    (r.weather = false),
    (r.scenery = i.get("scenery") === "off" || (!i.has("scenery") && r.scenery === "off") ? "off" : "map"),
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
        },
        createModel: previewSantaFe,
        colors: d.EGO_COLORS,
        settings: e,
      })),
      (this.sheet = R(`sheet`)),
      (this.backdrop = R(`sheetBackdrop`)),
      (this.menu = new SettingsMenu(this.sheet, () => this.close(), () => trafficPlan.reset())),
      R(`btnSettings`).addEventListener(`click`, () => this.open()),
      R(`btnCloseSettings`).addEventListener(`click`, () => this.close()),
      this.backdrop.addEventListener(`click`, () => this.close()),
      document.addEventListener(`keydown`, (e) => {
        e.key === `Escape` && !this.sheet.hidden && this.menu.back();
      });
    for (let e of document.querySelectorAll(`[data-theme-opt]`))
      e.addEventListener(`click`, () => this.set(`theme`, e.dataset.themeOpt));
    for (let e of document.querySelectorAll(`[data-layout-opt]`))
      e.addEventListener(`click`, () => this.set(`layout`, e.dataset.layoutOpt));
    for (let e of document.querySelectorAll(`[data-noise-opt]`))
      e.addEventListener(`click`, () => this.set(`noise`, e.dataset.noiseOpt));
    for (let e of document.querySelectorAll(`[data-quality-opt]`))
      e.addEventListener(`click`, () => this.setQuality(e.dataset.qualityOpt));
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
    R(`optTracks`).addEventListener(`change`, (e) => this.set(`tracks`, e.target.checked)),
      R("optHdLanePaint").addEventListener("change", e => this.set("hdLanePaint", e.target.checked)),
      R(`optStationary`).addEventListener(`change`, (e) =>
        this.set(`showStationary`, e.target.checked),
      ),
      R('optAutomaticCamera').addEventListener('change', event => this.set('automaticCamera', event.target.checked)),
      R(`optCentre`).addEventListener(`change`, (e) => this.set(`centreLine`, e.target.checked)),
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
      this.menu.show(),
      this.preview.sync();
  }
  close() {
    this.menu.reset();
    (this.sheet.hidden = !0), (this.backdrop.hidden = !0), R(`btnSettings`).focus();
  }
  set(e, t) {
    (this.s[e] = t),
      Ae(e, t),
      this.h.onChange(e, t),
      this.refresh(),
      e === `egoColor` && this.preview.sync();
  }
  setQuality(e) {
    let t = d.QUALITY.levels[e];
    if (t) {
      for (let [e, n] of [
        [`glass`, t.glass],
        [`refract`, t.refract],
        [`roadFlow`, t.roadFlow],
      ])
          this.s[e] !== n &&
          ((this.s[e] = n), Ae(e, n), this.h.onChange(e, n));
      this.set(`quality`, e);
    }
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
    for (let t of document.querySelectorAll(`[data-quality-opt]`))
      t.setAttribute(`aria-checked`, String(t.dataset.qualityOpt === e.quality));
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
    (R(`optTracks`).checked = !!e.tracks),
      (R("optHdLanePaint").checked = e.hdLanePaint === true),
      (R(`optStationary`).checked = !!e.showStationary),
      (R('optAutomaticCamera').checked = e.automaticCamera !== false),
      (R(`optCentre`).checked = e.centreLine !== !1),
      (R(`optDebug`).checked = !!e.debug),
      document.activeElement !== R(`optHost`) && (R(`optHost`).value = e.host || ``),
      (R(`srcLive`).hidden = this.srcKind !== `live`),
      (R(`btnFind`).hidden = !this.h.canFind?.()),
      (R(`srcReplay`).hidden = this.srcKind !== `replay`);
    const selected = key => this.sheet.querySelector(`[data-${key}][aria-checked="true"]`)?.textContent || "";
    this.menu.refresh(selected("src-opt"), "싼타페 TM", selected("noise-opt"));
  }
  setRecording(e, t, n = !1) {
    let r = R(`btnRec`);
    (r.textContent = e ? `녹화 중지 · 파일 저장` : `녹화 시작`),
      r.classList.toggle(`rec-on`, e),
      (R(`recInfo`).textContent = t || ``),
      (R(`btnRecSave`).hidden = e || !n);
    this.menu.updateSource();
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
      // What an older comma may refuse: 0 asks for everything, 1 leaves out the raw radar
      // points, 2 all optional services.
      (this.drop = 0),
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
      (this.problem = ``),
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
        return { state: `connecting`, idle: this.quiet, problem: this.problem, text: `comma · ${e} · 연결 중` };
      case `waiting`:
        return {
          state: `waiting`,
          idle: this.quiet,
          problem: this.problem,
          text: this.problem
            ? `comma · ${e} · ${this.problem}`
            : `comma · ${e} · 연결 대기 중 (${Math.ceil(this.nextIn / 1e3)}초 후 재시도)`,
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
    return [...d.SERVICES, ...this.optional(this.drop)];
  }
  optional(drop) {
    return [...(drop < 2 ? d.OPTIONAL_SERVICES : []), ...(drop < 1 && this.tracks ? [d.TRACK_SERVICE] : [])];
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
  socket(services = this.services()) {
    return openState(this.host, this.port, services);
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
      t = this.socket();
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
          (this.problem = ``),
          (this.lastMsg = performance.now());
      }),
      this.wire(t);
  }
  wire(e) {
    (e.onmessage = (e) => this.onMessage(e)),
      (e.onerror = () => {}),
      (e.onclose = (event) => {
        this.problem = connectionProblem(event?.reason || ``);
        this.state !== `open` &&
          !this.gotData &&
          (this.drop = (this.drop + 1) % 3);
        let t = this.gotData;
        this.state === `connecting` && (this.quiet = !1),
          this.detach(e),
          this.stopped ||
            this.rescue.active ||
            (t && !this.rescue.failed ? this.startRescue() : this.scheduleReconnect());
      });
  }
  onMessage(e, frames) {
    let t = performance.now();
    if (typeof e.data == `string`) {
      try {
        this.hello = JSON.parse(e.data);
      } catch {}
      return;
    }
    const n = frames ?? this.decodeLive(e.data);
    if (!n?.length) return;
    this.lastMsg = t;
    (this.gotData = !0),
      (this.quiet = !1),
      (this.rescue.active || this.rescue.failed) && this.endRescue();
    this.state !== `live` &&
      ((this.state = `live`),
      (this.attempt = 0),
      this.drop && !this.optionalProbed && this.probeOptional());
    let r = (t - this.t0) / 1e3;
    for (let e of n) this.bus.push({ t: r, service: e.service, decoded: e.decoded }, t);
  }
  // A greeting or a broken packet is not evidence that driving data resumed.
  decodeLive(data) {
    try {
      return this.decoder.decodeFrames(data);
    } catch (error) {
      if (++this.decodeErrors < 5) console.warn("[live] decode error", error);
    }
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
      r = this.socket();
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
        const frames = this.decodeLive(e.data);
        if (!frames?.length) return;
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
          this.onMessage(e, frames);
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
  // Once live, find out what this comma does offer without touching the running connection.
  probeOptional(level = 0) {
    this.optionalProbed = !0;
    let e;
    try {
      e = this.socket(this.optional(level));
    } catch {
      return;
    }
    let t = (t) => {
      e.onopen = e.onclose = e.onerror = null;
      try {
        e.close();
      } catch {}
      if (!t) {
        if (!this.stopped && this.drop > level + 1) this.probeOptional(level + 1);
        return;
      }
      !this.stopped &&
        this.drop > level &&
        ((this.drop = level), this.ws && ((this.attempt = 0), this.dropAndReconnect(this.ws)));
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
    speedKnown: z(e.vEgo),
    speedKph: z(e.vEgo) || n > 0 ? Math.max(0, n * 3.6) : null,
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
function ft(e) {
  let t = e?.xPosLat,
    n = e?.xPosLon;
  return !z(t) || !z(n) || (Math.abs(t) < 1e-6 && Math.abs(n) < 1e-6)
    ? null
    : Math.abs(t) <= 90 && Math.abs(n) <= 180
      ? { lat: t, lon: n }
      : null;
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
    this.innovation=0;
  }
  headingError(line,key,time){
    const old=this.lines.get(key);
    if(!old || !(line?.prob>.6 && time>old.t && time-old.t<160))return 0;
    const lo=this.jumpAt,hi=lo+2,x=this.grid[lo],y=this.grid[hi];
    if(!(y>x&&line.xf[0]<=x&&line.xf.at(-1)>=y&&old.seen[lo]===old.t&&old.seen[hi]===old.t))return 0;
    const delta=Dt(line.xf,line.yl,y,0).v-Dt(line.xf,line.yl,x,0).v;
    return Math.atan2(delta,y-x)-Math.atan2(old.y[hi]-old.y[lo],y-x);
  }
  push(e, t) {
    const change=bendInnovation(this.headingError(e?.lanes?.[1],"lane1",t),
      this.headingError(e?.lanes?.[2],"lane2",t));
    this.response=change*this.innovation>0?Math.min(Math.abs(change),Math.abs(this.innovation)):0;
    this.innovation=change;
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
        const fast=this.response || 0;
        (o.y[e] = n + (t.alpha+.43*fast) * i),
          (o.v[e] = (1-.78*fast)*Math.max(-r.maxRateMps, Math.min(r.maxRateMps, o.v[e] + (t.beta * i) / l))),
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
      (this.contextView = {range:0,bend:0}),
      (this.insideView = 0),
      (this.lookX = 0),
      (this.lookTarget = new W(0, 0, -n.lookAhead)),
      (this.tmp = new W()),
      (this.egoPoint = new W()),
      (this.egoPixel = { x: 0, y: 0 }),
      (this.lift = 0),
      (this.liftGoal = 0),
      (this.rise = 0),
      (this.riseGoal = 0),
      (this.driveShare = 0),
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
    let a = new bl(900, 900, 1, 300);
    a.rotateX(-Math.PI / 2),
      (this.groundMat = new Vo({ color: 1118481 })),
      (this.ground = new $o(a, this.groundMat)),
      (this.terrainLift = { value: 0, far:{value:0} }),
      this.ground.position.set(0, -0.02, -250),
      (this.ground.renderOrder = -10),
      this.scene.add(this.ground),
      (this.backdrop = new Backdrop(this.sky.material, this.groundMat)),
      (this.hills = new Hills(this.scene, t)),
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
  setTheme(e, look = e) {
    let t = new J(look.sky);
    this.sun.color.set(look.sun ?? "#FFFFFF");
    (this.scene.background = t), this.scene.fog.color.copy(t), this.groundMat.color.set(e.ground);
    let n = d.SKY,
      r = new J(look.skyTop || look.sky),
      i = this.sky.geometry.attributes.position,
      a = this.sky.geometry.attributes.color,
      o = new J();
    this.reflectedSky = r;
    for (let e = 0; e < i.count; e += 1) {
      let s = (Math.asin(Math.max(-1, Math.min(1, i.getY(e) / n.radiusM))) * 180) / Math.PI;
      o.copy(t).lerp(r, Math.max(0, Math.min(1, s / n.topDeg)) ** n.curve),
        a.setXYZ(e, o.r, o.g, o.b);
    }
    (a.needsUpdate = !0), this.hemi.groundColor.set(e.ground), this.hills?.setTheme({ ...look, ground: e.ground }), this.backdrop?.setHaze(farHaze({ ...look, ground: e.ground }), farHaze({ ...look, ground: e.paving }), e.paving);
    let s = e === d.THEMES.light;
    (this.hemi.intensity = s ? 0.45 : 0.35), (this.scene.environmentIntensity = s ? 0.36 : 0.3);
  }
  resize() {
    let e = Math.max(1, this.container.clientWidth),
      t = Math.max(1, this.container.clientHeight);
    (this.maxDpr = Math.min(window.devicePixelRatio || 1, this.dprLimit)),
      (this.dpr = Math.min(this.dpr, this.maxDpr)),
      fitDrawingBuffer(this,e,t,this.dpr),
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
      n = wm(e, t, this.lift, this.rise),
      view = driveFrame(e, t, this.driveShare);
    n.shiftY -= view.rise;
    // Zoom leaves the field of view, which the chase camera steers by, as it was.
    (this.baseZoom = view.zoom),
      (this.camera.zoom = view.zoom/(1+(this.contextView?.spread||0))),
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
      fitDrawingBuffer(this,this.width,this.height,e);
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
      a = -t * r.followLateral * 0.5,
      o = -pathAim(n,this.contextView.arc) * r.followLateral;
    (this.camX = followView(this.camX,a,e,r.smoothing,2)),
      (this.lookX = followView(this.lookX,o,e,r.smoothing,7)),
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
    const share = (1 - t.b) * (1 - Am(this.rev));
    if (share !== this.driveShare) (this.driveShare = share), this.frame();
    this.driveOrbit.apply(t, e, this.camera.fov);
    if (!this.parked && !this.reverse && this.contextView) {
      const amount=(1-t.b)*(1-this.insideView);
      const k=(this.contextView.range+(this.contextView.width||0)+(this.contextView.clearance||0))*amount;
      // Dolly around the same bumper pivot without sliding the ego across the screen.
      const dx=(t.px-e.camX)*k, dy=(t.py-.72)*k, dz=(t.pz-e.centerZ)*k;
      t.px+=dx; t.py+=dy; t.pz+=dz;
      t.tx+=dx-(this.contextView.bend+(this.contextView.glance||0))*amount; t.ty+=dy; t.tz+=dz;
    }
    if (this.insideView > .001 && !this.reverse && !this.parked) {
      const share = this.insideView * (1-t.b);
      const distance = Math.max(1, t.pz - e.centerZ);
      const drop = Math.max(0,t.py-3.55) * share;
      // Lower the camera and keep the ego at the same screen height.
      const angle = Math.atan2(t.py-.72,distance) - Math.atan2(t.py-.72-drop,distance);
      const reach = Math.max(1,t.pz-t.tz);
      const tilt = Math.atan2(t.py-t.ty,reach);
      t.py -= drop;
      t.ty = t.py - reach*Math.tan(tilt-angle);
    }
    if (!this.parked && !this.reverse && this.contextView) {
      const reach=Math.max(1,t.pz-t.tz);
      const pitch=(this.contextView.pitch||0)*(1-t.b);
      if (pitch) t.ty=t.py-reach*Math.tan(Math.atan2(t.py-t.ty,reach)+pitch);
    }
    if (!this.parked && !this.reverse && this.driveOrbit.automatic && !this.driveOrbit.touching)
      {
        const weight=share*(1-this.insideView);
        liftEye(t,e.centerZ,(this.contextView.lift||0)*weight);
        orbitRoad(t,e.centerZ,((this.contextView.arc||0)+.165*(this.contextView.corner||0))*weight);
      }
    this.rev > 0 && Mm(t, jm(e, this.revPose), Am(this.rev)),
      this.camera.position.set(t.px, t.py, t.pz),
      this.lookTarget.set(t.tx, t.ty, t.tz),
      this.camera.lookAt(this.lookTarget),
      this.fill && (this.fill.intensity = d.SHOWCASE.fillLight * t.b);
  }
  render() {
    const before = this.renderer.info.render.frame;
    this.beforePicture?.();
    bendScene(this.scene, this.terrainLift);
    this.renderer.render(this.scene, this.camera);
    return this.renderer.info.render.frame !== before;
  }
  project(e, t = { x: 0, y: 0 }) {
    this.tmp.copy(e);
    this.tmp.y += roadLift(-e.z, this.terrainLift.value, this.terrainLift.far.value);
    let n = this.tmp.project(this.camera);
    return n.z > 1 || n.z < -1
      ? null
      : ((t.x = (n.x * 0.5 + 0.5) * this.width), (t.y = (-n.y * 0.5 + 0.5) * this.height), t);
  }
  // The highest pixel of the own car: its bonnet or its roof.
  egoTop({ length, height }) {
    let top = this.height;
    for (const [y, z] of [[height * 0.62, 0.2], [height, length * 0.42]]) {
      const at = this.project(this.egoPoint.set(0, y, z), this.egoPixel);
      if (at) top = Math.min(top, at.y);
    }
    return top;
  }
  get info() {
    return this.renderer.info.render;
  }
};
function Rm() {
  return { ink: [], on: [!1, !1, !1, !1], level: [0, 0, 0, 0], ready: !1 };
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
  // Cover the bottom ray of tall screens even at the low tunnel viewpoint.
  for (let t = -d.LANE_BEHIND_M - 10; t < -14; t += 3) e.push(t);
  for (let t = -14; t < 30; t += 1) e.push(t);
  for (let t = 30; t < 80; t += 2) e.push(t);
  for (let t = 80; t <= d.MAX_RANGE_M; t += 4) e.push(t);
  return e;
})();
var qm = Z.length;
function Jm(e, t = Z, n = null) {
  return sampleRibbon(e, t, n);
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
const ribbonFade = Z.map(Xm);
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
      (this.mesh.frustumCulled = !1);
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
    // Same road-to-scene axes as Xe, directly into the GPU buffer.
    (this.pos[e * 3] = -n),
      (this.pos[e * 3 + 1] = r),
      (this.pos[e * 3 + 2] = -t),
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
      (this.openings = [new Float32Array(Z.length),new Float32Array(Z.length)]),
      (this.shoulders = [new Float32Array(Z.length),new Float32Array(Z.length)]),
      (this.rsLanes = [0, 1, 2, 3].map(() => Jm(null))),
      (this.laneGate = Rm()),
      (this.laneCount = 0),
      (this.rsEdges = [0, 1].map(() => Jm(null))),
      (this.rsL = Jm(null)),
      (this.rsR = Jm(null)),
      (this.busTint = new J(0x2193e8)), (this.busMix = new J()),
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
      (this.nearProfile = new GradeWindow()),
      (this.farProfile = new GradeWindow()),
      (this.grade = { value: 0 }),
      (this.grainState = Hm()),
      (this.grain = { value: new W(this.grainState.len[0], this.grainState.len[1], 0) }),
      (this.wet = { value: 0 }),
      (this.wetSky = { value: new J() }),
      (this.tunnelShade = { value: 0 }),
      (this.portals = { value: new W(0,0,0) }),
      (this.flowOn = !0),
      (this.flowTheme = [0, 0, 0]),
      (this.surfaceMat.onBeforeCompile = (e) => {
        let t = d.ROAD_FLOW;
        (e.uniforms.uFlow = this.flow),
          (e.uniforms.uFlowAmp = this.flowAmp),
          (e.uniforms.uGrade = this.grade),
          (e.uniforms.uGrain = this.grain),
          (e.uniforms.uWet = this.wet),
          (e.uniforms.tunnelShade = this.tunnelShade),
          (e.uniforms.portals = this.portals),
          (e.uniforms.uWetSky = this.wetSky),
          Object.assign(e.uniforms, { roadGrid: { value: gridTexture() }, ownLamp: ty.backdrop.ground.ownLamp, groundHaze: ty.backdrop.ground.groundHaze }),
          (e.vertexShader = e.vertexShader
            .replace(
              `#include <common>`,
              `#include <common>
attribute vec2 trackCoord; varying vec2 wearAt; varying vec2 vFlow; varying float railY, roadSide;`,
            )
            .replace(
              `#include <begin_vertex>`,
              `#include <begin_vertex>
wearAt=trackCoord; vFlow = vec2(-position.z, -position.x); railY=position.y; roadSide=(gl_VertexID % 2 == 0) ? -1. : 1.;`,
            )),
          (e.fragmentShader = e.fragmentShader
            .replace(
              `#include <common>`,
              [
                `#include <common>`,
                `varying vec2 wearAt; varying vec2 vFlow; varying float railY, roadSide;`,
                `uniform vec4 uFlow;`,
                `uniform vec3 uFlowAmp;`,
                `uniform vec3 uGrain;`,
                `uniform float uWet, tunnelShade;`,
                `uniform float uGrade; uniform vec3 uWetSky, groundHaze, portals;`,
                headLight,
                `uniform sampler2D roadGrid;`,
                `float gridNoise(vec2 p) { vec2 i = floor(p), u = fract(p); return texture2D(roadGrid, (i + u * u * (3.0 - 2.0 * u) + .5) / 256.0).r; }`,
              ].join(`
`),
            )
            .replace(
              `#include <color_fragment>`,
              [
                `#include <color_fragment>`,
                `vec3 flowBase = diffuseColor.rgb;`,
                `float flowA = 0., flowB = 0., grain = 0., flowNear = 0.;`,
                `if (uWet != 0. || any(notEqual(uFlowAmp, vec3(0.)))) {`,
                `flowA = gridNoise(vec2(vFlow.x / ${t.cellsM[0].toFixed(1)} + uFlow.x, vFlow.y / ${t.laneM.toFixed(1)}));`,
                `flowB = gridNoise(vec2(vFlow.x / ${t.cellsM[1].toFixed(1)} + uFlow.y, vFlow.y / ${(t.laneM * 1.8).toFixed(1)} + 11.0));`,
                `flowNear = 1.0 - smoothstep(${t.fadeFromM.toFixed(1)}, ${t.fadeToM.toFixed(1)}, vFlow.x);`,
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
                `grain = (gridNoise(grainP) - 0.5) * 0.6 * grainFadeP + (gridNoise(grainQ) - 0.5) * 0.4 * grainFadeQ;`,
                `}`,
                `float relief = smoothstep(6.,36.,vFlow.x)*(1.-smoothstep(42.,85.,vFlow.x));
                float shoulder = smoothstep(.84,.99,abs(roadSide));
                // Worn aggregate exposes less grain and reflects more sky when wet.
                // Use the road's two travelling noise fields so the finish never follows steering.
                float polish = smoothstep(.34,.83,.67*flowB+.33*flowA)*flowNear*(1.-shoulder);
                float aggregate = grain * (3.05 + shoulder*1.2 - .92*polish);
                // Broad bands in road-local coordinates: the texture stays
                // parallel to the bend rather than to the screen.
                float wheelBand=abs(fract(roadSide*1.5+.5)-.5);
                float trackClarity=1.-smoothstep(.015,.072,fwidth(roadSide));
                float measuredWear=smoothstep(.75,1.,wearAt.y)*(1.-smoothstep(1.25,1.68,abs(wearAt.x)));
                wheelBand=mix(wheelBand,abs(wearAt.x)*.30,measuredWear);
                float wheelWear=(1.-smoothstep(.034,.19,abs(wheelBand-.24)))
                  *trackClarity*flowNear*(1.-shoulder)*smoothstep(.0,.045,uFlowAmp.x);
                aggregate*=1.-.34*wheelWear;
                diffuseColor.rgb*=1.-wheelWear*(.043+.09*uWet)*(.82+.3*flowA);
                diffuseColor.rgb *= 1. - .065*polish;
                float patches = smoothstep(.42,.72,flowA*.7 + flowB*.3);
                diffuseColor.rgb *= 1.+uFlowAmp.x*flowNear*(patches*.48 - shoulder*.92);
                diffuseColor.rgb *= 1. + uFlowAmp.z * aggregate + .125*uGrade*relief;`,
                `diffuseColor.rgb *= 1.0 + 0.34 * smoothstep(6.0, 70.0, vFlow.x);`,
                // A wet road is darker and, seen at a flat angle, has the sky in it.
                `float tunnel = portals.z * smoothstep(-3.,7.,vFlow.x-portals.x) * smoothstep(-3.,14.,portals.y-vFlow.x);
                float ripple = clamp(.77 + .42 * flowA + grain*.55, .48, 1.24);
                float puddle = clamp(ripple * (.91 - .18 * flowB + .24*polish),.32,1.);`,
                `diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - .3 * uWet), uWetSky, (1.-tunnel) * uWet * puddle * (.14 + .42 * smoothstep(4.0, 55.0, vFlow.x) + .068*wheelWear*flowB));`,
                `float footprint = mix(abs(vFlow.y),abs(wearAt.x),measuredWear);
                float lampWidth=1.03+.45*smoothstep(8.,28.,vFlow.x);
                float shine = (1.-smoothstep(.2,lampWidth,abs(footprint-1.1)))*smoothstep(1.,11.,vFlow.x)*(1.-smoothstep(18.,42.,vFlow.x));`,
                `diffuseColor.rgb += vec3(.034,.032,.029)*uWet*ownLamp*shine*puddle*(.77+.32*flowB+.18*wheelWear*polish)*(1.-.54*shoulder);`,
                `#ifdef USE_COLOR_ALPHA`,
                `diffuseColor.rgb = mix(flowBase, diffuseColor.rgb, vColor.a);`,
                `#endif`,
                `// Use travelled distance so concrete joints stay fixed as the car passes.
                float panel=abs(fract(vFlow.x/4.+3.*uFlow.z)-.5)*4.;
                float px=max(.01,fwidth(vFlow.x));
                float joint=(1.-smoothstep(.018,.025+px,panel))*(1.-smoothstep(.10,.65,px));
                float capLine=1.-smoothstep(.014,.026+fwidth(railY),abs(railY-.59));
                diffuseColor.rgb *= 1.-smoothstep(.19,.34,railY)*(.22*joint+.16*capLine);
                // Recessed panel foot and reflective top edge on high parapets.
                float railFace=smoothstep(.28,.43,railY);
                float ribShade=1.-smoothstep(.03,.24+px,panel);
                float topEdge=1.-smoothstep(.014,.035+fwidth(railY),abs(railY-.69));
                diffuseColor.rgb *= 1.+railFace*(.135*topEdge-.12*ribShade*(1.-smoothstep(.1,.55,px)));
                float lampD=abs(fract((vFlow.x-portals.x)/9.)-.5);
                float pool=(1.-smoothstep(.0,.48,lampD))*(1.-smoothstep(.8,3.,fwidth(vFlow.x)));
                float sides=smoothstep(1.5,5.,abs(vFlow.y));
                // Twin diffuse reflections locked to the lining's nine-metre light spacing.
                float streak=1.-smoothstep(.12,1.42,abs(abs(vFlow.y)-2.25));
                float gloss=streak*streak*(.28+.72*pool)*(1.-smoothstep(.5,2.,px));
                float mouthDist=min(vFlow.x-portals.x,portals.y-vFlow.x);
                float mouthLight=portals.z*smoothstep(-1.,3.,mouthDist)*(1.-smoothstep(3.,15.,mouthDist));
                vec3 liningLight=mouthLight*uWetSky*.038+tunnel*(vec3(.021,.019,.014)*pool*(.35+sides)
                    +vec3(.019,.018,.015)*gloss*(.58+.85*uWet)*puddle);
                diffuseColor.rgb = headLight(diffuseColor.rgb * (1.0-.42*tunnel-.08*tunnelShade)+liningLight, vFlow);`,
              ].join(`
`),
            )
            .replace(`#include <fog_fragment>`, roadHaze));
      }),
      (this.surface = new Zm(7, this.surfaceMat)),
      (this.trackCoord = new qa(new Float32Array(this.surface.pos.length/3*2),2).setUsage(wr)),
      this.surface.geometry.setAttribute("trackCoord",this.trackCoord),
      (this.surface.mesh.renderOrder = -5),
      e.scene.add(this.surface.mesh),
      (this.lineMat = new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2, forceSinglePass: !0 })),
      (this.lineMat.onBeforeCompile = shader => markingWear(shader, this.flow, this.flowAmp, gridTexture(), ty.backdrop.ground.ownLamp, this.wet)),
      (this.lines = new Zm(6, this.lineMat)),
      (this.lines.mesh.renderOrder = 1),
      e.scene.add(this.lines.mesh),
      (this.kerbColor = new J()),
      (this.vergeColor = new J()),
      (this.kerbStep = new J()),
      (this.kerbTop = new J()),
      (this.railTop = new J()),
      (this.bridgeAmount = 0),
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
        this.widthMemory=null,
        this.shoulders.forEach(row=>row.fill(NaN)),
        this.laneGate.on.fill(false),
        this.laneGate.ink.length=0,
        this.laneGate.level.fill(0),
        (this.laneGate.ready = !1),
        this.centre.t > 0 && (this.centre = Wm()),
        (this.bounds = null);
      return;
    }
    let n = d.LANE_WIDTH_M / 2,
      r = zm(e, this.laneGate, t);
    this.laneCount = Bm(this.laneGate);
    sampleOpenings(Z,this.openings,this.mouths);
    const junction=this.crossOpening || this.branchOpening;
    if(junction && Ny==="live")for(let side=0;side<2;side++){
      const row=this.openings[side];
      for(let k=0;k<row.length;k++)row[k]=cornerOpening(junction,side,Z[k],row[k]);
    }
    const splits=junction ? divergingMask(this.busGuide,roadLaneStatus.held,roadLaneStatus.result) : 0;
    this.turnMask=this.crossOpening ? splits : branchDivider(this.branchOpening,
      this.busGuide?.arrows,roadLaneStatus.held?.position,splits);
    const frameDt=t;
    const measured = this.laneGate.on.map((on, index) => on && observation?.lanes[index]?.prob >= 0.5);
    this.tracksKnown=this.coast && measured[1] && measured[2] && r[1]>.1 && r[2]>.1 &&
      e.lanes[1]?.xf.length>1 && e.lanes[2]?.xf.length>1;
    let i = Km(this.centre, observation, measured, this.traffic, t, this.centreOn);
    for (let t = 0; t < 4; t += 1) {
      let a = e.lanes[t];
      if (!a || a.xf.length < 2 || r[t] <= 0.01) {
        this.lines.hide(t);
        continue;
      }
      const opacity=Ny==="live" ? lineOpacity(this.laneGate.ink,t,
        laneDisplay.stability.lines[t]?.until,laneDisplay.drawAt,frameDt) : 1;
      let o = Jm(a, Z, this.rsLanes[t]),
        s = (t === 1 || t === 2 ? 1 : 0.81) * r[t] * opacity * (0.48 + 0.52 * a.prob),
        c =
          i[t] > 0.002
            ? this.lineColor.copy(this.laneColor).lerp(this.centreColor, i[t])
            : this.laneColor;
      const lineHalf=n*(1+(this.divider===true ? .35:0)*i[t]);
      const blue = this.busGuide && measured[t] && i[t]<.01 && a.prob>=.72 &&
        busDivider(this.busGuide,roadLaneStatus.held,roadLaneStatus.result,t);
      const margin=blue?lineHalf*1.18:lineHalf;
      this.lines.setRibbon(t, o, margin, margin, c, (e,x) => s * ribbonFade[e]*endPaint(x,Z[o.count-1])*junctionFade(this.crossOpening,this.turnMask,t,x,a.prob)*sideStreetFade(this.branchOpening,t,x,a.prob)*turnPaint(junction,this.turnMask,t,x,a.prob),
        blue ? (_,x)=>this.busMix.copy(c).lerp(this.busTint,.84*(1-Ym(16,32,x))) : null);
    }
    const widthPath=this.coast && e.path?.xf.length>1 ? (this.widthPath=Jm(e.path,Z,this.widthPath)) : null;
    let a = 0,
      o = d.EDGE_WIDTH_M / 2;
    for (let t = 0; t < 2; t += 1) {
      let n = e.edges[t];
      if (!n || n.xf.length < 2 || !(n.std < 2.5)) {
        if(this.widthMemory?.[t]?.relative)this.widthMemory[t].relative.fill(0);
        regainEdge(this.widthMemory?.[t],null,widthPath,t===0?1:-1,frameDt);
        this.shoulders[t].fill(NaN);
        this.lines.hide(4 + t);
        continue;
      }
      a += 1;
      let r = Jm(n, Z, this.rsEdges[t]),
        i = 0.9 * Math.max(0.3, Math.min(1, (2.5 - n.std) / 1.8));
      const anchor=t+1;
      settleEdge(r, Ny==="live" && measured[anchor] && e.lanes[anchor]?.xf.length>1 &&
        e.lanes[anchor].prob>=.5 ? this.rsLanes[anchor] : null,
        this.shoulders[t],frameDt,t===0?1:-1);
      if(Ny==="live")advanceWidth(this.widthMemory?.[t]?.relative,Z,
        junction ? NaN : this.edgeSpeed,frameDt);
      settleWidth(this.widthMemory?.[t],r,widthPath,t===0?1:-1,n.std,frameDt);
      regainEdge(this.widthMemory?.[t],r,widthPath,t===0?1:-1,frameDt);
      this.lines.setRibbon(4 + t, r, o, o, this.edgeColor, (e, x) => i * ribbonFade[e] * endPaint(x,Z[r.count-1]) * (1 - 0.8 * this.openings[t][e]));
    }
    (this.edgeCount = a), this.lines.commit(), this.updateKerbs(e);
    let s = this.boundary(e, `left`),
      c = this.boundary(e, `right`);
    if (widthPath) {
      const path=widthPath;
      const widths = this.widthMemory ??= [{},{}];
      coastWidth(widths[0],this.assumed.left?null:s,s,path,1,t);
      coastWidth(widths[1],this.assumed.right?null:c,c,path,-1,t);
    } else this.widthMemory=null;
    if (((this.bounds = s && c ? { left: s, right: c } : null), s && c)) {
      let e = this.rsL;
      for (let t = 0; t < Z.length; t += 1)
        (e.valid[t] = s.valid[t] && c.valid[t] ? 1 : 0),
          (e.yl[t] = (s.yl[t] + c.yl[t]) / 2),
          (e.zu[t] = Math.min(s.zu[t], c.zu[t]) - d.GROUND_LIFT_M);
      this.surfaceColor.copy(this.groundColor).lerp(this.roadColor, this.level).multiplyScalar(1+.08*this.bridgeAmount*(1-Math.min(1,(this.bridgeStart||0)/12))),
        this.surfaceStrip(e, s, c),
        this.surface.commit(),
        this.level <= 0.01 && (this.surface.mesh.visible = !1);
    } else this.surface.mesh.visible = !1;
  }
  updateKerbs(e) {
    const span = this.bridgeSpan || 0;
    const cap = this.railTop.copy(this.kerbColor).multiplyScalar(1.55);
    let t = d.KERB,
      n = this.surface,
      r = this.level,
      i = t.heightM * r,
      a = d.EDGE_WIDTH_M / 2,
      width = t.vergeM,
      s = this.kerbStep.copy(this.groundColor).lerp(this.kerbColor, r),
      c = this.kerbTop.copy(this.groundColor).lerp(this.vergeColor, r),
      l = qm * 2;
    for (let t = 0; t < 2; t += 1) {
      let u = e.edges[t],
        confidence = edgeRelief(u?.std),
        d = this.kerbsOn && r > 0.01 && confidence > 0 && u.xf.length > 1,
        top = i * confidence,
        o = a + width * confidence,
        f = this.rsEdges[t],
        p = t === 0 ? 1 : -1,
        m = -1;
      if (d) for (let e = 0; e < qm; e += 1) f.valid[e] && (m = e);
      let h = (1 + t * 3) * l;
      const side = t, shut = top, stone = this.kerbOpen ??= new J(), plain = s, upper = c;
      for (let e = 0; e < qm; e += 1) {
        // A street or a ramp joins here: asphalt instead of a kerb.
        const distance = Z[Math.min(e,m)];
        const rail = m<1 ? 0 : this.bridgeAmount * parapet(span,distance,confidence) *
          (this.bridgeStart>0 ? Ym(-1,5,distance-this.bridgeStart) : 1);
        const open = m < 1 ? 0 : this.openings[side][Math.min(e,m)], top = (shut + .63*rail) * (1 - open);
        const s = open ? stone.copy(plain).lerp(this.roadColor, open) : plain;
        const lining = m<1 ? 0 : enclosedVerge(this.portals.value,distance);
        const c = open || rail || lining ? (this.vergeOpen ??= new J()).copy(upper)
          .lerp(this.kerbColor,lining).lerp(cap,rail).lerp(this.roadColor,open) : upper;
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
          lipWidth = o + (a + .32 - o)*rail,
          T = Z[d] + x * lipWidth,
          E = f.yl[d] + S * lipWidth;
        n.writeVert(t, C, w, 0, s, open),
          n.writeVert(t + 1, C, w, top, c, open),
          n.writeVert(r, C, w, top, c, open),
          n.writeVert(r + 1, T, E, top, c, open),
          n.writeVert(u, T, E, top, c, open),
          n.writeVert(u + 1, T, E, 0, s, open);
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
      return this.rsEdges[t==="left"?0:1];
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
    const left=this.rsLanes[1], right=this.rsLanes[2];
    this.trackCoord.clearUpdateRanges();
    this.trackCoord.addUpdateRange(0,Z.length*4);
    this.trackCoord.needsUpdate=true;
    for (let e = 0; e < Z.length; e += 1) {
      let a = Math.min(e, Math.max(0, i)),
        o = Z[a];
      wearSection(this.trackCoord,e*2,left.yl[a],right.yl[a],t.yl[a],n.yl[a],
        this.tracksKnown && left.valid[a] && right.valid[a]);
      r.writeVert(e * 2, o, t.yl[a], 0, this.surfaceColor, 1),
        r.writeVert(e * 2 + 1, o, n.yl[a], 0, this.surfaceColor, 1);
    }
  }
};
var $m = class {
  constructor(e, t, n) {
    (this.mat = new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2, forceSinglePass: !0 })),
      (this.ribbon = new Zm(d.PATH.band.length - 1, this.mat)),
      (this.ribbon.mesh.renderOrder = 2),
      e.scene.add(this.ribbon.mesh),
      (this.arrows = new PathArrows(e.scene, Xe, () => new W())),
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
    (this.shown = e), (this.mat.opacity = e), (this.ribbon.mesh.visible = e > 0.01);
  }
  setEngaged(e) {
    this.engaged = !!e;
  }
  update(e, t, n = 1 / 60, r = 0, stop = Infinity) {
    let i = d.PATH;
    this.level += (+!!this.engaged - this.level) * (1 - Math.exp(-Math.min(n, 0.1) / i.easeS));
    let a = i.band,
      o = a.length - 1,
      s = Z.length;
    if (!e || e.xf.length < 2) {
      for (let e = 0; e < o; e += 1) this.ribbon.hide(e);
      this.ribbon.commit(), (this.length = 0), this.arrows.update(null, 0, 0, n);
      return;
    }
    let c = Jm(e, Z, this.rs),
      l = e.xf[e.xf.length - 1],
      u = Math.min(l, 110, stop);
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
        let t = 0.9 * (1 - Math.min(1, (e - f) / m)) ** 0.55 + 0.08,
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
    this.arrows.update(x > 0 ? (at) => Mt(e, at) : null, Math.min(u,e.xf.at(-1)),
      h * (this.shown ?? 1), Math.min(n, 0.1), ty.contextView.corner||0);
  }
};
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
// Sky in the paint and glass of the cars around, one colour for all of them.
const paintSky = { value: new J() };
const sunOffset={value:new W()},dayLight={};
function gg(e, finish = "") {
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
        finish && carFinish(e, finish, paintSky),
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
    (e.customProgramCacheKey = () => `instance-opacity` + finish),
    e
  );
}
function _g(e, { instanced: t = !1 } = {}) {
  t && paintSky.value.set(e.skyTop);
  let n = t,
    r = (e, finish) => (t ? gg(e, finish) : e);
  return {
    Body: r(
      new Pl({
        color: 16777215,
        roughness: t ? 0.3 : 0.38,
        metalness: t ? 0.22 : 0.08,
        envMapIntensity: 1.15,
        transparent: n,
      }),
      "paint",
    ),
    Glass: r(
      new Pl({
        color: e.carGlass,
        roughness: 0.06,
        metalness: 0,
        envMapIntensity: 1.6,
        transparent: n,
      }),
      "glass",
    ),
    Taillight: r(
      new Pl({
        color: e.carTail,
        emissive: e.carTail,
        emissiveIntensity: 0.6,
        roughness: 0.35,
        transparent: n,
      }),
      "lens",
    ),
    Tire: r(new Pl({ color: e.carTire, roughness: 0.92, envMapIntensity: 0.4, transparent: n }), "rubber"),
    Trim: r(new Pl({ color: e.carTrim, roughness: 0.7, envMapIntensity: 0.5, transparent: n })),
    Rim: r(
      new Pl({
        color: e.carRim,
        // Softer highlights keep the spinning spokes readable at low frame rates.
        roughness: t ? .5 : .41,
        metalness: t ? .72 : .78,
        envMapIntensity: t ? 1.14 : 1,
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
  paintSky.value.set(t.skyTop);
  e.Glass.color.set(t.carGlass),
    e.Taillight.color.set(t.carTail),
    e.Taillight.emissive.set(t.carTail),
    e.Tire.color.set(t.carTire),
    e.Trim.color.set(t.carTrim),
    e.Rim.color.set(t.carRim);
}
function santaFeMaterials(theme, exterior=false) {
  const materials=_g(theme);
  if(exterior){
    // Preserve the actual panel seams and grille instead of drawing the
    // original low-poly model's painted details over the new geometry.
    const metal=(color,metalness,roughness)=>new Pl({color,metalness,roughness});
    Object.assign(materials,{
      Chrome:metal(0xe1e6eb,.68,.23), Silver:metal(0xb2bac1,.46,.30),
      Dark:metal(0x15181c,.18,.33), Grille:metal(0x373e46,.43,.31),
      Plate:metal(0xbac2c9,.08,.49), Reflector:metal(0x831422,.19,.25),
      Disc:metal(0x71777b,.4,.53), WheelBlack:metal(0x24262a,.48,.32),
      Lens:metal(0x47515a,.16,.15),
      Glass:metal(0x253340,.21,.16)
    });
    Object.assign(materials.Lens,{transparent:true,opacity:.23,depthWrite:false});
    Object.assign(materials.Body,{metalness:.37,roughness:.30,envMapIntensity:1.24});
    materials.Glass.envMapIntensity=.82;
    materials.Glass.name="Window";
    // A low-contrast sky reflection also works in the preview, where
    // there is no environment map. It never samples a camera frame.
    materials.Glass.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec3 tmReflection = reflect(-normalize(vViewPosition), normal);
        float tmSky = smoothstep(-.18, .88, tmReflection.y);
        float tmBand = 1. - smoothstep(.04,.23,abs(tmReflection.y-.12*tmReflection.x-.48));
        totalEmissiveRadiance += vec3(.042,.057,.071)*(tmSky+.58*tmBand);`);
    };
    materials.Glass.customProgramCacheKey=()=>"tm-mobile-glass";
    materials.Trim.color.set(0x282d32);
    materials.Taillight.color.set(0x9e101a);
    materials.Taillight.emissiveIntensity=.065;
    for(const material of Object.values(materials))material.side=2;
    return materials;
  }
  materials.Grille=new Pl({color:0xFFFFFF,metalness:.38,roughness:.39});
  Object.assign(materials.Glass,{roughness:.23,metalness:.17,envMapIntensity:1.1});
  return finishSantaFe(materials);
}
var yg = null;
function bg() {
  if (yg) return yg;
  let e = document.createElement(`canvas`);
  (e.width = 64), (e.height = 128);
  let t = e.getContext(`2d`),
    n = t.createImageData(64, 128);
  for (let e = 0; e < 128; e += 1)
    for (let t = 0; t < 64; t += 1) {
      let i = ((t + 0.5) / 64) * 2 - 1,
        a = ((e + 0.5) / 128) * 2 - 1,
        o = Math.round(255 * projectedShade(i,a)),
        s = (e * 64 + t) * 4;
      (n.data[s] = o), (n.data[s + 1] = o), (n.data[s + 2] = o), (n.data[s + 3] = 255);
    }
  return t.putImageData(n, 0, 0), (yg = new ec(e)), yg;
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
function Eg(e, movingTires=false) {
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
    if ((t.name !== `Rim` && t.name !== `Trim` && !(movingTires && t.name === 'Tire')) || !e.index || !e.attributes.normal) {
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
const wheelYaw = new ui(), wheelUp = new W(0,1,0);
function Mg(e, t, n, yaw=0) {
  return (
    kg.setFromAxisAngle(Dg, e.side < 0 ? -t : t),
    e.side > 0 && kg.premultiply(Og),
    yaw && kg.premultiply(wheelYaw.setFromAxisAngle(wheelUp,yaw)),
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
// Vehicle batches reserve space for the busiest scene. Only the active
// prefix was written this frame, including four wheels per spinning car.
// A template and all its parts are created and disposed together. Parts
// have different materials but share the same transforms and opacity.
// Wheels require a distinct buffer at four instances per vehicle.
function shareMotion(parts){
  const first=parts[0];
  for(let i=1;i<parts.length;i++){
    const part=parts[i];
    part.instanceMatrix=first.instanceMatrix;
    part.geometry.setAttribute("instanceOpacity",first.geometry.attributes.instanceOpacity);
  }
}
function uploadInstances(mesh, count, owner=true) {
  mesh.count = count;
  // An empty batch costs a draw call too. Pass each one through the renderer once,
  // so that its shape is already on the GPU when it is first needed.
  if (!mesh.userData.drawn) mesh.onAfterRender = () => { mesh.userData.drawn = true; };
  mesh.visible = count > 0 || !mesh.userData.drawn;
  if (!count) return;
  if(!owner && !mesh.instanceColor)return;
  for (const attr of owner ? [mesh.instanceMatrix, mesh.geometry.attributes.instanceOpacity, mesh.instanceColor] : [mesh.instanceColor]) {
    if (!attr) continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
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
    (this.meshes = []), (this.wheelMeshes = []), (this.length = e.length), (this.width = e.width), (this.height = e.height);
    let n = this.spin ? Eg(e,true) : null;
    this.wheelbase=n ? Math.abs(n.sites[2].z-n.sites[0].z) : 0;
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
    let r = new bl(e.width + 0.7, e.length + 0.9, n?3:1, n?3:gradeSlices(e.length+.9));
    if(n) fitContact(r,n.sites,e.length,e.width);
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
    shareMotion(this.meshes);
    shareMotion(this.wheelMeshes);
    this.paintedParts=this.meshes.filter(part=>part.instanceColor);
  }
  write(e, t, n, r, i = 0, steer = 0) {
    const body=this.meshes[0];
    if(!body)return;
    body.setMatrixAt(e,t);
    body.geometry.attributes.instanceOpacity.array[e]=n;
    for(const panel of this.paintedParts)panel.setColorAt(e,r);
    if (this.wheelMeshes.length)
      for (let r = 0; r < 4; r += 1) {
        this.wWorld.multiplyMatrices(t, Mg(this.sites[r], i, this.wLocal, r<2 ? frontSteer(steer,this.sites[r].x,this.wheelbase) : 0));
        const wheel=this.wheelMeshes[0];
        wheel.setMatrixAt(e*4+r,this.wWorld);
        wheel.geometry.attributes.instanceOpacity.array[e*4+r]=n;
      }
  }
  commit(e) {
    for (const mesh of this.meshes) uploadInstances(mesh, e, mesh===this.meshes[0]);
    for (const mesh of this.wheelMeshes) uploadInstances(mesh, e * 4, mesh===this.wheelMeshes[0]);
  }
};
var Fg = class {
  constructor(e, t, n) {
    (this.world = e),
      (this.max = d.MAX_VEHICLES),
      (this.limit = this.max),
      (this.lod = { near: d.LOD.near, far: d.LOD.far }),
      (this.bodyColor = new J(t.carBody)),
      (this.leadColor = new J(t.leadBody)),
      (this.accent = new J(n)),
      (this.tmpColor = new J()),
      (this.paintSample = new J()),
      (this.m4 = new q()),
      (this.q = new ui()),
      (this.pos = new W()),
      (this.scl = new W(1, 1, 1)),
      (this.yAxis = new W(0, 1, 0)),
      (this.materials = _g(t, { instanced: !0 })),
      (this.shadowMat = shadeProgram(gg(
        new Vo({ color: 0, alphaMap: bg(), transparent: !0, depthWrite: !1, opacity: t.shadow }),
      ),sunOffset)),
      (this.near = new Pg(e.scene, this.materials, this.shadowMat, this.max, { spin: !0 })),
      (this.wheelAngle = new Map()),
      (this.headings = new Map()),
      (this.nextHeadings = new Map()),
      (this.typed = new Map()),
      (this.far = new Pg(e.scene, this.materials, this.shadowMat, this.max)),
      (this.isFar = new Map());
    (this.lead = null), (this.maxPosts = 24);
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
      this.leadColor.set(e.leadBody),
      vg(this.materials, e),
      (this.shadowMat.opacity = e.shadow),
      this.postMat.color.set(e.post);
  }
  setAccent(e) {
    this.accent.set(e);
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
  // Shaping a new kind of body takes several frames' time. Do it while the app
  // opens, one kind at a time, not when the first van appears on the road.
  async prepare() {
    const rest = () => new Promise(done => window.requestIdleCallback
      ? requestIdleCallback(done, { timeout: 400 }) : setTimeout(done, 60));
    for (const kind of Object.keys(vehicleNames)) {
      await rest();
      this.typeBatch(kind);
    }
  }
  typeBatch(kind) {
    if (!kind || kind === "car" || !vehicleNames[kind]) return null;
    if (!this.typed.has(kind)) {
      const body = vehicleBody(kind);
      const batch = new Pg(this.world.scene, this.materials, this.shadowMat, this.max, {spin:kind==="suv" || kind==="van"});
      batch.setTemplate(body, this.bodyColor);
      this.typed.set(kind, {batch, count: 0, height: body.height});
    }
    return this.typed.get(kind);
  }
  /** Tail light shape of the drawing used for this car. */
  tailShape(car) {
    const batch = this.typed.get(car.rangeOnly ? null : car.vehicleType)?.batch ??
      (this.isFar.get(car.id) ? this.far : this.near);
    return batch.meshes.find(mesh => mesh.userData.part === "Taillight")?.geometry ?? null;
  }
  update(e, t, n = 1 / 60, lanes=null) {
    for (const item of this.typed.values()) item.count = 0;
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
    uploadInstances(this.posts, r);
    let i = sceneVehicles(e, Math.min(this.max, this.limit), d.MAX_RANGE_M),
      a = this.nextFar ?? new Map(),
      o = this.nextWheel ?? new Map(),
      s = 0,
      c = 0,
      l = null;
    a.clear();
    o.clear();
    this.nextFar = this.isFar;
    this.nextWheel = this.wheelAngle;
    this.nextHeadings.clear();
    for (let e of i) {
      let r = this.isFar.get(e.id) ?? e.xf > this.lod.far;
      r && e.xf < this.lod.near ? (r = !1) : !r && e.xf > this.lod.far && (r = !0),
        this.far.ready || (r = !1),
        a.set(e.id, r);
      const typed = e.rangeOnly ? null : this.typeBatch(e.vehicleType);
      const length = typed?.batch.length ?? this.length;
      let i = e.oncoming ?? (e.vAbs < -d.MOVING_ABS_SPEED),
        baseYaw = t(e.xf + length / 2),
        u = i ? (Ny==="live" && e.oncoming ? laneBodyYaw(e,length,lanes,Mt,baseYaw,true) : baseYaw) + Math.PI : laneBodyYaw(e,length,lanes,Mt,baseYaw) + Nt(e.bodyVy ?? e.vyl, e.vAbs) + slowTurn(e,length,baseYaw);
      if (e.rangeOnly) {
        // Keep the lead range and ground cue without drawing a car body.
        if (e.leadBlend > 0.01 && (!l || e.leadBlend > l.leadBlend)) l = { ...e, yaw: u };
        continue;
      }
      const axles=Ny==="sim" && Number.isFinite(e.streetYaw) ? {yaw:e.streetYaw,steer:e.streetSteer} : Ny==="sim" && Number.isFinite(e.demoYaw)
        ? demoAxles(My,e.stationGap,e.demoSide,length) : null;
      if (axles) u=axles.yaw;
      else if (!e.handoff && Number.isFinite(u)) {
        u = trafficYaw(this.headings.get(e.id),u,n,length);
        this.nextHeadings.set(e.id,u);
      }
      e.lightYaw = i ? u-Math.PI : u;
      const rear = i && Ny==="live" ? approachingAxis(e,length,u) : null;
      Xe(rear?.xf ?? (i && !Number.isFinite(e.streetYaw) ? e.xf + length : e.xf), rear?.yl ?? e.yl, Ny==="sim" ? e.deckY??0 : 0, this.pos),
        this.q.setFromAxisAngle(this.yAxis, u),
        this.m4.compose(this.pos, this.q, this.scl),
        this.tmpColor.copy(this.bodyColor).lerp(this.leadColor, e.handoff ? 0 : e.bodyBlend ?? e.leadBlend),
        e.cameraPaint && this.tmpColor.lerp(this.paintSample.set(e.cameraPaint), e.paintMix),
        !typed && r && this.far.write(c++, this.m4, e.opacity, this.tmpColor);
      let f =
        ((this.wheelAngle.get(e.id) ?? 0) + fg(i ? -e.vAbs : (e.wheelSpeed ?? e.vAbs), n, typed?.batch.radius ?? this.near.radius)) %
        (Math.PI * 2);
      const steer = axles ? axles.steer : rear && !r && e.xf>0 && e.xf<36 && !e.handoff && !e.observation?.lost
        ? axleAngle(-e.vAbs,t(e.xf+length),t(e.xf),length) : !i && !r && e.xf>0 && e.xf<36 && Math.abs(e.yl)<6 && !e.handoff
        ? axleAngle(e.vAbs, t(e.xf), t(e.xf+length), length) : 0;
      o.set(e.id, f),
        typed ? typed.batch.write(typed.count++, this.m4, e.opacity, this.tmpColor, f, steer) :
          r || this.near.write(s++, this.m4, e.opacity, this.tmpColor, f, steer),
        e.leadBlend > 0.01 && (!l || e.leadBlend > l.leadBlend) && (l = { ...e, yaw: u, bodyHeight: typed?.batch.height ?? this.near.height ?? d.CAR_DIMS.height, bodyLength:length, bodyWidth:typed?.batch.width ?? this.near.width ?? d.CAR_DIMS.width });
    }
    for (const item of this.typed.values()) item.batch.commit(item.count);
    const priorHeadings=this.headings;
    this.headings=this.nextHeadings;
    this.nextHeadings=priorHeadings;
    (this.isFar = a),
      (this.wheelAngle = o),
      this.near.commit(s),
      this.far.commit(c),
      (this.lead = l);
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
        o = r(0, 0.24, i) * r(0, 0.24, 1 - i),
        s = r(0, 0.3, a) * r(0, 0.3, 1 - a),
        c = 0.95,
        l = 0,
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
      (this.materials = santaFeMaterials(t)),
      Object.assign(this.materials.Body, {
        roughness: 0.34,
        metalness: 0.55,
        envMapIntensity: 1.5,
      }),
      this.setColor(d.EGO_COLORS[0].hex),
      this.materials.Taillight.emissive.set(Ig),
      (this.tailColor = new J(t.carTail)),
      (this.shadowMat = shadeProgram(new Vo({
        color: 0,
        alphaMap: bg(),
        transparent: !0,
        depthWrite: !1,
        opacity: t.shadow + 0.1,
      }),sunOffset)),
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
      (this.dim = 0),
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
      let n = new bl(3.3, 17);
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
      i.position.set(t === `left` ? -3.4 : 3.4, 0.03, 6),
        t === `right` && (i.scale.x = -1),
        (i.renderOrder = 2),
        (i.visible = !1),
        e.scene.add(i),
        (this.zones[t] = i),
        (this.zoneMats[t] = r);
    }
    (this.zoneLevel = { left: 0, right: 0 }), (this.zoneTurn = { left: 0, right: 0 }), (this.sceneLevel = 1);
  }
  setSceneLevel(e) {
    this.sceneLevel = e;
  }
  setTheme(e) {
    vg(this.materials, e),
      this.exterior ? this.materials.Glass.color.set(0x253340) : this.materials.Glass.color.copy(this.materials.Body.color),
      this.materials.Taillight.emissive.set(Ig),
      this.tailColor.set(e.carTail),
      (this.shadowMat.opacity = e.shadow + 0.1),
      this.warnColor.set(e.zone ?? e.warn),
      this.dangerColor.set(e.danger);
  }
  setColor(e) {
    this.materials.Body.color.set(e);
    if(!this.exterior)this.materials.Glass.color.set(e);
  }
  setTemplate(e, t = d.EGO_DIMS) {
    for (let e of [...this.group.children]) this.group.remove(e), e.isMesh && e.geometry?.dispose();
    (this.halos = []),
      (this.dims = { length: e.length, width: Math.min(e.width, t.width + 0.1), height: e.height });
    if(!!e.rig!==!!this.exterior){
      const previous=this.materials;
      this.exterior=!!e.rig;
      this.materials=santaFeMaterials(ey(),this.exterior);
      this.materials.Body.color.copy(previous.Body.color);
      this.materials.Taillight.emissive.set(Ig);
      for(const paint of Object.values(previous))paint.dispose();
    }
    let n = e.rig ?? Eg(e);
    for (let t of n ? n.bodyParts : e.parts)
      this.group.add(new $o(t.geometry, this.materials[t.name] || this.materials.Body));
    const bodyCount=this.group.children.length;
    if (((this.wheels = null), n)) {
      let e = n.wheelParts.map((e) => {
        let t = new Ts(e.geometry, this.materials[e.name] || this.materials.Body, 4);
        return (t.frustumCulled = !1), this.group.add(t), t;
      });
      const brakes=n.brakes?.map(({name,geometry,x,y,z})=>{
        const disc=new $o(geometry,this.materials[name]);
        disc.position.set(x,y,z);
        this.group.add(disc);
        return disc;
      });
      this.wheels = { sites: n.sites, meshes: e, brakes, angle: 0, matrix: new q() };
      this.placeWheels();
    }
    let r = new bl(this.dims.width + 0.8, e.length + 1);
    r.rotateX(-Math.PI / 2), r.translate(0, 0.012, e.length / 2);
    let i = new $o(r, this.shadowMat);
    (i.renderOrder = 3), this.group.add(i), (this.blinkers = { left: null, right: null });
    const lampsStart=this.group.children.length;
    let a = (t) => e.parts.find((e) => e.name === t)?.geometry;
    if (e.rig) {
      // Fit the signal to the outer section of each supplied rear lens.
      const lens=a("Taillight"), p=lens.attributes.position, ix=lens.index;
      for (const side of [-1,1]){
        const indices=[];
        for(let j=0;j<ix.count;j+=3){
          const u=ix.getX(j),v=ix.getX(j+1),w=ix.getX(j+2);
          if(side*(p.getX(u)+p.getX(v)+p.getX(w))/3>.58)
            indices.push(u,v,w);
        }
        const geo=new co();
        geo.setAttribute("position",p);
        geo.setIndex(indices);
        geo.computeBoundingBox();
        const signal=new $o(geo,this.blinkMat);
        Object.assign(this.blinkMat,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:2});
        signal.visible=false;
        this.group.add(signal);
        this.blinkers[side<0?"left":"right"]=signal;
      }
    } else if (!a(`BlinkerL`)) {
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
    let c = e.rig ? Vg(a("Taillight"),-1,s) : this.blinkers.left
        ? new ka().setFromObject(this.blinkers.left)
        : Vg(a(`BlinkerL`), -1, s),
      l = e.rig ? Vg(a("Taillight"),1,s) : this.blinkers.right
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
    this.sprung=this.group.children.filter((_,i)=>i<bodyCount||i>=lampsStart).map(mesh=>({mesh,x:mesh.position.x,y:mesh.position.y-.36}));
    this.motion={roll:0,steer:0};
    let f = (e, t, n) => {
        let r = new bl(e, t);
        return r.rotateX(-Math.PI / 2), r.translate(0, 0.035, n), r;
      },
      // The pool starts under the car, is brightest at the bumper, opens up and is gone 38 m ahead.
      beam = new bl(this.dims.width + 4.4, 1, 1, 11),
      p;
    beam.rotateX(-Math.PI / 2);
    this.beamShift=new Float32Array(11);
    for(let row=0;row<=11;row++){
      const f=Math.max(0,1-row/10), z=row===11?1.6:-1-37*f;
      const wide=1+.9*f, v=row===11?.02:.5+.5*f;
      for (let i = row * 2; i < row * 2 + 2; i += 1)
        beam.attributes.position.setX(i, beam.attributes.position.getX(i) * wide), beam.attributes.position.setY(i, 0.035), beam.attributes.position.setZ(i, z), beam.attributes.uv.setY(i, v);
    }
    p = sh([f(this.dims.width + 1.4, 3.2, e.length + 1.1), beam]);
    p.setAttribute(`color`, new qa(new Float32Array(p.attributes.position.count * 3), 3)),
      (this.groundGlow = new $o(p, this.groundMat)),
      (this.groundGlow.frustumCulled = !1),
      (this.groundGlow.renderOrder = 4),
      this.group.add(this.groundGlow);
  }
  pool(dt,centre,end){
    if(!this.groundGlow || !this.groundGlow.visible || this.lamp<.005)return;
    const pos=this.groundGlow.geometry.attributes.position;
    const gain=1-Math.exp(-Math.min(.1,dt)*8);
    let changed=false;
    for(let row=0;row<=10;row++){
      const left=4+2*row,distance=-pos.getZ(left);
      const target=beamOffset(distance,centre,end);
      const shift=this.beamShift[row]+(target-this.beamShift[row])*gain;
      if(Math.abs(shift-this.beamShift[row])<.00025)continue;
      changed=true;
      this.beamShift[row]=shift;
      const half=(this.dims.width+4.4)*.5*(1+.9*(1-row/10));
      pos.setX(left,shift-half);pos.setX(left+1,shift+half);
    }
    if(changed)pos.needsUpdate=true;
  }
  placeWheels(steer=0) {
    let e = this.wheels;
    for (let t = 0; t < 4; t += 1) {
      const yaw=e.brakes && t<2 ? steer : 0;
      Mg(e.sites[t], e.angle, e.matrix,yaw);
      if(e.brakes)e.brakes[t].rotation.y=yaw;
      for (let n of e.meshes) n.setMatrixAt(t, e.matrix);
    }
    for (let t of e.meshes) t.instanceMatrix.needsUpdate = !0;
  }
  update(e, t = 1 / 60, n = performance.now(), r = null, ratio = null) {
    for (let e of [`left`, `right`]) {
      let n = !!r?.[e];
      this.blinkLevel[e] += (+!!n - this.blinkLevel[e]) * Math.min(1, t * (n ? 60 : 28));
      let i = this.blinkLevel[e];
      this.blinkers[e] && (this.blinkers[e].visible = i > 0.5),
        (this.materials[e === `left` ? `BlinkerL` : `BlinkerR`].emissiveIntensity = 3.2 * i),
        (this.haloMats[e].opacity = 0.9 * i * this.sceneLevel);
    }
    if(this.motion){
      suspension(this.motion,t,e?.speedKnown && !Ty.reverse ? e.vEgo : 0,R_(e?.steerDeg,ratio),santaFe.wheelbase);
      const a=this.motion.roll,c=Math.cos(a),s=Math.sin(a);
      for(const {mesh,x,y} of this.sprung){
        mesh.rotation.z=a; mesh.position.x=c*x-s*y; mesh.position.y=.36+s*x+c*y;
      }
    }
    this.wheels &&
      e &&
      ((this.wheels.angle =
        (this.wheels.angle + fg(e.vEgo, t, this.wheels.sites[0].r)) % (Math.PI * 2)),
      this.placeWheels(this.motion.steer)),
      (this.brake += (+!!e?.brakeLights - this.brake) * Math.min(1, t * 18));
    // At night the own brake lights are nearest the driver's eye: keep them red, not glaring.
    this.dim += (+this.night - this.dim) * Math.min(1, t * 4);
    let i = this.brake;
    this.materials.Taillight.color.copy(this.tailColor).multiplyScalar(0.42 + 0.58 * i),
      (this.materials.Taillight.emissiveIntensity = 0.1 + (2.9 - 1.3 * this.dim) * i),
      (this.haloMats.brake.opacity = (0.85 - 0.45 * this.dim) * i * this.sceneLevel),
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
        t = (0.42 - 0.27 * this.dim) * i * (1+.27*(this.roadWet||0)),
        n = (.42-.12*(this.world.insideView||0))*a*(1-.17*(this.roadWet||0));
      if(e!==this.poolColor || Math.abs(t-this.redLevel)>.0002 || Math.abs(n-this.whiteLevel)>.0002){
        this.poolColor=e;this.redLevel=t;this.whiteLevel=n;
        for (let n = 0; n < 4; n += 1)
          e.setXYZ(n, this.brakeCol.r * t, this.brakeCol.g * t, this.brakeCol.b * t);
        for (let t = 4; t < e.count; t += 1)
          e.setXYZ(t, this.headCol.r * n, this.headCol.g * n, this.headCol.b * n);
        e.needsUpdate=true;
      }
      this.groundGlow.visible=i>.01 || a>.01;
    }
    for (let e of this.halos) e.visible = e.material.opacity > 0.01;
    for (let r of [`left`, `right`]) {
      let i = r === `left` ? e?.leftBlindspot : e?.rightBlindspot,
        a = r === `left` ? e?.leftBlinker : e?.rightBlinker;
      this.zoneLevel[r] += (+!!i - this.zoneLevel[r]) * Math.min(1, t * 6);
      let o = this.zoneMats[r],
        s = i && a;
      o.color.copy(this.dangerColor);
      let c = s ? 0.6 + 0.4 * Math.abs(Math.sin(n / 160)) : 1;
      // A car beside is normal. It matters once the driver signals to that side.
      this.zoneTurn[r] += (+!!s - this.zoneTurn[r]) * Math.min(1, t * 8);
      (o.opacity = (0.3 + 0.65 * this.zoneTurn[r]) * this.zoneLevel[r] * c * this.sceneLevel),
        (this.zones[r].visible = o.opacity > 0.01);
      const compact=Ny==="sim" && My?.ego && citySection(My.ego.s);
      this.zones[r].position.z=compact ? 2.6 : 6;
      this.zones[r].scale.z=compact ? .57 : 1;
      if(compact)o.opacity*=.6;
    }
  }
};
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
      lc: l_(`lcChip`),
      leadTag: l_(`leadTag`),
      leadType: l_(`leadType`),
      leadValue: l_(`leadValue`),
      signals: l_(`sigLeft`).parentElement,
      limit: new LimitSign(l_(`speedLimit`)),
      alert: l_(`alert`),
      alert1: l_(`alert1`),
      alert2: l_(`alert2`),
      stale: l_(`stale`),
      staleTitle: l_(`staleTitle`),
      staleSub: l_(`staleSub`),
      hud: l_(`hud`),
      ts: l_(`tsWrap`),
      tsSec: l_(`tsSec`),
      tsName: l_(`tsName`),
      tsDist: l_(`tsDist`),
      tsLamp: Object.fromEntries(u_.map((e) => [e, l_(f_[e])])),
    }),
      (this.lanesKey = ``),
      (this.leadText = ``),
      (this.lead = new LeadReadout()),
      (this.approach = new ApproachCue()),
      (this.presence = new LeadPresence());
    // Half a screen lifts the distance and the buttons above the message.
    typeof ResizeObserver < `u` &&
      new ResizeObserver(() => {
        const height = this.el.alert.offsetHeight;
        height && this.el.hud.style.setProperty(`--alert-h`, `${height}px`);
      }).observe(this.el.alert);
    // Read its size only when it changes, never while placing it.
    this.leadSize = { width: 64, height: 30 };
    typeof ResizeObserver < `u` &&
      new ResizeObserver(() => {
        const { offsetWidth: width, offsetHeight: height } = this.el.leadTag;
        if(width && height){
          this.leadSize={width,height};
          if(this.leadAnchor && !this.el.leadTag.hidden)this.alignLeadTag();
        }
      }).observe(this.el.leadTag);
  }
  update({
    ego: e,
    sd: t,
    lc: r,
    stale: i,
    carSignal: o = null,
    view: s = `driving`,
    limit = null,
  }) {
    let c = this.el,
      l = c_(e?.gear),
      u = s === `parked` && e?.gear === `P`;
    h_(c.speed, u ? `P` : z(e?.speedKph) ? String(Math.round(e.speedKph)) : `–`),
      c.limit.update(e && !i && s === `driving` && l && ![`P`, `R`, `N`].includes(l.current) ? limit : null, Math.round(e?.speedKph ?? 0)),
      __(c.speedRow, `is-gear`, u),
      g_(c.gears, !l),
      __(c.gears, `is-forward`, !!l && ![`P`, `R`, `N`].includes(l.current)),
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
      g_(c.cruiseChip, !e?.cruiseKph),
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
    const m = p_[o] ?? null;
    // A blind spot without a signal is shown on the road beside the car.
    const turning = !!(e?.leftBlinker || e?.rightBlinker);
    __(c.signals, `no-turn`, !turning), __(c.signals, `is-idle`, !turning && !m);
    // Standing at a light: show it large. The comma tells only red or green, no time left.
    const waiting = !!m && !i && !turning && !!l && ![`P`, `R`, `N`].includes(l.current) && Math.abs(e.vEgo) < 0.3;
    __(c.hud, `is-waiting`, waiting);
    h_(c.tsName, waiting ? (o === `red` ? `빨간불 추정` : `초록불 추정`) : ``);
    if ((g_(c.ts, !m), m)) {
      const e = "car";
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
    let g = t?.alertText1 || ``,
      _ = t?.alertText2 || ``;
    __(c.hud, `has-alert`, !!(g || _));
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
  // The distance rests on the road right behind the car it belongs to.
  placeLeadTag(e, t, n, rangeOnly = false, type = null, level = 0, frame = null) {
    const { leadTag: card, leadType, leadValue } = this.el;
    const now = performance.now();
    const lead = this.presence.update(t == null || n < 0.05 ? null : { id: frame?.trackId, yl:frame?.yl, anchorXf:frame?.anchorXf, t, n, rangeOnly, type }, now);
    if (lead) ({ t, rangeOnly, type } = lead), (n = lead.held ? Math.min(lead.n,retainedLabel(now-this.presence.seenAt)) : n), (e = lead.held ? null : e);
    else t = null;
    // Keep the observation history while orbiting, but never reuse a
    // projected anchor after the target leaves the view frustum.
    if (lead?.held && this.leadAnchor && n>=.05) {
      // The estimate is historical. Reproject that same point when the
      // camera turns, without predicting a new vehicle position.
      frame = this.leadAnchor.frame;
      e = projectHeldLead(lead,frame);
    }
    const visible = e && e.x>=0 && e.x<=frame?.viewWidth &&
      e.y>=0 && e.y<=frame.viewHeight;
    if (t == null || n < 0.05 || !visible) {
      this.leadAnchor=null; this.leadAbove=false;
      g_(card, !0), this.lead.reset(), (this.leadText = ``);
      return;
    }
    const name = vehicleNames[type] ?? ``, label = (lead.held ? `이전 ` : ``)+leadLabel(t, rangeOnly, name);
    if (label !== this.leadText) {
      (this.leadText = label), card.setAttribute(`aria-label`, `앞차 ${label}`);
      h_(leadType, lead.held ? `이전 추정` : rangeOnly ? `추정` : name), h_(leadValue, this.lead.value(t));
      __(card, `is-range`, rangeOnly);
    }
    const tone = level === 2 ? `now` : level === 1 ? `soon` : ``;
    card.dataset.approach !== tone && (card.dataset.approach = tone);
    g_(card, !1);
    const opacity = String(+n.toFixed(2));
    if (card.style.opacity !== opacity) card.style.opacity = opacity;
    if (e && frame) {
      // The projection scratch vector is reused by the next draw.
      const anchor=this.leadAnchor??={};
      if (anchor.frame?.trackId!==frame.trackId) this.leadAbove=false;
      anchor.x=e.x;anchor.y=e.y;anchor.frame=frame;
      this.alignLeadTag();
    }
  }
  alignLeadTag(){
    const {x,y,frame}=this.leadAnchor, card=this.el.leadTag;
    const input=this.tagInput??={};
    input.x=x;input.y=y;input.width=this.leadSize.width;input.height=this.leadSize.height;
    input.viewWidth=frame.viewWidth;input.egoTop=frame.egoTop;input.roof=frame.roof;
    input.wasAbove=this.leadAbove;input.dpr=window.devicePixelRatio||1;
    const at=leadSpot(input);
    this.leadAbove=at.above===true;
    const transform=`translate3d(${at.x}px, ${at.y}px, 0px)`;
    if(card.style.transform!==transform)card.style.transform=transform;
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
      `traffic  pending ${t.tracker.pending}  filtered ${t.tracker.filtered}  range only ${t.tracker.uncertain}  re-linked ${t.tracker.relinked}  ID splits ${t.tracker.splits}`,
    ),
      n.push(`traffic  overlaps hidden ${t.tracker.overlapHidden}  edge allowance ${t.tracker.edgeKept}`),
      t.recording && n.push(`REC ${t.recording}`),
      t.extra && n.push(t.extra),
      (this.stats.textContent = n.join(`
`));
  }
};
var x_ = Math.PI / 180;
function S_(e, t, n, day) {
  let r = e / 864e5 - 10957.5,
    i = (357.529 + 0.98560028 * r) * x_,
    a = (280.459 + 0.98564736 * r + 1.915 * Math.sin(i) + 0.02 * Math.sin(2 * i)) * x_,
    o = (23.439 - 36e-8 * r) * x_,
    s = Math.atan2(Math.cos(o) * Math.sin(a), Math.cos(a)),
    c = Math.asin(Math.sin(o) * Math.sin(a)),
    l = ((18.697374558 + 24.06570982441908 * r) * 15 + n) * x_ - s,
    u = t * x_;
  if(day)day.bearing=Math.atan2(-Math.cos(c)*Math.sin(l),
    Math.cos(u)*Math.sin(c)-Math.sin(u)*Math.cos(c)*Math.cos(l));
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
        new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2, forceSinglePass: !0 }),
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
        new Vo({ vertexColors: !0, transparent: !0, depthWrite: !1, side: 2, forceSinglePass: !0 }),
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
        kind: treeKind(t(), e),
        scale: n(0.78, 1.22),
        tall: n(0.85, 1.2),
        yaw: n(0, Math.PI * 2),
        shade: n(0.9, 1.08),
      });
  }
  return r;
}
const treeKind = (share, { pineShare, slimShare }) => share < pineShare ? kinds.pine : share < pineShare + slimShare ? kinds.slim : kinds.broad;
function fv(e, t, n = d.SCENERY) {
  let r = n.periodM,
    i = ((((e.s - t + n.behindM) % r) + r) % r) - n.behindM;
  return i <= n.aheadM ? i : null;
}
function pv(e, t, n, r = d.SCENERY) {
  return t + e.side * (e.back + (n ? r.assumedExtraM : 0));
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
var Sv = Z.length;
var wv = class {
  constructor(e, t) {
    let n = d.SCENERY;
    (this.world = e),
      (this.pattern = dv()),
      (this.grow = new Float32Array(this.pattern.length)),
      (this.trees = null),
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
  plant() {
    const material = treeMaterial();
    this.trees = Object.values(kinds).map(kind => {
      const mesh = new Ts(treeGeometry(kind), material, this.max);
      mesh.instanceMatrix.setUsage(wr);
      mesh.setColorAt(0, this.tint.setScalar(1));
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = -4;
      mesh.name = "trees";
      this.world.scene.add(mesh);
      return mesh;
    });
    const flat = new bl(1, 1);
    flat.rotateX(-Math.PI / 2);
    this.shadowMat = new Vo({ color: 0, alphaMap: bv(), transparent: true, depthWrite: false, opacity: 0 });
    this.shadows = new Ts(flat, this.shadowMat, this.max);
    this.shadows.instanceMatrix.setUsage(wr);
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.shadows.renderOrder = -3;
    this.world.scene.add(this.shadows);
    this.setTheme(this.theme);
  }
  setTheme(theme) {
    this.theme = theme;
    if (!this.trees) return;
    this.trees.forEach((mesh, kind) => paintTree(mesh.geometry, kind, theme.scenery, J));
    this.shadowMat.opacity = theme.shadow * d.SCENERY.shadow.strength;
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
      blocked = null,
    },
  ) {
    if (!this.trees) return;
    for (const mesh of this.trees) mesh.count = 0;
    this.turnOf = ((this.turnOf ?? 0) + 1) % 8;
    this.onRoad ??= new Uint8Array(this.pattern.length);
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
      const slot = e;
      let r = this.pattern[e],
        h = u ? fv(r, n) : null,
        g = 0,
        _ = 0;
      if (h !== null) {
        let e = r.side > 0 ? 0 : 1;
        (_ = pv(r, this.sideAt(e, h), r.side > 0 ? !!i?.left : !!i?.right)),
          // Looked up in turns; at once for one that is about to appear.
          blocked && (this.grow[slot] === 0 || slot % 8 === this.turnOf) && (this.onRoad[slot] = +blocked(h, _)),
          (g = (r.side > 0 ? c?.left : c?.right) || (blocked && this.onRoad[slot]) || vv(h, _, a) ? 0 : t);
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
      const mesh = this.trees[r.kind];
      this.q.setFromAxisAngle(this.yAxis, r.yaw);
      this.scl.set(r.scale * v, r.scale * r.tall * v, r.scale * v);
      mesh.setMatrixAt(mesh.count, this.m4.compose(this.pos, this.q, this.scl));
      mesh.setColorAt(mesh.count++, this.tint.setScalar(r.shade));
      p += 1;
      const shade = Math.min(shadeWidth[r.kind] * r.scale, 2 * (r.back - l.shadow.clearM)) * v;
      this.pos.y = d.GROUND_LIFT_M + 0.01;
      this.q.setFromAxisAngle(this.yAxis,0);
      this.pos.z += .12*shade;
      this.scl.set(shade*.92, 1, shade*(1+.21*r.tall));
      this.shadows.setMatrixAt(m++, this.m4.compose(this.pos, this.q, this.scl));
    }
    for (const mesh of this.trees) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) uploadTrees(mesh,mesh.count);
    }
    this.shown = p;
    this.shadows.count = m;
    this.shadows.visible = m > 0;
    if (m) uploadTrees(this.shadows,m);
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
  [[97], `강한 뇌우`, `thunder`],
  [[96, 99], `우박을 동반한 뇌우`, `thunder`],
];
function Ev(e) {
  let t = Tv.find((t) => t[0].includes(e));
  return t ? { label: t[1], kind: t[2] } : null;
}
// Only the rough area leaves the phone, about 5 km.
var Dv = (e, t) => Number((Math.round(e / t) * t).toFixed(2));
function Ov(e, t) {
  let n = d.WEATHER,
    r = new URLSearchParams({
      latitude: String(Dv(e, n.coordStep)),
      longitude: String(Dv(t, n.coordStep)),
      current: `temperature_2m,weather_code,is_day,precipitation,snowfall,cloud_cover`,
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
    falling: fallingNow(t),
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
        : `신호 끊김`,
    sub: a
      ? `콤마에 연결됨 · 주행을 시작하면 화면이 바뀝니다`
      : r === `live` && (t.state === `connecting` || t.state === `waiting`)
        ? `콤마에 다시 연결하는 중`
        : t.text,
  };
}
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
var Bv = new TrafficTracker(d);
(Bv.showStationary = $.showStationary), Bv.setNoise($.noise);
var Vv = 0;
var Hv = d.ROAD_FLOW.cellsM[0] * d.ROAD_FLOW.cellsM[1] * d.ROAD_FLOW.seamM * d.ROAD_FLOW.wrapCells;
var Uv = new Ft();
var Wv = new we(zv);
var Gv = new Ce(zv);
const appVersion = "4.80.0";
const trafficPlan = new TrafficPlan();
const vehicleCamera = new VehicleCamera();
let roadUserFigures = null, shownUsers = [];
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
var Qv = () => Ny==="sim" && My ? demoSun(My.time) : S_(Date.now(), Jv.lat, Jv.lon);
var $v = () => ($.theme === `auto` ? C_(Qv(), Zv) : $.theme);
Zv = $v();
var ey = () => d.THEMES[Zv];
var ty = new Lm(document.getElementById(`view`), ey(), {
  street: true,
  savedView: $.orbitView,
  saveView(view) {
    $.orbitView = view;
    Ae('orbitView', view);
  },
});
var ny = new Qm(ty, ey());
const highwayBands=new Zm(14,ny.lineMat);
highwayBands.mesh.visible=false;
highwayBands.mesh.renderOrder=1;
ty.scene.add(highwayBands.mesh);
const streetArms = new Zm(42,ny.lineMat);
streetArms.mesh.visible=false;
streetArms.mesh.renderOrder=1;
ty.scene.add(streetArms.mesh);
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
var sy = new B_(ty, $.accent);
var ly = new sv(ty, $.accent);
var uy = { lc: Y_() };
var dy = new wv(ty, ey());
var fy = gv();
var my = new Fg(ty, ey(), $.accent);
my.prepare().catch(error => console.warn("[vehicle bodies]", error));
var hy = new Wg(ty, ey());
// One switch for everything that is asked for by place.
const weatherOn = () => Ny === "live" && $.scenery === "map" && document.getElementById("offlinePrefetch").checked;
const testFall = new URLSearchParams(location.search).get("weather");
// A recording does not tell the weather of its day, so a replay stays dry.
function fallingHere() {
  if (Ny === "sim") return testFall === "off" ? dry : testFall === "rain" || testFall === "snow" ? { kind: testFall, amount: .7, cloud: 1 } : fallingDemo(My?.time ?? 0);
  return weatherOn() ? Xv.view(performance.now(), !0, Jv)?.falling ?? dry : dry;
}
const falling = new Falling(ty.scene);
const cutIn = new CutIn(), cutInWay = new CutInWay(ty.scene, ey().zone);
const turnLine = new TurnGuide(document.getElementById("turnGuide"));
const leadAway = new LeadAway(), chime = new Chime(), driveCheck = new DriveCheck();
const awayNote = { alertStatus: 0, alertText1: "앞차가 출발했습니다", alertText2: "주변을 확인하세요" };
let awayShown = false;
const nightLights = new NightLights(ty.scene, Bg(), (xf, yl, at) => Xe(xf, yl, 0, at));
const leadBrake = new LeadBrake(), leadBrakeGlow = new LeadBrakeGlow(ty.scene, Bg());
const gy = { car: "loading", ego: "loading" };
ty.setEgoLength(santaFe.length);
async function previewSantaFe() {
  const ego=await loadSantaFe();
  const group=new aa();
  const paints=santaFeMaterials(ey(),!!ego.rig);
  const copies=new Map();
  for(const {name,geometry,matrix} of ego.preview ?? ego.parts) {
    const material=paints[name];
    material.name=ego.rig && name==="Glass" ? "Window" : name;
    // Match the road palette without its environment texture in the small preview.
    if(name==="Rim" || name==="Chrome") material.metalness=.28;
    if(!copies.has(geometry))copies.set(geometry,geometry.clone());
    const part=new $o(copies.get(geometry),material);
    if(matrix)part.applyMatrix4(matrix);
    group.add(part);
  }
  return group;
}
loadSantaFe().then(ego=>{
  hy.setTemplate(ego,santaFe);
  R("santaFeCredit").hidden=!ego.rig;
  gy.ego=santaFe.id+" · "+ego.triangles;
}).catch(error=>{
  gy.ego="error";
  console.error("[model] Santa Fe unavailable",error);
  Vy("싼타페 TM 모델을 불러오지 못했습니다. 앱을 다시 열어 주세요.",10000);
});
var by = new A_();
var xy = new y_();
var Sy = new a_();
var Cy = new b_(zv);
Cy.setEnabled($.debug),
  dy.plant(),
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
  if (!e || e.xf.length < 2) return null;
  return (t) => t <= e.xf[e.xf.length - 1] ? Mt(e, t) : null;
}
// Shape the Korean lane labels in an isolated layout before the first
// confirmed lane. Never touch the actual HUD, its timers or its live region.
function prepareLaneText() {
  const sample = document.createElement("div");
  sample.className = "road-lane-status lane-text-sample";
  sample.setAttribute("aria-hidden", "true");
  sample.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;contain:strict;width:350px;height:40px;pointer-events:none";
  for (const [weight, text] of [[750,"2차로"],[600,"· 편도 3차로"],[700,"오른쪽 진출로 350 m"]]) {
    const part = document.createElement("span");
    part.style.fontWeight = weight;
    part.textContent = text;
    sample.append(part);
  }
  document.body.append(sample);
  requestAnimationFrame(() => {
    const done = () => requestAnimationFrame(() => sample.remove());
    if (document.fonts) document.fonts.ready.then(done, done);
    else done();
  });
}
prepareLaneText();
const roadLaneStatus = new RoadLaneStatus(document.getElementById("roadLaneStatus"));
const laneDisplay = new LaneDisplay();
const modelFrames = new ModelFrameClock();
const laneTrial = new LaneTrialDiagnostics();
let laneFrameRevision = 0;
let laneStream;
let streamStartedAt = -Infinity;
let laneObservation = null;
let laneRadar = null;

function resetLaneScene() {
  hdOverlay.reset();
  hdPaint.update(null, 0);
  laneDisplay.reset();
  roadLaneStatus.reset();
  Uv.clear();
  ny.laneGate = Rm();
  ny.centre = Wm();
  laneObservation = null;
  laneRadar = null;
}

function syncLaneStream(receivedAt = performance.now()) {
  laneTrial.selectSource(My);
  // A rescue socket can replace the original without changing the source selector.
  const stream = Ny === "live" ? My?.ws : Ny === "replay" ? My?.loops : My;
  if (stream !== laneStream) {
    resetLaneScene();
    Bv.reset();
    if (!vehicleCamera.file) vehicleCamera.reset();
    // A replacement socket may reuse IDs. Keep timing the interruption
    // until its first model arrives, including the connecting interval.
    modelFrames.reset(Ny === "live");
    mapScenery.resetPose();
    surroundings.reset();
    passageMotion.reset();
    streamStartedAt = receivedAt;
    laneStream = stream;
  }
}

const mapScenery = new SceneryMapLayer(
  {
    ground: ty.backdrop.ground,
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
const directionBoard = new DirectionBoard(ty.scene,{Plane:bl,Mesh:$o,Basic:Vo,Texture:ec});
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
const surroundings = new SurroundingsPosition();
const steadyPose = new SteadyPose();
const parkedMap = { on: false, seenAt: -Infinity, roadAt: -Infinity };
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
const streamAge = (service, now) =>
  zv.entry(service)?.rx >= streamStartedAt ? zv.age(service, now) : Infinity;
const laneChangeActive = (now) =>
  streamAge("lateralPlan", now) < 300 && ot(zv.get("lateralPlan")).state >= 2;
zv.on((e, t) => {
  syncLaneStream(t);
  if (e.service === "carState" && Ny === "live") passageMotion.observe(e.decoded?.vEgo, t);
  if (((wy.everData = !0), e.service === `modelV2`)) {
    const modelAt = Ny === "replay" ? e.t * 1000 : t;
    if (modelAt < modelFrames.receipt) {
      resetLaneScene();
      Bv.reset();
      vehicleCamera.fusion.clear();
      modelFrames.reset();
    }
    if ($.hdLanePaint === true) {
      const speed = streamAge("carState", t) < 500 ? zv.get("carState")?.vEgo : undefined;
      hdOverlay.observe(e.decoded, t, d.RADAR_TO_CAMERA_M, surroundings.measured(t, speed), speed);
    }
    if (!modelFrames.accept(e.decoded?.frameId, modelAt)) return;
    laneFrameRevision++;
    const modelGap = modelAt - laneDisplay.modelAt > d.MODEL_STALE_MS;
    let n = st(zv.get(`liveCalibration`)),
      r = it(zv.get(`carState`)),
      i = (r?.useLaneLineSpeed ?? 0) > 0;
    const geometry = vt(e.decoded, {
      height: n.height,
      lateralPlan: zv.get("lateralPlan"),
      laneMode: i,
    });
    const gradeAt=performance.now();
    ny.gradeTarget = ny.nearProfile.sample(gradeCue(e.decoded),gradeAt);
    ny.farTarget = ny.farProfile.sample(gradeCue(e.decoded,32,Ny==="live"),gradeAt);
    laneObservation = geometry;
    laneDisplay.observe(geometry, modelAt);
    roadLaneStatus.estimator.observe({
      geometry, now: modelAt, changing: laneChangeActive(t), guideCount: null,
      tracks: laneRadar && streamAge("radarState", t) < 300 ? laneRadar : null,
      speed: streamAge("carState", t) < 500 ? r?.vEgo : null,
    });
    if (modelGap || !geometry) Uv.clear();
    if (geometry) Uv.push(laneDisplay.edges===geometry.edges ? geometry : {...geometry,edges:laneDisplay.edges}, t);
    if (r && !modelGap && streamAge("carState", t) < 500 && streamAge("radarState", t) > d.RADAR_STALE_MS) {
      let n = r.vEgo;
      Bv.ingest(yt(e.decoded, n), t, n, jy());
    }
  } else if (e.service === "gpsLocationExternal") {
    const age=streamAge("carState",t);
    const speed=age>=0 && age<500 ? zv.get("carState")?.vEgo : undefined;
    surroundings.observe(e.decoded, t, speed);
    const gps = surroundings.position(t);
    if (gps) Yv(gps, t);
  } else if (e.service === "carrotMan") {
    if ($.hdLanePaint === true) hdOverlay.vehicle(e.decoded, t);
    const position = ft(e.decoded);
    if (position && !surroundings.position(t)) Yv(position, t);
  } else if (e.service === "lateralPlan") {
    const change = ot(e.decoded);
    if (change) roadLaneStatus.estimator.laneChange(change.state, change.dir, Ny === "replay" ? e.t * 1000 : t);
  } else if (e.service === `radarState`) {
    laneRadar = null;
    let n = it(zv.get(`carState`));
    if (!n?.speedKnown || streamAge("carState", t) >= 500) return;
    let r = n.vEgo,
      i = streamAge("liveTracks", t),
      a = $.tracks && i < d.TRACKS_MAX_AGE_MS,
      { objects: o } = selectRadarTargets({
        radarState: e.decoded,
        liveTracks: a ? zv.get(`liveTracks`) : null,
        tracksAgeS: a ? i / 1e3 : 0,
        vEgo: r,
      }, d);
    // Count only radarState evidence. Optional renderer liveTracks stay separate.
    laneRadar = a ? selectRadarTargets({ radarState: e.decoded, vEgo: r }, d).objects : o;
    Bv.ingest(o, t, r, jy());
  }
});
var My = null;
var Ny = `sim`;
var Py = !1;
function Fy(e, t = {}) {
  if (e === `live`) return new Ke(zv, { host: t.host ?? $.host, tracks: $.tracks });
  if (e === `replay`) return new Te(zv, { url: t.url ?? null, file: t.file ?? null, rate: $.rate });
  let n = new ge(zv, { tracks: $.tracks, intro: false });
  if(t.tour!=null){startTour(n,t.tour);Vv=n.ego.s%Hv;return n;}
  return (
    Fv.has(`simStart`) &&
      n.fastForward(Math.max(0, Math.min(600, Number(Fv.get(`simStart`)) || 0))),
    n
  );
}
function Iy(e, t = {}) {
  if (Ny === "live" && e !== "live") driveCheck.pause();
  cutIn.reset();
  vehicleCamera.reset();
  trafficPlan.reset();
  My?.stop(), resetLaneScene(), modelFrames.reset(), surroundings.reset(), steadyPose.reset();
  ty.driveOrbit.reset(performance.now());
  ty.bendBodies?.clear();
  my.headings.clear();
  my.nextHeadings.clear();
  ty.contextView.clearance=ty.contextView.corner=ty.contextView.lift=ty.contextView.arc=ty.contextView.pitch=ty.contextView.width=0;
  ty.contextView.gaze=0;
  ty.contextView.range=ty.contextView.bend=ty.contextView.glance=0;
  replayScenery = t.mapDemo ?? null;
  simulatedScenery = e === "sim" ? new SimulationMap(te, w) : null;
  selectBackdrop();
  mapScenery.resetPose();
  passageMotion.reset();
  zv.clear(),
    Bv.reset(),
    (wy.everData = !1),
    Object.assign(Ty, Em()),
    Object.assign(uy.lc, Y_()),
    (Py = !1),
    Gv.clear(),
    (Ny = e),
    (My = Fy(e, t)),
    My.start();
  // Do not carry a simulated night, downpour or tunnel onto the real road.
  skyGrey = falling.level = ny.wet.value = mapScenery.wet.value = 0;
  falling.kind = null;
  falling.mesh.visible = false;
  ny.nearProfile.reset();ny.farProfile.reset();
  ny.widthMemory=null;
  ty.terrainLift.value = ty.terrainLift.far.value = ny.gradeTarget = ny.farTarget = 0;
  ty.insideView = 0;
  if ($.theme==="auto") { Zv=$v(); Ly(); }
  // Open on the road, not on the turn away from the parked view.
  if (e === "live") ty.showcase = 0;
  if (e === "sim") {
    // Leave the live location notice unacknowledged until the user returns.
    const toast = document.getElementById("toast");
    if (toast.dataset.notice === "map") {
      toast.hidden = true;
      delete toast.dataset.notice;
    }
    Ty.parked = Ty.want = false;
    ty.setParked(false,true);
  }
  let n = new URL(location.href);
  n.searchParams.set(`src`, e),
    e === `live` && My.host ? n.searchParams.set(`host`, My.host) : n.searchParams.delete(`host`),
    e !== `replay` && n.searchParams.delete(`file`),
    history.replaceState(null, ``, n),
    e !== `replay` && ($.src = e),
    Ry?.setSourceKind(e);
}
// The hour is followed only where the app also chooses day and night by itself.
let skyCache;
function skyLook() {
  const palette=ey(), light=Zv==="light", auto=$.theme==="auto";
  const sun=auto ? Qv() : null;
  const shade=auto ? duskAmount(sun,light) : -1;
  if (skyCache?.palette===palette && skyCache.shade===shade && skyCache.grey===skyGrey)
    return skyCache.look;
  const look=greySky(auto ? duskLook(palette,light,sun) : palette,light,skyGrey);
  skyCache={palette,shade,grey:skyGrey,look};
  return look;
}
let skyStep = null, skyGrey = 0;
// The sky clouds over in some seconds; only the sky is coloured anew, not the whole scene.
function easeSky(seconds) {
  const goal = greyShare(fallingHere());
  skyGrey += Math.max(-seconds * .2, Math.min(seconds * .2, goal - skyGrey));
  const look = skyLook();
  if (look.step === skyStep) return;
  skyStep = look.step;
  document.documentElement.style.setProperty("--sky", look.sky);
  ty.setTheme(ey(), look);
  ny.wetSky.value.set(look.sky);
}
function Ly() {
  const look = skyLook();
  skyStep = look.step;
  let e = ey(),
    t = {
      "--sky": look.sky,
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
    ty.setTheme(e, look),
    cutInWay.setColour(e.zone),
    ny.setTheme(e),
    ny.wetSky.value.set(look.sky),
    my.setTheme(e),
    hy.setTheme(e),
    roadUserFigures?.setColour(e.roadUser),
    dy.setTheme(e),
    ry.setAccent($.accent),
    my.setAccent($.accent),
    sy.setAccent($.accent),
    ly.setAccent($.accent),
    ry.setTheme(e);
}
var Ry = new je($, {
  onChange(e, t) {
    if (e === "refract") refractionShed = false;
    e === `theme` && (Zv = $v()),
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
        services: (My?.services?.() ?? d.SERVICES).filter(name=>name!=="gpsLocationExternal"),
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
connectPacks({
  file: document.getElementById("hdPackFile"), list: document.getElementById("hdPacks"),
  status: document.getElementById("hdPackStatus"), remove: document.getElementById("hdPackRemove"),
}, {
  onChange(packs) { hdOverlay.tiles.setPacks(packs); hdOverlay.reset(); },
  onAdded() { Ry.set("hdLanePaint", true); },
});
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
  if (Pb?.dataset.notice && !Pb.hidden && t !== 2e4) return;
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
    services: (My?.services?.() ?? d.SERVICES).filter(name=>name!=="gpsLocationExternal"),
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
  getLaneSummary: () => {
    const current = roadLaneStatus.diagnostics || "추정 차로 –/– · 신뢰도 –";
    return laneTrial.frames ? `${current} · 안정 추정 ${laneTrial.trusted}/${laneTrial.frames}` : current;
  },
  getHdLaneSummary: () => $.hdLanePaint === true ? laneTrial.hdSummary() : "",
  getQuality: () => $.quality,
  applyQuality: applyRenderQuality,
});
bindUpdates(() => updateAllowed(Ny, My?.state, zv.get("carState")?.vEgo,
    streamAge("carState", performance.now()), My?.paused), window, document,
  version => { updateNotice = `새 버전 ${version} · 화면을 길게 눌러 받을 수 있습니다.`; });
document.getElementById(`btnSnap`).addEventListener(`click`, Uy),
  document.getElementById(`btnSnapSheet`).addEventListener(`click`, Uy),
  (document.getElementById(`appVersion`).textContent =
    `당근 TM ${appVersion}`),
  (window.__cvBack = () =>
    phonePanel.visible ? (phonePanel.close(), !0) : !Ry.sheet.hidden && (Ry.menu.back(), !0)),
  Ly(),
  setInterval(() => {
    let e = $v();
    (e !== Zv || skyLook().step !== skyStep) && ((Zv = e), Ly());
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
// Recording, replay and the old controls stay as developer tools: ?dev=1
document.documentElement.toggleAttribute("data-dev", Fv.get("dev") === "1");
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
function observedLaneCenter(distance) {
  return eb.count>1 && distance<=Z[eb.count-1] ? ab(eb,distance) : null;
}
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
  pb.misses = t.length ? 0 : pb.misses + 1;
  pb.hosts = t;
  Ry.setFound(`done`, t, $.host);
  // A connection that came up during the search stays.
  if (My?.state === "live" && Ny === "live") return;
  const n = pickHost(t, My?.host || $.host);
  if (n && !(Ny === "live" && My?.host === n) && (pb.manual || Ny === "live")) _b(n);
};
function gb(e, t) {
  if (Ny !== "live" || e.state === "live") {
    (pb.downSince = 0), (pb.misses = 0), (pb.hosts = []);
    return;
  }
  pb.downSince || (pb.downSince = t);
  !My?.paused && scanDue({ now: t, last: pb.last, downSince: pb.downSince, misses: pb.misses, everLive: Py }) && hb(!1);
}
function _b(e) {
  ($.host = e),
    Ae("host", e),
    (pb.hosts = []),
    (pb.downSince = 0),
    Iy("live", { host: e }),
    Ry.refresh(),
    showMapNotice();
}
const simBar = document.getElementById("simBar");
const tourStop = document.getElementById("tourStop");
tourStops.forEach(([title],i)=>tourStop.add(new Option(title,String(i))));
tourStop.addEventListener("change",()=>{
  if(Ny!=="sim" || !tourStop.value)return;
  const index=Number(tourStop.value);
  tourStop.value="";
  if(tourStops[index])Iy("sim",{tour:index});
});
function toggleSim() {
  if (Ny !== "sim") Iy("sim");
  else Iy("live"), Ry.refresh(), showMapNotice();
}
// Both ways out of a picture that is not the road now lead to the comma.
const leavePlay = () => { Iy("live"), Ry.refresh(), showMapNotice(); };
document.getElementById("simExit").addEventListener("click", leavePlay);
for (const [id, seconds] of [["playBack", -10], ["playOn", 10]])
  document.getElementById(id).addEventListener("click", () => {
    if (Ny !== "replay") return;
    My.skip(seconds);
    Bv.reset(), modelFrames.reset(), cutIn.reset();
  });
document.getElementById("panelPlay").addEventListener("change", event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  phonePanel.close();
  Iy("replay", { file });
});
const playText = document.getElementById("playText");
function updatePlayBar() {
  const shown = Ny === "sim" || Ny === "replay";
  if (simBar.hidden === shown) simBar.hidden = !shown;
  if (simBar.dataset.kind !== Ny) simBar.dataset.kind = Ny;
  const clock = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const text = Ny !== "replay" ? "시뮬레이션" : My.error ? "열 수 없는 기록 파일" : !My.rec ? "기록 읽는 중"
    : "지난 주행 " + clock(My.position) + " / " + clock(My.rec.duration);
  if (playText.textContent !== text) playText.textContent = text;
}
const vb = new ConnectCard({ parse: Oe, onHost: _b, onSim: toggleSim });
// A drive to look at later: at most ten minutes, kept on this phone only.
const signalPictures = new SignalPictures(document.getElementById("optSignalPictures"));
const driveRecord = { seconds: 600, bytes: 15e7, bar: document.getElementById("recBar"), text: "" };
function toggleRecord() {
  if (Wv.active) return finishRecord();
  Wv.start({ source: Ny, services: My?.services?.() ?? d.SERVICES, app: appVersion });
}
async function finishRecord() {
  const taken = Wv.stop();
  updateRecord();
  if (!taken) return;
  const pictures = signalPictures.count;
  const packed = await xe(taken);
  try {
    const place = Lv ? await we.saveNative(packed) : (we.download(packed), packed.filename);
    Vy("주행 기록을 저장했습니다" + (pictures ? ` (신호등 사진 ${pictures}장)` : "") + ": " + place, 12e3);
  } catch {
    Vy("주행 기록을 저장하지 못했습니다. 저장 공간을 확인하세요.", 12e3);
  }
}
function updateRecord() {
  if (Wv.active && (Wv.elapsed >= driveRecord.seconds || Wv.bytes >= driveRecord.bytes)) finishRecord();
  if (driveRecord.bar.hidden === Wv.active) driveRecord.bar.hidden = !Wv.active;
  if (!Wv.active) return;
  const s = Math.floor(Wv.elapsed), text = "기록 중 " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  if (text !== driveRecord.text) driveRecord.bar.textContent = driveRecord.text = text;
}
// The system may end an app that is out of sight, and the record with it.
document.addEventListener("visibilitychange", () => { if (document.hidden && Wv.active) finishRecord(); });
const phonePanel = new PhonePanel({
  onRecord: toggleRecord,
  recording: () => Wv.active,
  parse: Oe,
  onHost: _b,
  host: () => My?.host || $.host,
  onSim: toggleSim,
  simulating: () => Ny === "sim",
  lastDrive: () => driveLines(driveCheck.drive),
  onBlocked: () => Vy("정차 후 길게 누르면 설정이 열립니다.", 2500),
  allowed: () => mayOpenPanel(Ny, zv.get("carState")?.vEgo, zv.age("carState", performance.now())),
});
const checkSignalReview = bindSignalReview(phonePanel, document.getElementById("reviewFile"),
  document.getElementById("reviewStatus"), () => Wv.active);
// Before the first area is requested: what is sent, and where to switch it off.
const mapNotice = "carrot-tm.map-notice";
let updateNotice = "", mapNoticeShown = false;
function showMapNotice() {
  try {
    if (localStorage.getItem(mapNotice) === "2") return;
  } catch {}
  if (Ny !== "live" || !document.getElementById("offlinePrefetch").checked) return;
  mapNoticeShown = true;
  document.getElementById("toast").dataset.notice = "map";
  Vy("주변 지도와 날씨를 받으려고 현재 구역 좌표를 100 m 단위로 지도 서버(OpenStreetMap)에, 약 5 km 단위로 날씨 서비스(Open-Meteo)에 보냅니다. 정차 중 화면을 길게 누르면 끌 수 있습니다.", 2e4);
}
function noteDeparture(ego, now) {
  const age = zv.age("carState", now);
  const show = leadAway.update({
    speed: ego?.vEgo, ready: !!ego?.speedKnown && age >= 0 && age < 500 && ego.gear && !["P", "R", "N"].includes(ego.gear),
    lead: zv.get("radarState")?.leadOne, age: zv.age("radarState", now),
  }, now);
  if (show && !awayShown) chime.play();
  awayShown = show;
}
function checkDrive(hd, modelAge, now) {
  if (Ny !== "live") return;
  const car = zv.age("carState", now) < 1500 ? zv.get("carState") : null;
  const ended = driveCheck.sample({
    connected: modelAge < 1500 && !!car, speed: Math.abs(car?.vEgo ?? 0), parked: it(car)?.gear === "P",
    thermal: phoneDiagnostics.heat, limited: phoneDiagnostics.limited, lanes: hd.status, camera: vehicleCamera.working(now), marks: vehicleCamera.marks,
  }, now);
  if (ended) Vy(driveNote(driveCheck.drive), 12e3);
}
function yb(e, t, now) {
  t && (Py = !0);
  const connected = Ny !== "live" || Py || e.state === "live" || e.state === "open";
  const host = My?.host || "";
  const kind = connectKind({ now, since: pb.downSince || now, connected, hosts: pb.hosts, host, canFind: fb() });
  vb.set(kind, pb.hosts, host);
  updatePlayBar();
}
var bb = 0;
var xb = !1;
var Sb = 0;
var Cb = 0;
var wb = 0;
var Tb = 0;
var Eb = 0;
const pace = new FramePace();
for (const name of ["pointerdown", "pointermove"]) Wy.addEventListener(name, () => pace.touch(performance.now()), { passive: true });
// Standing in P, nothing connected yet, or a small window over another app.
const littleMoves = () => smallWindow.small || Ny !== "sim" && (!!wy.parkedView || vb.visible);
function Db(e) {
  if (xb && ((bb = requestAnimationFrame(Db)), pace.due(e, { limit: iy, quiet: littleMoves(), warm: thermalEffects !== d.QUALITY.levels.high }))) {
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
const usableRoadEdge = edge => edge && edge.xf.length>1 && edge.std<=d.NOISE.edgeMaxStd;
function Ob(e) {
  if (tb.count < 2) return null;
  const t=e?.edges;
  if(!t?.some(usableRoadEdge))return null;
  return t.length
    ? (e) => {
        let n = ob(e),
          r = null,
          i = null;
        for (let a of t) {
          if(!usableRoadEdge(a))continue;
          let t = Mt(a, e) - n;
          t > 0 ? (r = r === null ? t : Math.min(r, t)) : (i = i === null ? t : Math.max(i, t));
        }
        return { left: r, right: i };
      }
    : null;
}
// Presentation only: no lane, edge or vehicle here was ever measured.
const emptyRoad = (() => {
  const xf = Array.from({ length: 33 }, (_, i) => i * 5);
  const line = (y, more) => ({ xf, yl: xf.map(() => y), zu: xf.map(() => d.GROUND_LIFT_M), ...more });
  return {
    lanes: [5.25, 1.75, -1.75, -5.25].map(y => line(y, { prob: 0.9 })),
    edges: [line(5.7, { std: 0.1 }), line(-5.7, { std: 0.1 })],
    path: null,
  };
})();
// The simulation shows what recognition adds: someone on the pavement, a rider at the edge.
// Anything that can appear on the road is prepared in the background, right after the start.
// Otherwise the picture stops for a moment when the first pedestrian or bridge comes up.
function prepareScene() {
  roadUserFigures ??= new RoadUserFigures(ty.scene, ey().roadUser);
  while (roadUserFigures.pool.length < 2) roadUserFigures.add();
  const begin = () => { firstDraw.begin(); rehearseSimulation(); };
  bendScene(ty.scene, ty.terrainLift);
  ty.renderer.compileAsync(ty.scene, ty.camera).then(begin, begin);
}
// Code is slow the first time it runs. A short drive that nobody sees, in small pieces.
function rehearseSimulation(left = 24) {
  if (Ny === "sim" || left <= 0) return;
  rehearsal ??= new ge({ push() {} }, { tracks: $.tracks });
  if (left === 24) new SimulationMap(te, w).prepare(300);
  else for (let i = 0; i < 5; i++) rehearsal.step(.01), rehearsal.emitDue();
  setTimeout(rehearseSimulation, 40, left - 1);
}
let rehearsal = null;
const firstDraw = new FirstDraw(ty.scene);
ty.beforePicture = () => firstDraw.step();
setTimeout(prepareScene, 400);
function demoUsers(now, road) {
  const person=My.crossing?.pedestrian();
  if(person){
    const point=My.toEgo(My.crossing.at+10,person.yl);
    return [{...person,xf:point.xf,yl:point.yl}];
  }
  const edge = road?.edges?.[1];
  if (!edge) return Ay;
  return [["person", 1.6, 46, 0], ["person", 2.3, 46, 1.4], ["bike", -.6, 71, 30]].map(([kind, side, loop, start], id) => {
    const xf = loop - ((Vv + start) % loop) + (id === 1 ? .7 : 0);
    return { id, kind, along: id === 0 ? 1.3 : id === 1 ? -1.3 : 4, xf, yl: Mt(edge, xf) - side, opacity: .8 * Math.min(1, Math.max(0, (40 - xf) / 4)) };
  }).filter(user => user.opacity > 0 && user.xf > 1 && onTownStreet(My.ego.s + user.xf));
}
const weatherLine = document.getElementById("weatherLine");
function updateWeatherLine(now) {
  const at = weatherOn() ? Xv.view(now, !0, Jv) : null;
  const text = at?.label ? `날씨: ${at.label} ${Math.round(at.tempC)}°C · ${at.timeText} 기준 · Open-Meteo.com (CC BY 4.0)` : "";
  if (weatherLine.textContent !== text) weatherLine.textContent = text;
}
const roofPoint=new W(), roofPixel={}, leadBox={};
function leadPixelY(x,y,h) {
  return ty.project(Xe(x,y,h,roofPoint),roofPixel)?.y;
}
function leadScreen(car) {
  const p=ty.project(nb,rb);
  if(Ny==="live" && p && car.xf<30) {
    const box=leadEnvelope(leadBox,car,leadPixelY);
    if (box.bottom!=null && box.bottom<ty.height) p.y=Math.max(p.y,box.bottom);
  } else leadBox.top=null;
  return p;
}
function leadRoof(car){
  if (!(car.bodyHeight>0 && car.bodyLength>0)) return null;
  // Same rear-bumper origin as the traffic mesh. Include the high front
  // edge for vans and trucks and use independent projection scratch space.
  let top=Infinity;
  for (let i=0;i<2;i++){
    const depth=i*car.bodyLength;
    Xe(car.xf+depth*Math.cos(car.yaw),car.yl+depth*Math.sin(car.yaw),car.bodyHeight,roofPoint);
    const p=ty.project(roofPoint,roofPixel);
    if(p) top=Math.min(top,p.y);
  }
  return Number.isFinite(top)?top:null;
}
function projectHeldLead(lead,frame) {
  frame.roof=null;
  frame.viewWidth=ty.width;
  frame.viewHeight=ty.height;
  frame.egoTop=ty.egoTop(hy.dims);
  Xe(lead.anchorXf ?? lead.t,lead.yl,0,nb);
  return ty.project(nb,rb);
}
const stoppedNeighbours=new Map();
function kb(e) {
  let t = Sb ? Math.min(0.1, (e - Sb) / 1e3) : 1 / 60;
  Sb = e;
  if(Ny==="sim" && My instanceof ge && My.state==="running") My.tick(e);
  let n = it(zv.get(`carState`));
  n && Dy && (n.gear = Dy), Dm(Ty, n, zv.age(`carState`, e), e);
  // With the surroundings on screen, a parked car stays on the map.
  // Until the first data: an empty road with the own car on it.
  const waiting = Ny === "live" && !Py;
  let r = Ey ? Ey === `1` : Ty.parked && !parkedMap.on && !waiting;
  ty.setParked(r), ty.setReverse(!r && Ty.reverse);
  let i = ty.reverseLevel,
    a = ty.sceneLevel * (1 - i);
  ny.setLevel(a), ry.setLevel(a), hy.setSceneLevel(ty.sceneLevel);
  syncLaneStream();
  // Keep the camera's parking hysteresis separate from live HUD freshness.
  if (Ny === "live" && streamAge("carState", e) >= d.SHOWCASE.freshMs) n = null;
  const modelClock = laneClockNow();
  // A live socket can keep resending the same frozen camera model.
  const modelAge = Ny === "live" ? ageAt(modelFrames.frameAt,e) : zv.age("modelV2",e);
  const sampled = Uv.sample(e);
  const painted = laneDisplay.paint(sampled, modelClock) || (waiting ? emptyRoad : null);
  let o = painted === emptyRoad ? emptyRoad : painted ? sampled : null;
  cb(o),
    (ny.kerbsOn = thermalEffects.scenery !== "off"),
    (ny.crossOpening=Ny==="live" && mapScenery.placed.visible && !mapScenery.underground &&
      modelAge<200 ? matchedCrossing(mapScenery.guide.state,ny.mouths) : null),
    (ny.divider=dividerEvidence(mapScenery.guide.state,Ny==="live" && mapScenery.placed.visible &&
      !mapScenery.underground && !waiting && modelAge<200)),
    (ny.centreOn = $.centreLine !== !1 && ny.divider!==false);
  const preview = Ny==="sim" ? structurePreview(My) : null;
  ny.bridgeSpan = preview ? preview.bridge : (Ny !== "live" || modelAge < d.STALL.fadeMs) && mapScenery.placed.visible && !mapScenery.passageState?.confirmedInside
    ? ownSpan(mapScenery.guide.state) : 0;
  const nextSpan=Ny==="live" && !waiting && modelAge<200 && mapScenery.placed.visible &&
    !mapScenery.underground && !mapScenery.passageState ? bridgeAhead(mapScenery.guide.state) : null;
  ny.bridgeStart=nextSpan?.distance??0;
  if(nextSpan)ny.bridgeSpan=Math.min(120,nextSpan.ref.end);
  const validGrade = painted && !waiting && (Ny !== 'live' || modelAge<d.STALL.fadeMs);
  ny.grade.value += ((validGrade ? ny.gradeTarget || 0 : 0)-ny.grade.value)*(1-Math.exp(-t*3));
  const terrain = validGrade ? (preview?.slope ?? ny.gradeTarget ?? 0) : 0;
  const far = validGrade ? (preview?.farSlope ?? ny.farTarget ?? 0) : 0;
  const blend = 1-Math.exp(-Math.min(.1,t)*2.4);
  ty.terrainLift.value += (terrain-ty.terrainLift.value)*blend;
  ty.terrainLift.far.value += (far-ty.terrainLift.far.value)*blend*.9;
  ny.bridgeAmount += (Number(ny.bridgeSpan>0)-ny.bridgeAmount)*(1-Math.exp(-Math.min(.1,t)*5));
  let s = Bv.traffic(tb.count > 1 ? ob : null);
  const demoRoad=Ny==="sim" && My instanceof ge && !!painted && !My.paused;
  ny.busGuide = (Ny==="live" || demoRoad) && !waiting && modelAge<200 && mapScenery.placed.visible &&
    !mapScenery.underground && !laneChangeActive(e) && !Ty.reverse ? mapScenery.guide.state : null;
  ny.branchOpening = (Ny==="live" || demoRoad) && !waiting && modelAge<200 && !ny.crossOpening && mapScenery.placed.visible && !mapScenery.underground ? branchMouth(mapScenery.guide.state,ny.mouths) : null;
  ny.coast = (Ny==="live" || demoRoad) && !waiting && modelAge<200;
  ny.edgeSpeed=Ny==="live" && ny.coast && n?.speedKnown && !Ty.reverse &&
    !laneChangeActive(modelClock) && streamAge("carState",e)<200 ? n.vEgo : NaN;
  (ny.traffic = ny.centreOn ? s : null), ny.update(painted, t, laneObservation);
  const street=Ny==="sim" && My instanceof ge && citySection(My.ego.s) && !!painted;
  const routeMix=Ny==="sim" && My instanceof ge && painted ? tourWeight(My.ego.s) : 0;
  if(!street && routeMix>0)joinStreet(ny,My,Z,routeMix);
  if(street) streetFrame(ny,My,qm,streetArms,simulatedScenery);
  else if(streetArms.mesh.visible || ny.surface.geometry.drawRange.count!==Infinity){
    streetArms.mesh.visible=false;
    ny.surface.geometry.setDrawRange(0,Infinity);
  }
  let c = Bv.sample(e, tb.count > 1 ? ob : null, Ob(o));
  if(Ny==="sim" && My instanceof ge && painted){
    c=tourTraffic(My,c,simulatedScenery);
    if(lapType(My.ego.s)===2 && My.ego.s%lapLength<675){
      highwayBands.mesh.visible=false;
      courtyard(My,c);
      if(n && courtMix(My.ego.s)>.5)n={...n,leftBlindspot:false,rightBlindspot:false};
    }else{
      mergeCar(My,c);
      highwayFrame(highwayBands,My,qm,c,ny);
    }
  }else highwayBands.mesh.visible=false;
  if(n && street && lapType(My.ego.s)===1 && cityGuide(My.ego.s%lapLength)){
    // The sensor demo drives three parallel tracks. Only the cars actually
    // sharing the simulated street should illuminate its blind spot panels.
    const adjacent=side=>c.some(car=>!car.oncoming&&car.opacity>.55&&car.xf>-9&&car.xf<2 &&
      Math.abs(car.yl-side*3.5)<1.35&&Math.cos(car.streetYaw??car.demoYaw)>.9);
    n={...n,leftBlindspot:adjacent(1),rightBlindspot:adjacent(-1)};
  }
  const liveRoad = Ny === "live" && My?.state === "live" && !My.paused;
  // A missing speed sample cannot establish a standstill for video trials.
  const stopped = liveRoad && n?.speedKnown && Math.abs(n.vEgo) <= .25 && streamAge("carState", e) < 500;
  const laneClock = performance.now();
  const measuredYaw=passageYawRate(zv.get("livePose"),zv.age("livePose",laneClock));
  vehicleCamera.studyLanes=liveRoad && ny.edgeSpeed>=4 && !ny.crossOpening && !ny.branchOpening &&
    !mapScenery.underground && Math.abs(terrain)<.035 && Math.abs(measuredYaw)<.06 && modelAge<120
    ? laneObservation?.lanes : null;
  vehicleCamera.displayInterval=liveRoad?ty.frameAvg:0;
  vehicleCamera.update(c, liveRoad ? My.host : "",
    thermalEffects === d.QUALITY.levels.low ? "low" : thermalEffects === d.QUALITY.levels.medium ? "medium" : "high",
    Ny === "live" && !stopped, n?.vEgo ?? 0, liveRoad ? measuredYaw : NaN);
  signalPictures.update(liveRoad && n?.speedKnown ? vehicleCamera.video : null, { recording: Wv.active, speed: Math.abs(n?.vEgo ?? 0),
    road: mapScenery.guide.state, frame: vehicleCamera.frameStamp }, (row, at) => Wv.active && Wv.add(row, at), e);
  parkedBodies(stoppedNeighbours,c,liveRoad && n?.speedKnown && streamAge("carState",laneClock)<200 ? n.vEgo : NaN,laneClock);
  if(demoRoad && !street && modelAge<200) for(const car of c)trafficMotion(car,laneClock);
  if(liveRoad && modelAge<200) for(const car of c){
    trafficMotion(car,laneClock);
    if(n?.speedKnown && streamAge('carState',laneClock)<200 && !Ty.reverse && Math.abs(measuredYaw)<.08)
      restBody(car,vehicleCamera.fusion.evidence.get(car.id),laneClock,n.vEgo);
  }
  if(liveRoad && modelAge<200 && n?.speedKnown && !Ty.reverse && Math.abs(measuredYaw)<.12)
    sideMotion(ty.sideBodies??=new Map(),c,laneClock);
  else ty.sideBodies?.clear();
  if(liveRoad && modelAge<150 && streamAge("carState",laneClock)<180 && n?.speedKnown &&
      !Ty.reverse && !laneChangeActive(laneClock) && !ny.crossOpening && !ny.branchOpening &&
      Math.abs(measuredYaw)>=.12 && Math.abs(measuredYaw)<.34)
    bendNeighbour(ty.bendBodies??=new Map(),c,laneClock,observedLaneCenter,measuredYaw);
  else ty.bendBodies?.clear();
  if (Ny === 'sim' && My instanceof ge) My.styleDemo(c);
  if (trafficPlan.active) {
    trafficPlan.update(e, Ny, stopped, c, my.limit, d.MAX_RANGE_M, o, Mt);
  }
  let l = ty.vehicleLevel * (1 - i),
    quiet = Ny === "live" ? modelAge : 0,
    // Old positions are never left standing as if they were live.
    u = quiet > d.STALL.showMs ? Ay : l >= 0.999 ? c : l <= 0.01 ? Ay : c.map((e) => ({ ...e, opacity: e.opacity * l })),
    f = my.update(Ny==="sim" && My instanceof ge && painted && l>.999
      ? upperTraffic(My,mapScenery,u,deckHeight) : u, sb, t, validGrade ? o?.lanes : null);
  const braking = leadBrake.update(zv.get("radarState")?.leadOne, zv.age("radarState", e), e);
  const tunnelLight = !!mapScenery.passageState?.interiorLighting;
  // Only on the drawing of the very car that was measured.
  leadBrakeGlow.update(f?.lead === 1 && Math.abs(f.xf - leadBrake.distance) < 4 ? (f.lampRise ? Math.min(1,braking*1.12) : braking) : 0, f, f && my.tailShape(f),
    Zv === "dark" || tunnelLight, at => Xe(f.xf, f.yl, 0, at), ny.wet.value);
  const lampsOn = Zv === "dark" || tunnelLight;
  const ownSignal = !!(n?.leftBlinker || n?.rightBlinker) || (Ny === "live" ? laneChangeActive(e) : ot(zv.get("lateralPlan")).state >= 2);
  const joining = cutIn.update(u, tb.count > 1 ? ob : null, { speed: n?.vEgo ?? 0, steady: !Ty.reverse && !ownSignal }, e);
  cutInWay.update(joining && u.find(car => car.id === joining.id), tb.count > 1 ? ob : null, n?.vEgo ?? 0, t, (xf, yl, at) => Xe(xf, yl, d.GROUND_LIFT_M + .012, at));
  const demoPath=street ? straightPath : routeMix>0 && o?.path ?
    {...o.path,yl:o.path.yl.map(y=>y*(1-routeMix))} : o?.path;
  ry.update(demoPath, f && f.leadBlend > 0.5 ? (f.stationGap ?? f.xf) : null, t, Vv,
    Ny === "sim" && My?.crossing ? My.crossing.pathEnd(My.ego.s) : Infinity);
  if(routeMix>0){
    bendBuffer(ry.ribbon.pos,My,routeMix);
    if(ry.arrows.mesh.visible)bendBuffer(ry.arrows.at.array,My,routeMix);
  }
  let p = modelAge,
    m = My?.connection ?? { state: `idle`, text: `` };
  const carStateAge = Ny === "live" ? streamAge("carState", laneClock) : zv.age("carState", laneClock);
  gb(m, e);
  let h = Pv(p, m, My?.recovery, Ny),
    g = h || (Ny === 'live' && streamAge('selfdriveState', e) >= 1000) ? null : at(zv.get(`selfdriveState`));
  __(Wy, "is-fading", !h && quiet > d.STALL.fadeMs && Number.isFinite(quiet));
  const people = Ny === "live" ? vehicleCamera.users.sample(e, n?.vEgo ?? 0, u, carStateAge<250 && modelAge<200 ? measuredYaw : NaN)
    : Ny === "sim" && Fv.get("people") !== "0" ? demoUsers(e, o) : Ay;
  shownUsers = people;
  if (people.length && !roadUserFigures) roadUserFigures = new RoadUserFigures(ty.scene, ey().roadUser);
  roadUserFigures?.update(people, h || quiet > d.STALL.fadeMs ? 0 : l, (xf, yl, at) => Xe(xf, yl, 0, at), t);
  ry.setEngaged(!!g?.enabled);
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
      // Trees are a backdrop like the hills: off the road, never on a mapped street or
      // in a house and, on a real road, never on the side the oncoming lanes may be.
      // Cars and people are only ever drawn when they were observed.
      mode: thermalEffects.scenery === "off" || street && My.ego.s%lapLength<430 ? "off" : "trees",
      limitKph: null,
      blocked: mapScenery.placed.visible ? (forward, left) => (preview && (structureZone(My.ego.s+forward) || onMotorway(My.ego.s+forward,left))) || mapScenery.onStreet(forward, left) || mapScenery.inHouse(forward, left) : null,
      closed: Ny === "sim" ? _v(fy, null, t) : { ..._v(fy, h ? null : s, t), left: !0 },
    }),
    !h && n && ((Vv = (Vv + n.vEgo * t) % Hv), ny.setTravel(Vv, n.vEgo, t),
      Number.isFinite(n.steerDeg) &&
        ty.hills.turn((n.vEgo * t * Math.tan((n.steerDeg / (Oy.steerRatio || 15)) * Math.PI / 180)) / santaFe.wheelbase));
  ty.backdrop.move(h || !n ? 0 : n.vEgo * t, h || !Number.isFinite(n?.steerDeg) ? 0 : (n.vEgo * t * Math.tan((n.steerDeg / (Oy.steerRatio || 15)) * Math.PI / 180)) / santaFe.wheelbase, t);
  const overhead = fallingHere();
  ty.mist = weatherHaze(overhead,tunnelLight || h,ty.mist ?? 0,t);
  ty.scene.fog.far = d.FOG_FAR - ty.mist*30;
  // Without an answer of the weather service some fair weather clouds are only scenery.
  ty.backdrop.setting({ raining: !!overhead.kind, cover: overhead === dry ? .32 : overhead.cloud, night: Zv !== "light", tunnelLight, low: thermalEffects === d.QUALITY.levels.low }, t);
  ty.backdrop.setCity(mapScenery.placed.visible ? mapScenery.city : Ny === "live" ? 0 : null, t);
  const exposureBias = liveRoad ? vehicleCamera.exposure?.bias(mapScenery.passageState,e) ?? 0 : 0;
  const envelope=lightWindow(ny.lightCache??={},mapScenery.passageState,n?.speedKnown?n.vEgo:NaN,t,(liveRoad || demoRoad) && carStateAge<300);
  const eye = Math.max(0,Math.min(1,portalLight(ny.portals.value,envelope,t)+exposureBias));
  const fixture=mapScenery.passage.fixture;
  if(fixture)fixture.value+=(fixtureContrast(n?.vEgo,(liveRoad || demoRoad) && n?.speedKnown && carStateAge<300)-fixture.value)*(1-Math.exp(-Math.min(t,.1)*4));
  const adapted = portalAdapt(eye,mapScenery.passageState,n?.vEgo);
  const rate = adapted<ny.tunnelShade.value ? 4.8 : 2.8;
  ny.tunnelShade.value += (adapted-ny.tunnelShade.value)*(1-Math.exp(-Math.min(t,.1)*rate));
  ty.sun.intensity=coveredSun(ty.sun.intensity,ny.tunnelShade.value,liveRoad?envelope:null,t);
  ny.mouths = mapScenery.mouths();
  const rainNow = falling.update(overhead, {
    shown: h || tunnelLight ? 0 : a, speed: n?.vEgo ?? 0,
    quality: thermalEffects === d.QUALITY.levels.low ? "low" : thermalEffects === d.QUALITY.levels.medium ? "medium" : "high", light: Zv === "light",
  }, t);
  ny.wet.value = surfaceWet(ny.wet.value,rainNow,t,tunnelLight || h);
  if (Ny==="live" && ty.reflectedSky) vehicleSky(paintSky.value,ty.reflectedSky,ny.wetSky.value,
    ny.tunnelShade.value,ny.wet.value,t);
  mapScenery.wet.value = ny.wet.value;
  mapScenery.wetSky.value = ny.wetSky.value;
  nightLights.update(u, lampsOn, t, ny.wet.value);
  let w = ub(h ? null : n, e);
  if (((hy.night = lampsOn), hy.update(h ? null : n, t, e, w, Oy.steerRatio), i > 0.01)) {
    let e = santaFe;
    (ky.length = e.length),
      (ky.width = e.width),
      (ky.wheelbase = e.wheelbase),
      (ky.rearAxleXf = hy.rearAxleXf);
  }
  sy.update(h ? 0 : i, n?.steerDeg ?? 0, Oy.steerRatio, ky),
    xy.setBlink(w.left, w.right);
  ty.driveOrbit.update({
    now: laneClock,
    driving: !h && !r && !Ty.reverse && n?.gear !== 'P' && n?.gear !== 'R',
    automatic: $.automaticCamera !== false,
    car: zv.get('carState'), carAge: carStateAge,
    model: zv.get('modelV2'), modelAge,
  });
  const passage = mapScenery.passageState;
  // Distant scenery, never a measured hillside or an obstruction.
  const relief = passage?.kind===4 && !passage.held && passage.entry<210 && passage.exit>0
    ? Math.min(1,Math.max(0,(210-passage.entry)/140)) : 0;
  ty.hills.mesh.scale.y += (1+relief*.65-ty.hills.mesh.scale.y)*(1-Math.exp(-t*1.5));
  const down = passage && (passage.kind === 4 || passage.kind === 5) && passage.exit > -20 &&
    !ty.driveOrbit.touching && Math.abs(ty.driveOrbit.yaw)<35 ? Math.min(1,Math.max(0,(75-passage.entry)/42)) : 0;
  ty.insideView += (down-ty.insideView)*(1-Math.exp(-Math.min(.1,t)*4));
  const contextGuide=mapScenery.placed.visible && !mapScenery.guide.state?.unsure ? mapScenery.guide.state : null;
  // The display fallback of zero must not trigger stop-and-go zoom
  // while the vehicle speed is missing from a live packet.
  const viewSpeed=n?.speedKnown && carStateAge>=0 && carStateAge<500 ? n.vEgo : NaN;
  const autoView=!waiting && !r && !h && !Ty.reverse && !down && ty.driveOrbit.automatic &&
    !ty.driveOrbit.touching && laneClock>=ty.driveOrbit.manualUntil &&
    Number.isFinite(viewSpeed) && laneDisplay.fresh(modelClock);
  const inChange=autoView && laneChangeActive(laneClock);
  const pathBend = autoView && eb.count>2 && !inChange ?
    (street ? tourBend(My,viewSpeed) : curvePreview(sb,viewSpeed,Z[eb.count-1])) : 0;
  const nearBend=Ny==="live" && autoView && !inChange && modelAge<200 && eb.count>2 ?
    doubleBend(pathBend,sb,Z[eb.count-1],viewSpeed,zv.get("carState")?.steeringAngleDeg,measuredYaw) : pathBend;
  const rawBend=autoView && !inChange ? fusedBend(nearBend,viewSpeed,
    zv.get("carState")?.steeringAngleDeg,Oy.steerRatio || 15,
    santaFe.wheelbase,measuredYaw) : 0;
  const cameraCue=curveMemory(ty.contextView.curveHold??={},rawBend,measuredYaw,laneClock,
    Ny==="live" && autoView && !inChange && modelAge<200 && viewSpeed>2);
  const framingCue=liveRoad && autoView && !inChange && modelAge<160 &&
    ny.tracksKnown && !ny.crossOpening && !ny.branchOpening && eb.count>4 ?
    exitGaze(cameraCue,sb,Math.min(d.REF_MAX_M,Z[eb.count-1]),viewSpeed,measuredYaw) : cameraCue;
  const bend=gazeBend(ty.contextView,t,framingCue,viewSpeed,autoView && !inChange);
  laneGlance(ty.contextView,t,inChange,inChange ? ot(zv.get("lateralPlan")).dir : 0);
  adaptView(ty.contextView,t,viewSpeed,bend,contextGuide?.events,autoView);
  if (ty.driveOrbit.touching || laneClock<ty.driveOrbit.manualUntil) ty.contextView.arc=0;
  else previewYaw(ty.contextView,t,viewSpeed,bend,autoView && !inChange);
  hy.roadWet=ny.wet.value;
  hy.pool(t,validGrade && !Ty.reverse && !inChange && eb.count>2 ? observedLaneCenter : null,Z[eb.count-1]);
  const turnStrength=autoView && !inChange ? cornerStrength(viewSpeed,bend,n?.steerDeg,measuredYaw) : 0;
  cornerView(ty.contextView,t,turnStrength,ty.driveOrbit.touching ||
    laneClock<ty.driveOrbit.manualUntil || !ty.driveOrbit.automatic,
    turnStrength<0 && crossingNearRight(mapScenery,contextGuide));
  roadFraming(ty.contextView,t,viewSpeed,inChange,down,ty.height>ty.width,
    autoView || (down>0 && !waiting && !h && !r && ty.driveOrbit.automatic &&
      !ty.driveOrbit.touching && laneClock>=ty.driveOrbit.manualUntil));
  const spread=curveLens(ty.contextView,t,bend,viewSpeed,ty.height>ty.width,autoView && !inChange);
  const turnMouth=ny.crossOpening || (ny.branchOpening?.[turnStrength>0?2:3]?ny.branchOpening:null);
  const parkingView=accessView(ty.contextView,t,viewSpeed,autoView && !inChange && (liveRoad || demoRoad),
    mapScenery.placed.visible && mapScenery.onAccess && !mapScenery.underground);
  const crossLift=turnMouth && autoView && !inChange && Math.abs(turnStrength)>.05
    ? Math.min(1,Math.max(0,(32-turnMouth[0])/22))*Math.abs(turnStrength)*.045 : 0;
  ty.contextView.crossLift=autoView ? (ty.contextView.crossLift||0)+
    (crossLift+.16*parkingView-(ty.contextView.crossLift||0))*(1-Math.exp(-t*6)) : 0;
  const ramp=rampView(ty.contextView,contextGuide,viewSpeed,t,
    (Ny==="live" || demoRoad) && autoView && !inChange && !mapScenery.underground,ty.height>ty.width);
  const lens=Ny==="live" || demoRoad ? lensTransition(ty.contextView,Math.max(spread,ramp,.095*parkingView),viewSpeed,t,autoView) : Math.max(spread,ramp);
  const zoom=(ty.baseZoom||1)/(1+lens);
  if(Math.abs(ty.camera.zoom-zoom)>.00015){
    ty.camera.zoom=zoom;ty.camera.updateProjectionMatrix();
  }
  // Sample the same centreline as the demonstration road, including
  // the portion that curves beyond the forward sensor model.
  ty.updateCamera(t, street ? My.toEgo(My.ego.s+10,0).yl : ab(tb,10),
    street ? My.toEgo(My.ego.s+d.CAMERA.lookAhead,0).yl : ab(tb,d.CAMERA.lookAhead));
  let T = ty.showcase > 0.5;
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
    modelAge < 600;
  const vehicle = zv.get("carrotMan");
  const vehicleAge = streamAge("carrotMan", laneClock);
  const gps = surroundings.position(laneClock);
  const mapFix = liveRoad && !document.hidden
    ? gps || mapPosition(null, Infinity, vehicle, vehicleAge, mapScenery.passage.independent)
    : null;
  const solarFix=liveRoad && gps && !tunnelLight && !Ty.reverse && Zv==="light" &&
    carStateAge<300 && n?.speedKnown ? surroundings.measured(laneClock,n.vEgo) : null;
  if(solarFix && (!(laneClock-dayLight.at<20000) || !dayLight.at)){
    dayLight.at=laneClock;
    dayLight.height=S_(Date.now(),solarFix.lat,solarFix.lon,dayLight);
  }
  dayVector(dayLight,ty.sun.position,sunOffset.value,solarFix?.heading,dayLight,skyGrey,t);
  const standing = [`P`, `N`].includes(n?.gear) && Math.abs(n.vEgo) < 1 && !h && !Ty.reverse &&
    carStateAge >= 0 && carStateAge < 1500 && Ny !== `sim`;
  const mapSpeed = forwardGear && carStateAge >= 0 && carStateAge < 1500
    ? (liveRoad ? surroundings.drawingSpeed(laneClock,n.speedKnown ? n.vEgo : NaN) : n.vEgo) : 0;
  networkMaps.update({
    fix: mapFix,
    // The render fallback of zero is not evidence of a stopped vehicle.
    speedMps: n?.speedKnown && (forwardGear || standing) && carStateAge >= 0 && carStateAge < 650 ? mapSpeed : NaN,
    enabled: Ny === "live" && $.scenery === "map",
    now: laneClock,
  });
  const continuingPassage = Ny === "live" && mapScenery.passageState?.confirmedInside &&
    (carStateAge >= 650 || forwardGear) && !Ty.reverse;
  // Lane marks that fade for a moment must not take the streets with them.
  if (roadActive || standing) parkedMap.roadAt = laneClock;
  const lasting = forwardGear && !h && !T && laneClock - parkedMap.roadAt < 1500;
  const useSceneryMap = !!preview ||
    (roadActive || standing || lasting || continuingPassage) && !Ty.reverse && $.scenery === "map";
  const sceneryPose = !useSceneryMap
    ? null
    : simulatedScenery
      ? simulatedScenery.pose(My?.ego)
      : steadyPose.update([
        surroundings.pose(laneClock, mapSpeed),
        mapPose(null, Infinity, vehicle, vehicleAge, mapSpeed),
        // Historical recordings (including our bundled map demo) may have
        // only a vehicle pose here. No live subscription or route guidance.
        Ny === "replay" ? mapPose(zv.get("carrotNavi"), streamAge("carrotNavi", laneClock),
          null, Infinity, mapSpeed) : null,
      ], mapSpeed, laneClock, liveRoad ? measuredYaw : NaN);
  // Still in the parked view: the streets of the simulation are ready before the drive begins.
  if (simulatedScenery && !sceneryPose && $.scenery === "map" && My?.ego?.s > 30) simulatedScenery.prepare(My.ego.s);
  mapScenery.update({
    mist:liveRoad ? ty.mist : 0, cover:liveRoad && overhead!==dry ? greyShare(overhead) : 0,
    workBudget:sceneryBudget(ty.frameAvg,phoneDiagnostics.effectiveQuality==="low",liveRoad),
    enabled: useSceneryMap,
    demo: preview?.tunnel,
    trackPassage: Ny === "live",
    motion: passageMotion.at(laneClock),
    yawRate: measuredYaw,
    now: laneClock,
    dt: t,
    theme: Zv,
    low: phoneDiagnostics.effectiveQuality === "low",
    speed: mapSpeed,
    viewCone: autoView && ty.camera.aspect>0 && ty.camera.zoom>0 && Math.abs(ty.driveOrbit.yaw)<3
      ? Math.tan(ty.camera.fov*Math.PI/360)*ty.camera.aspect/ty.camera.zoom : null,
    pose: sceneryPose,
    observedLeft: observedLaneCenter,
    wideStreet: liveRoad && modelAge<250 && ny.laneCount>=3,
  });
  if(garageSignal(ty.garage??={},laneClock,mapScenery.placed.visible?mapScenery.garageDistance:null,!!mapFix,
      liveRoad && useSceneryMap && forwardGear && viewSpeed>=0 && viewSpeed<6 && !continuingPassage))
    Vy("위치 신호 대기 중 · 지하 내부 지도 없음",2500);
  turnLine.show(forwardGear && !h && !Ty.reverse && !T && carStateAge < 1500
    ? (Ny==='sim' && (lapType(My.ego.s)===2 && My.ego.s%lapLength>=395 && My.ego.s%lapLength<640 ||
        lapType(My.ego.s)===0 && My.ego.s%lapLength>=375 && My.ego.s%lapLength<510) ? null :
        (Ny==='sim' ? (My.crossing?.waiting ? {text:"횡단보도 정차",arrow:"right",toward:"",near:true} : demoTurn(My?.ego?.s)) : null) ?? primaryTurn(turnGuide(vehicle, vehicleAge, n.vEgo, mapScenery.placed.visible && !mapScenery.guide.state?.unsure ? mapScenery.guide.state?.events : []), mapScenery.passageState)) : null);
  if (standing && mapScenery.placed.visible) parkedMap.seenAt = laneClock;
  parkedMap.on = standing && laneClock - parkedMap.seenAt < 3000;
  const changingLanes = laneChangeActive(laneClock);
  const laneHint = roadActive ? roadLaneStatus.estimator.mapPrior(modelClock, changingLanes) : null;
  const hd = hdOverlay.sample(
    $.hdLanePaint === true && roadActive, laneClock, mapScenery.passageState, laneHint);
  if (roadActive && Ny !== "sim") laneTrial.observe(laneFrameRevision, laneHint, hd);
  const laneGuide = roadActive && useSceneryMap && !changingLanes && mapScenery.placed.visible &&
    !mapScenery.underground && !mapScenery.guide.state?.unsure ? mapScenery.guide.state : null;
  const paintCandidate = roadLaneStatus.display({
    now: modelClock, driving: !r && !h && !Ty.reverse && carStateAge < 500 && forwardGear,
    changing: changingLanes, guideCount: null,
    bus: laneGuide?.bus,
    demo: street && lapType(My.ego.s)===1 ? cityGuide(My.ego.s%lapLength) : null,
    arrows: laneGuide?.arrows,
  }, hd);
  const branch = mapScenery.placed.visible && !mapScenery.underground ? mapScenery.guide.state : null;
  directionBoard.update(roadActive && !Ty.reverse && !h && carStateAge<500 ? branch : null,
    mapScenery.pose,mapScenery.map?.origin,Zv);
  const paintResult = branchPaint(paintCandidate,laneObservation?.lanes,branch,changingLanes,Ny==="live"?viewSpeed:0);
  hdPaint.update(paintResult, Vv);
  const paintStatus = hd.matched && !paintResult ? "suppressed" : hd.status;
  if (hdStatus.dataset.status !== paintStatus) hdStatus.dataset.status = paintStatus;
  const hdExplanation = paintStatus === "suppressed"
    ? (changingLanes ? "콤마 차선 · 차로 변경 중" : "콤마 차선 · 지도 일치 확인 중")
    : hd.resolvedByLane ? "정밀차선 · 추정 차로로 후보 확인" : hdLabels[hd.status] || "";
  if (hdStatus.textContent !== hdExplanation) hdStatus.textContent = hdExplanation;
  if (
    (T !== wy.parkedView && ((wy.parkedView = T), Wy.classList.toggle(`is-parked`, T)),
    // Drawing less on purpose is no sign of a slow phone.
    pace.relaxed || ty.adaptResolution(t, e),
    ty.render() && (phoneDiagnostics.frame(), Ny === "live" && driveCheck.frame(e)),
    f
      ? (Xe(f.xf, f.yl, 0, nb),
        xy.placeLeadTag(leadScreen(f), leadMetres(f,Ny==="sim"),
          f.rangeOpacity == null ? f.leadBlend * f.opacity : f.rangeOpacity * l,
          f.rangeOnly || f.handoff, f.vehicleType, xy.approach.update({
            id: f.id, metres: f.xf, speed: n?.vEgo, leadSpeed: f.vAbs,
            // Colour only a distance the radar has just measured, never an estimate.
            measured: !h && !f.rangeOnly && !f.handoff && !!f.observation?.radar && !f.observation.lost &&
              e - f.observation.last < 300,
          }, e), { trackId:f.id, anchorXf:f.xf, roof:leadBox.top??leadRoof(f), yl:f.yl, viewWidth: ty.width, viewHeight:ty.height, egoTop: ty.egoTop(hy.dims) }))
      : (xy.approach.reset(), h || T || Ty.reverse ? xy.presence.reset() : 0, xy.placeLeadTag(null)),
    e - Cb > 50 &&
      ((Cb = e),
      noteDeparture(h ? null : n, e),
      xy.update({
        ego: n,
        // A message of the comma always comes first.
        sd: awayShown && !(g?.alertText1 || g?.alertText2) ? { ...g, ...awayNote } : g,
        carSignal:
          !h && zv.age(`longitudinalPlan`, e) < 1500 ? gt(zv.get(`longitudinalPlan`)) : null,
        lc: zv.age(`lateralPlan`, e) < 1e3 ? ot(zv.get(`lateralPlan`)) : null,
        stale: h,
        view: T ? `parked` : i > 0.5 && Ty.reverse ? `reverse` : `driving`,
        limit: postedLimit(vehicle, vehicleAge),
      })),
    e - wb > 200)
  ) {
    (wb = e), smallWindow.update(Ny !== "live" || Py), yb(m, Number.isFinite(p), e), updateRecord(), checkDrive(hd, p, e);
    if (updateNotice && phonePanel.allowed()) Vy(updateNotice, 8e3), (updateNotice = "");
    if (phonePanel.visible && !phonePanel.allowed()) phonePanel.close();
    checkSignalReview();
    let t = vb.visible && !M_(Jy) ? Gy.getBoundingClientRect().top : 0,
      n = t > 0 ? Math.max(0, Math.round(window.innerHeight - t + 8)) : 0;
    Math.abs(n - Xy) > 1 && ((Xy = n), ty.setLift(n, !0));
    let r = zv.hz(`modelV2`, e),
      a = st(zv.get(`liveCalibration`)),
      o = (t) => (zv.age(t, e) < d.STATUS.maxAgeMs ? zv.get(t) : null);
    Oy = o_(o(`deviceState`), o(`peripheralState`), o(`liveParameters`));
    let s = weatherOn(),
      // Only a position of this drive: never the saved one of the last.
      c = Jv.savedAt && Ny === `live` ? Jv : null,
      l = T && Jy !== `mini`;
    if (s && c && !mapNoticeShown) showMapNotice(), (mapNoticeShown = true);
    Xv.update(e, s, s, c);
    updateWeatherLine(e);
    if(Ny==="sim" && $.theme==="auto" && $v()!==Zv) { Zv=$v(); Ly(); }
    easeSky(.2);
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
      weather: null,
      status: l ? s_({ device: Oy, calib: o(`liveCalibration`) ? a : null, sd: g }) : null,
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
    extra: `theme:${$.theme === `auto` ? `auto→${Zv} (sun ${Qv().toFixed(1)}°)` : Zv}  models car:${gy.car} ego:${gy.ego}${My instanceof Ke ? `  decoder:${Re ?? `-`} reconnects:${Math.max(0, My.connects - 1)} (${My.rescues} quiet) decodeErr:${My.decodeErrors}` : ``}`,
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
    driveCheck.pause();
    mapScenery.resetPose();
    surroundings.reset();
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
const smallWindow = new SmallWindow({
  row: R("smallWindowSetting"), box: R("optSmallWindow"), button: R("openSmallWindow"), root: document.documentElement,
  onOpen: () => { Ry.close(); phonePanel.close(); },
});
window.__cvPipChanged = small => smallWindow.changed(small);
window.__cvPipRejected = () => {
  R('toastText').textContent = '휴대폰 설정에서 당근 TM의 화면 속 화면을 허용해 주세요.';
  Pb.hidden = false;
};
// The app keeps the screen on by itself. In a browser the first touch does it, silently.
async function Ib() {
  if (Lv || (Nb.isEnabled && !document.hidden)) return;
  try {
    await Nb.enable();
  } catch {}
}
document.getElementById(`toastOk`).addEventListener(`click`, () => {
  Pb.hidden = !0;
  if (Pb.dataset.notice) {
    delete Pb.dataset.notice;
    try {
      localStorage.setItem(mapNotice, "2");
    } catch {}
  }
}),
  window.addEventListener(
    `pointerdown`,
    () => {
      !Lv && !Nb.isEnabled && Ib();
    },
    { passive: !0 },
  ),
  Ib(),
  showMapNotice(),
  document.addEventListener(`gesturestart`, (e) => e.preventDefault()),
  (window.__cv = {
    bus: zv,
    tracker: Bv,
    scenery: mapScenery,
    nightLights, signalPictures, falling, fallingHere, cutIn, cutInWay, leadBrakeGlow, leadBrake, leadAway, driveCheck,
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
    get laneEstimate() { return roadLaneStatus.result; },
    drive: Ty,
    reverseGuide: sy,
    panel: phonePanel,
    users: () => shownUsers,
    camera: vehicleCamera,
    figures: () => roadUserFigures,
    weather: Xv,
    firstDraw,
  });
