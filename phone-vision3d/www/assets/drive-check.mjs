// How well the app itself did on the last drive: connection, picture, heat, lanes.
// Kept on this phone only. No place or route is stored.

const store = "carrot-tm.drive-check";
const heat = ["정상", "경미", "중간", "심각", "위험", "비상", "종료 임박"];
const fits = new Set(["matched"]), misses = new Set(["mismatch", "ambiguous", "no_boundary", "no_link"]);
const pauseMs = 10 * 60000;

const fresh = at => ({ at, ms: 0, km: 0, drops: 0, lostMs: 0, stutters: 0, intervals: 0, renderMs: 0, slowFrames: 0, heat: null, limitedMs: 0, laneMs: 0, laneOkMs: 0, cameraMs: 0 });

export class DriveCheck {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.drive = null;
    this.lost = 0;
    try {
      const saved = JSON.parse(storage.getItem(store));
      if (saved && Number.isFinite(saved.at) && Number.isFinite(saved.ms)) this.drive = { ...fresh(saved.at), ...saved };
    } catch {}
    this.told = true;
  }

  save() { try { this.storage.setItem(store, JSON.stringify(this.drive)); } catch {} }

  /** The app is out of sight: nothing is measured, and nothing counts as lost. */
  pause() {
    this.last = this.frameAt = this.parkedAt = null;
    this.moving = false;
    this.lost = 0;
    if (this.drive && !this.told) this.save();
  }

  /** Every shown frame. A gap of a tenth of a second is seen as a stutter. */
  frame(now) {
    const gap = now - this.frameAt;
    if (!this.moving) { this.frameAt = null; return; }
    if (this.frameAt != null && gap > 0 && gap < 5000) {
      const d = this.drive;
      d.intervals++;
      d.renderMs += gap;
      if (gap > 50) d.slowFrames++;
      if (gap > 100) d.stutters++;
    }
    this.frameAt = now;
  }

  /** A few times a second. Returns true once, when a drive worth a summary has ended in P. */
  sample({ connected, speed, parked, thermal, limited, lanes, camera, marks }, now, wall = Date.now()) {
    const dt = this.last == null ? 0 : Math.max(0, Math.min(1000, now - this.last));
    this.last = now;
    if (connected && speed > 3) {
      if (!this.drive || this.told && wall - (this.drive.end ?? this.drive.at) > pauseMs || wall < this.drive.at)
        this.drive = fresh(wall);
      this.told = false;
    }
    const moving = !this.told && connected && speed > .5;
    if (!moving || !this.moving) this.frameAt = null;
    this.moving = moving;
    if (this.told) return false;
    const d = this.drive;
    if (!connected) {
      // The comma going off with the car is no fault: it counts only if it comes back.
      this.lost += dt;
      if (this.lost > pauseMs) this.told = true, this.lost = 0, this.save();
      return false;
    }
    if (this.lost > 0) {
      if (this.lost >= 1000) d.drops++, d.lostMs += this.lost, d.ms += this.lost;
      this.lost = 0;
    }
    d.ms += dt;
    d.end = wall;
    d.km += Math.max(0, speed || 0) * dt / 1e6;
    if (Number.isInteger(thermal)) d.heat = Math.max(d.heat ?? 0, thermal);
    if (limited) d.limitedMs += dt;
    if (camera) d.cameraMs += dt;
    if (camera && moving && marks && now>=marks.at && now-marks.at<600 && this.markAt!==marks.at) {
      this.markAt=marks.at;
      if(marks.arrow?.kind==="straight")d.forwardPaint=(d.forwardPaint||0)+1;
      d.markFrames=(d.markFrames||0)+1;
      d.markSolid=(d.markSolid||0)+Number(!!marks.solid);
      d.markBroken=(d.markBroken||0)+Number(!!marks.broken);
    }
    if (fits.has(lanes)) d.laneMs += dt, d.laneOkMs += dt;
    else if (misses.has(lanes)) d.laneMs += dt;
    if (!(this.savedAt > now - 15000)) this.savedAt = now, this.save();
    this.parkedAt = parked ? this.parkedAt ?? now : null;
    if (this.parkedAt === null || now - this.parkedAt < 3000) return false;
    this.parkedAt = null;
    this.told = true;
    this.save();
    return d.ms >= 120000;
  }
}

const minutes = ms => ms < 60000 ? `${Math.round(ms / 1000)}초` : `${Math.round(ms / 60000)}분`;
const share = (part, whole) => Math.round(100 * part / whole);

/** Lines for the panel, the most telling first. */
export function driveLines(drive) {
  if (!drive || drive.ms < 1000) return [];
  const lines = [`${minutes(drive.ms)} · ${drive.km.toFixed(1)} km`,
    drive.drops ? `콤마 연결 끊김 ${drive.drops}번, 모두 ${minutes(drive.lostMs)}` : "콤마 연결 끊김 없음",
    drive.stutters ? `화면 멈칫 ${drive.stutters}번` : "화면 멈칫 없음",
    drive.heat === null ? "휴대폰 발열 확인 불가"
      : `휴대폰 발열 최고 ${heat[drive.heat]}${drive.limitedMs >= 1000 ? `, 화질 낮춤 ${minutes(drive.limitedMs)}` : ""}`,
    `카메라 인식 작동 ${share(drive.cameraMs, drive.ms)}%`];
  if (drive.markFrames>=10) lines.push(`영상 차선 후보 · 대조 ${drive.markFrames}장 중 실선 ${drive.markSolid}장, 점선 ${drive.markBroken}장 (중복 가능)`);
  if(drive.forwardPaint>=3)lines.push(`직진 노면 화살표 후보 ${drive.forwardPaint}장`);
  if (drive.laneMs >= 5000) lines.push(`정밀 차선 맞음 ${share(drive.laneOkMs, drive.laneMs)}% (지도 구간 ${minutes(drive.laneMs)} 중)`);
  if (drive.renderMs >= 5000) {
    const fps = Math.round(1000 * drive.intervals / drive.renderMs);
    lines.push(`이동 중 평균 ${fps} FPS · 50ms 초과 ${drive.slowFrames}회`);
  }
  return lines;
}

/** One sentence when the car is parked. */
export function driveNote(drive) {
  const faults = [];
  if (drive.drops) faults.push(`연결 끊김 ${drive.drops}번`);
  if (drive.stutters) faults.push(`화면 멈칫 ${drive.stutters}번`);
  if (drive.heat >= 2) faults.push(`발열 ${heat[drive.heat]}`);
  return `주행 점검: ${faults.length ? faults.join(", ") : "문제 없음"}. 화면을 길게 누르면 자세히 볼 수 있습니다.`;
}
