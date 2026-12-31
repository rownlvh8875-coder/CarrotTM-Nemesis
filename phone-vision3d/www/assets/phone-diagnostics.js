// Android PowerManager thermal statuses, in platform order (API 29+).
const thermalNames = ["정상", "경미", "중간", "심각", "위험", "비상", "종료 임박"];
const qualities = ["low", "medium", "high"];
const qualityNames = {low: "낮음", medium: "보통", high: "높음"};
const assetOrigin = "http://appassets.androidplatform.net";
const pollMs = 5000;
const recoveryMs = 60000;

function validStatus(value) {
  return Number.isInteger(value) && value >= 0 && value < thermalNames.length;
}

export class ThermalQuality {
  constructor() {
    this.cap = 2;
    this.status = null;
    this.lastReadAt = null;
    this.coolingSince = null;
    this.coolingCap = null;
  }

  observe(status, now) {
    this.status = validStatus(status) ? status : null;
    const gap = now - this.lastReadAt;
    if (this.status === null || gap > 2 * pollMs || gap < 0) this.coolingSince = null;
    this.lastReadAt = now;
    if (this.status === null) return;
    const target = status >= 3 ? 0 : status === 2 ? 1 : 2;
    if (target <= this.cap) {
      this.cap = target;
      this.coolingSince = null;
      return;
    }
    if (this.coolingSince === null || this.coolingCap !== target) {
      this.coolingSince = now;
      this.coolingCap = target;
    }
    if (now - this.coolingSince >= recoveryMs) {
      this.cap = target;
      this.coolingSince = null;
    }
  }

  effective(preferred) {
    const requested = qualities.indexOf(preferred);
    return qualities[Math.min(requested < 0 ? 2 : requested, this.cap)];
  }
}

// Count only completed main-scene render calls. A skipped RAF or preview render
// never increments the count. Wall time also includes foreground stalls.
export class RenderRate {
  reset(now) {
    this.since = now;
    this.frames = 0;
    this.seenFrame = false;
  }

  frame() {
    this.frames++;
    this.seenFrame = true;
  }

  sample(now) {
    const elapsed = now - this.since;
    const rate = this.seenFrame && elapsed > 0 ? this.frames * 1000 / elapsed : null;
    this.frames = 0;
    this.since = now;
    return rate;
  }
}

export function startPhoneDiagnostics({getQuality, applyQuality, getRouteSummary, getLaneSummary, getHdLaneSummary}) {
  const thermal = new ThermalQuality();
  const rate = new RenderRate();
  const settings = document.getElementById("phoneDiagnostics");
  const debug = document.getElementById("debugPhone");
  const routeSettings = document.getElementById("routeDiagnostics");
  const routeDebug = document.getElementById("debugRoute");
  const laneSettings = document.getElementById("laneDiagnostics");
  const laneDebug = document.getElementById("debugLane");
  const hdLaneSettings = document.getElementById("hdLaneTrial");
  const hdLaneDebug = document.getElementById("debugHdLane");
  let displayTimer = null;
  let pollTimer = null;
  let activeRequest = null;
  let fps = null;
  let effectiveQuality;
  let lastCeiling;

  function display() {
    const thermalLabel = thermal.status === null ? "확인 불가" : thermalNames[thermal.status];
    const profile = qualityNames[effectiveQuality];
    const capped = effectiveQuality !== getQuality();
    const summary = `휴대폰 발열 ${thermalLabel} · 적용 품질 ${profile}${capped ? " (발열 제한)" : ""}`;
    const line = `${fps === null ? "–" : fps.toFixed(1)} FPS · ${summary}`;
    if (settings.textContent !== line) settings.textContent = line;
    if (debug.textContent !== line) debug.textContent = line;
    if (getRouteSummary) {
      const route = getRouteSummary();
      if (routeSettings.textContent !== route) routeSettings.textContent = route;
      if (routeDebug.textContent !== route) routeDebug.textContent = route;
    }
    if (getLaneSummary) {
      const lanes = getLaneSummary();
      if (laneSettings.textContent !== lanes) laneSettings.textContent = lanes;
      if (laneDebug.textContent !== lanes) laneDebug.textContent = lanes;
    }
    if (getHdLaneSummary) {
      const lanes = getHdLaneSummary();
      if (hdLaneSettings.textContent !== lanes) hdLaneSettings.textContent = lanes;
      if (hdLaneDebug.textContent !== lanes) hdLaneDebug.textContent = lanes;
      hdLaneSettings.hidden = hdLaneDebug.hidden = !lanes;
    }
  }

  function refreshQuality() {
    const next = thermal.effective(getQuality());
    if (effectiveQuality !== next || lastCeiling !== thermal.cap) {
      effectiveQuality = next;
      lastCeiling = thermal.cap;
      applyQuality(next, qualities[thermal.cap]);
    }
    display();
  }

  async function readThermal() {
    const request = new AbortController();
    activeRequest = request;
    const timeout = setTimeout(() => request.abort(), 3500);
    let status = null;
    try {
      const response = await fetch("/__tm/device/thermal", {
        headers: {"X-TM-Diagnostics": "thermal"},
        mode: "same-origin", redirect: "error", credentials: "omit", cache: "no-store",
        signal: request.signal,
      });
      if (response.ok) status = (await response.json()).status;
    } catch {
      // Read failure and unsupported Android versions both surface as unknown.
    } finally {
      clearTimeout(timeout);
    }
    if (activeRequest !== request) return;
    activeRequest = null;
    thermal.observe(status, performance.now());
    refreshQuality();
    pollTimer = setTimeout(readThermal, pollMs);
  }

  function stop() {
    clearInterval(displayTimer);
    clearTimeout(pollTimer);
    activeRequest?.abort();
    activeRequest = null;
    thermal.observe(null, performance.now());
    displayTimer = null;
    fps = null;
    display();
  }

  function syncVisibility() {
    if (document.hidden) {
      stop();
    } else if (displayTimer === null) {
      rate.reset(performance.now());
      displayTimer = setInterval(() => {
        fps = rate.sample(performance.now());
        display();
      }, 1000);
      if (location.origin === assetOrigin) void readThermal();
    }
  }

  refreshQuality();
  syncVisibility();
  document.addEventListener("visibilitychange", syncVisibility);
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", syncVisibility);
  return {
    refreshQuality,
    get effectiveQuality() { return effectiveQuality; },
    /** Heat reported by Android, or null; and whether it holds the picture quality down. */
    get heat() { return thermal.status; },
    get limited() { return thermal.cap < 2; },
    frame() { if (displayTimer !== null) rate.frame(); },
  };
}
