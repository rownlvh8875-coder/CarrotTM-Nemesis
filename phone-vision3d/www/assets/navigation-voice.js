const speechGapMs = 3000;
const turnCommands = {
  1: '좌회전하세요', 2: '우회전하세요', 3: '왼쪽 분기로 진입하세요', 4: '오른쪽 분기로 진입하세요',
  5: '회전교차로에 진입하세요', 7: '유턴하세요',
};
const cameraTypes = new Set([0, 1, 2, 3, 4, 7, 8, 75, 76, 101]);
const fresh = age => age >= 0 && age < 1500;
const posted = value => Number.isInteger(value) && value >= 10 && value <= 160 ? value : null;
const nearby = distance => distance >= 1 && distance <= 300;

export function speedAdvice(nav, navAge, man, manAge) {
  const native = nav?.connected && fresh(navAge);
  if (native && nav.navigationStatus?.offRoute) return {};
  const speed = native ? nav.speed : null;
  const relay = fresh(manAge) ? man : null;
  const roadLimit = (speed?.roadLimitValid ? posted(speed.roadLimitKph) : null) ?? posted(relay?.nRoadLimitSpeed);
  const nativeSection = speed?.sectionPresent && speed.sectionActive && !speed.sectionSuspended && !speed.sectionOffRoute;
  if (nativeSection || (!speed?.sectionPresent && relay?.vehicleNaviSectionActive === true)) {
    return {
      camera: { key: 'section', section: true },
      limit: (nativeSection ? posted(speed.sectionSpeedLimitKph) : null) ?? roadLimit,
    };
  }
  if (speed?.sdiPresent && cameraTypes.has(speed.sdiType)) {
    const camera = nearby(speed.sdiDistanceM) ? { key: `native:${speed.sdiType}`, distance: speed.sdiDistanceM } : null;
    return { camera, limit: (camera ? posted(speed.sdiSpeedLimitKph) : null) ?? roadLimit };
  }
  const camera = cameraTypes.has(relay?.xSpdType) && nearby(relay.xSpdDist) && relay.xSpdLimit > 0
    ? { key: `relay:${relay.xSpdType}`, distance: relay.xSpdDist } : null;
  // carrotMan's xSpdLimit is multiplied by a control factor in carrot_serv._update_sdi.
  return { camera, limit: roadLimit };
}

function track(previous, point, now, resetBelow, resetJump, timeout) {
  if (!point) return previous;
  const distance = point.distance ?? 0;
  if (!previous || now - previous.lastAt > timeout || point.key !== previous.key ||
      (previous.closest < resetBelow && distance > previous.closest + resetJump)) {
    return { key: point.key, closest: distance, lastAt: now, announced: 0 };
  }
  previous.closest = Math.min(previous.closest, distance);
  previous.lastAt = now;
  return previous;
}

export function allowsNavigationSpeech(enabled, volume, smallWindow, allowInSmallWindow) {
  return enabled === true && volume > 0 && (!smallWindow || allowInSmallWindow === true);
}

export class NavigationVoice {
  constructor() { this.reset(); }

  reset() {
    this.turn = this.camera = null;
    this.overSince = null;
    this.overLimit = null;
    this.overAnnounced = false;
    this.lastSpeech = -Infinity;
  }

  update({ now, maneuver, turnM, camera, limit, speedKph }, speak = () => true) {
    const command = turnCommands[maneuver?.code];
    const turn = command && Number.isFinite(turnM) && turnM >= 0 && turnM <= 650
      ? { key: String(maneuver.code), distance: turnM } : null;
    this.turn = track(this.turn, turn, now, 60, 130, 12000);
    this.camera = track(this.camera, camera, now, 90, 120, 10000);
    if (limit && (limit !== this.overLimit || speedKph <= limit - 1)) {
      this.overLimit = limit;
      this.overAnnounced = false;
      this.overSince = null;
    }
    if (!limit || !(speedKph > limit + 1)) this.overSince = null;
    else this.overSince ??= now;

    if (now - this.lastSpeech < speechGapMs) return null;
    const stage = !turn ? 0 : turnM <= 20 ? 3 : turnM <= 150 ? 2 : turnM <= 500 ? 1 : 0;
    const newTurn = stage > (this.turn?.announced ?? 0);
    const newCamera = camera && !this.camera.announced;
    let phrase;
    // Imminent/near turns take precedence. A camera within its approach window
    // comes before a 500 m turn. Pending cues are reevaluated on fresh data.
    if (newTurn && (stage >= 2 || !newCamera)) {
      phrase = stage === 3 ? `곧 ${command}.`
        : `약 ${Math.max(10, Math.round(turnM / 10) * 10)}미터 앞에서 ${command}.`;
      if (!speak(phrase)) return null;
      this.turn.announced = stage;
    } else if (newCamera) {
      phrase = camera.section ? '구간 단속 중입니다.' : '전방에 단속 카메라가 있습니다.';
      if (!speak(phrase)) return null;
      this.camera.announced = 1;
    } else if (!this.overAnnounced && this.overSince !== null && now - this.overSince >= 1800) {
      phrase = `제한 속도 시속 ${limit}킬로미터를 초과했습니다.`;
      if (!speak(phrase)) return null;
      this.overAnnounced = true;
    } else {
      return null;
    }
    this.lastSpeech = now;
    return phrase;
  }
}
