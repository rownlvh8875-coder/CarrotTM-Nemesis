// The camera and UI keep running independently. A slow worker previously
// started the next inference immediately after a long frame, even at the
// reduced sampling rate. Reserve idle time using worker time, not WebRTC lag.
export function cameraSchedule(limit,warm,elapsed) {
  const ms=Number.isFinite(elapsed) ? Math.max(0,Math.min(700,elapsed)) : 0;
  const budget=warm ? Math.min(limit,ms>330 ? 1 : 2) : limit;
  const interval=warm || limit<4 ? 500 : 250;
  const rest=Math.ceil(ms*(warm ? .65 : .20));
  return {budget,interval,rest};
}
