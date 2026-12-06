const relayFreshMs = 1500;

// carrot_man.py first projects the location onto the selected route, then
// samples the route every 10 m in the heading-relative coordinate frame.
export function readRelayRoute(value) {
  if (typeof value !== 'string' || !value || value.length > 4096) return null;
  const rows = value.split(';');
  if (rows.length < 2 || rows.length > 64) return null;
  const points = [];
  let lastDistance = -10;
  for (const row of rows) {
    if (!/^-?\d{1,4}\.\d{2},-?\d{1,4}\.\d{2},\d{1,4}\.\d{2}$/.test(row)) return null;
    const [forward, right, distance] = row.split(',').map(Number);
    if (Math.abs(distance - lastDistance - 10) > 0.02 || distance > 320) return null;
    const previous = points.at(-1);
    const chord = Math.hypot(forward - (previous?.xf ?? 0), right + (previous?.yl ?? 0));
    if (chord > (previous ? 10.03 : 0.03)) return null;
    points.push({ xf: forward, yl: -right });
    lastDistance = distance;
  }
  return points;
}

export function chooseRoute({ nav, navAge, routed, relay, relayAge, navFreshMs = 3000 }) {
  if (nav?.connected && navAge >= 0 && navAge < navFreshMs) {
    const status = nav.navigationStatus;
    if (status?.offRoute || status?.guidanceActive === false) return null;
    if (routed) return { path: routed, age: navAge, fromRelay: false };
  }
  return relay && relayAge >= 0 && relayAge < relayFreshMs
    ? { path: relay, age: relayAge, fromRelay: true }
    : null;
}
