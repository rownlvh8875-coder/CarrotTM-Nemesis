const relayFreshMs = 1500;

export class RelayRouteDiagnostics {
  constructor() { this.reset(); }

  reset() {
    this.valid = this.invalid = this.empty = this.expired = 0;
    this.lastAt = -Infinity;
    this.state = 'waiting';
  }

  advance(now) {
    if (this.state === 'valid' && now - this.lastAt >= relayFreshMs) {
      this.expired++;
      this.state = 'expired';
    }
  }

  receive(value, parsed, now) {
    this.advance(now);
    this.state = parsed ? 'valid' : value == null || value === '' ? 'empty' : 'invalid';
    this[this.state]++;
    this.lastAt = now;
  }

  summary() {
    const status = {
      waiting: '대기 중', valid: '수신 중', empty: '빈 경로', invalid: '형식 불일치', expired: '수신 만료',
    }[this.state];
    return `콤마 중계 경로 ${status} · 정상 ${this.valid} · 빈 값 ${this.empty} · 형식 불일치 ${this.invalid} · 만료 ${this.expired}`;
  }
}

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

// Service 21 uses raw TMap maneuver codes. Service 5 uses carrot_serv's xTurnInfo classes.
const compactLeft = new Set([12, 16, 7, 17, 44, 75, 76, 102, 105, 112, 115, 118, 1000, 1002, 1006]);
const compactRight = new Set([13, 19, 6, 43, 73, 74, 101, 104, 111, 114, 117, 123, 124, 1001, 1003, 1007]);
const leftLabels = new Set(['좌회전', '급좌회전', '완만한 좌회전', '좌측 분기', '왼쪽 연결로',
  'left', 'turn left', 'slight left', 'keep left']);
const rightLabels = new Set(['우회전', '급우회전', '완만한 우회전', '우측 분기', '오른쪽 연결로',
  'right', 'turn right', 'slight right', 'keep right']);

export function readManeuver(nav, navAge, man, manAge) {
  const relay = manAge >= 0 && manAge < relayFreshMs && man?.xDistToTurn > 0 &&
    [1, 2, 3, 4, 5, 6, 7, 8].includes(man.xTurnInfo)
    ? { code: man.xTurnInfo, distM: man.xDistToTurn, text: man.szTBTMainText?.trim?.() || '',
        age: manAge, source: 'relay' } : null;
  if (!nav?.connected || !(navAge >= 0 && navAge < 1500)) return relay;
  if (nav.navigationStatus?.offRoute || nav.navigationStatus?.guidanceActive === false) return null;
  const turn = nav.guidanceCurrent;
  if (!turn?.present) return relay;
  if (!(turn.distanceM > 0)) return null;
  const label = String(turn.mainText ?? '').split(' · ', 1)[0].trim().toLowerCase();
  const type = turn.turnType;
  let code = compactLeft.has(type) ? 1 : compactRight.has(type) ? 2 : type === 14 ? 7 : 0;
  if (!code && ![11, 201].includes(type)) {
    if (leftLabels.has(label)) code = 1;
    else if (rightLabels.has(label)) code = 2;
    else if (relay && relay.code === type && Math.abs(turn.distanceM - relay.distM) <= 15) code = relay.code;
  }
  return code ? { code, distM: turn.distanceM, text: turn.mainText?.trim?.() || '',
    age: navAge, source: 'native' } : null;
}

export function turnProgress(distance) {
  return Number.isFinite(distance) && distance >= 0 && distance <= 300
    ? Math.round(300 - distance) : null;
}
