// The camera and UI keep running independently. A slow worker previously
// started the next inference immediately after a long frame, even at the
// reduced sampling rate. Reserve idle time using worker time, not WebRTC lag.
export function cameraSchedule(limit,warm,elapsed,sustained=false) {
  const ms=Number.isFinite(elapsed) ? Math.max(0,Math.min(700,elapsed)) : 0;
  const budget=warm ? Math.min(limit,ms>330 ? 1 : 2) : limit;
  const cooling=warm && sustained;
  const interval=cooling ? 600 : warm || limit<4 ? 500 : 250;
  const rest=Math.ceil(ms*(warm ? .65 : .20));
  if (cooling) {
    // Reserve work-free time, without stretching normal pairs past the
    // optical tracker window. Existing slow-frame backoff still wins.
    return {budget,interval,rest:Math.max(rest,Math.min(700-ms,Math.ceil(ms*.85)))};
  }
  return {budget,interval,rest};
}

// A single cool reading between two warm readings should not trigger a
// burst of four-crop frames. No new user setting or hardware dependency.
export function thermalWindow(previous,medium,now) {
  const active=previous && now>=previous.since && now-previous.last<8000;
  if (!medium) return active ? previous : null;
  return {since:active ? previous.since : now,last:now};
}

// Thermal readings can flicker at the threshold. Avoid repeated model
// teardown and WASM allocation until we have six seconds of recovery.
export function coolingUntil(until,level,now){
  if(level==="low")return now+6000;
  return until>now && until-now<=6000 ? until : 0;
}
