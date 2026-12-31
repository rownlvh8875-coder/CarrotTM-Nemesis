// No update URLs or file paths cross the WebView bridge.
export function updateAllowed(source, connection, speed, age, paused) {
  if (source !== "live") return true;
  if (connection !== "live") return speed == null;
  return !paused && Number.isFinite(speed) && Math.abs(speed) <= .25 && age >= 0 && age < 500;
}

export function bindUpdates(canAct, host = window, doc = document, onNew = () => {}) {
  const api = host.CarrotNative;
  if (!api?.supportsUpdates?.()) return;
  const button = doc.getElementById("appUpdate");
  const settings = doc.getElementById("btnSettings");
  button.hidden = false;
  let action = "check";
  let label = "";
  const request = next => {
    try { api.requestUpdate(next); }
    catch { host.__cvUpdate("offline"); }
  };
  host.__cvUpdate = (state, version, bytes) => {
    const mb = Math.ceil(bytes / 1000000);
    const labels = {
      check: "업데이트 확인",
      checking: "확인 중…",
      current: "최신 버전입니다",
      offline: "연결 확인 후 다시 시도",
      available: version + " 받기 · " + mb + " MB",
      downloading: "다운로드 및 검증 중…",
      ready: version + " 설치하기",
      permission: "설치 권한 허용 후 다시 누르기",
      failed: "업데이트 실패 · 다시 확인",
    };
    if (!Object.prototype.hasOwnProperty.call(labels, state)) return;
    if (state === "available" && action !== state) onNew(version);
    action = state;
    label = labels[state];
    button.textContent = label;
    button.disabled = state === "checking" || state === "downloading";
    const dot = ["available", "downloading", "ready", "permission"].includes(state);
    settings.toggleAttribute("data-update", dot);
    settings.setAttribute("aria-label", dot ? "설정 열기 · 새 버전 있음" : "설정 열기");
  };
  button.addEventListener("click", () => {
    if (button.disabled) return;
    if (!canAct()) {
      button.textContent = label + " · 정차 후 이용";
      return;
    }
    request(action);
  });
  host.__cvUpdate("check");
  request("auto");
  // The native side caches a successful lookup for twelve hours.
  doc.addEventListener("visibilitychange", () => {
    if (!doc.hidden && !button.disabled && !["ready", "permission"].includes(action)) request("auto");
  });
}
