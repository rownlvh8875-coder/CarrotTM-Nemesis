import { laneMatchConfidence } from './lane-estimator.js';

export class LaneTrialDiagnostics {
  constructor() { this.selectSource(null); }

  selectSource(source) {
    if (source === this.source) return;
    this.source = source;
    this.frame = 0;
    this.frames = this.trusted = this.hdSamples = this.resolved = 0;
    this.byStatus = new Map();
  }

  observe(frame, lanePrior, hd) {
    if (frame <= this.frame) return;
    this.frame = frame;
    this.frames++;
    if (lanePrior?.confidence >= laneMatchConfidence) this.trusted++;
    if (hd.status === 'off') return;
    this.hdSamples++;
    this.byStatus.set(hd.status, this.count(hd.status) + 1);
    if (hd.status === 'matched' && hd.resolvedByLane) this.resolved++;
  }

  count(status) { return this.byStatus.get(status) ?? 0; }

  hdSummary() {
    if (!this.hdSamples) return '';
    return `맞춤 ${this.count('matched')}/${this.hdSamples} · 추정으로 해결 ${this.resolved}`
      + ` · 복수 후보 ${this.count('ambiguous')} · 형상 불일치 ${this.count('mismatch')}`
      + ` · 위치 대기 ${this.count('no_pose')} · 차선 대기 ${this.count('no_vision')}`
      + ` · 지도 없음 ${this.count('no_tile')} · 지도 차로·경계 부족 ${this.count('no_link') + this.count('no_boundary')}`;
  }
}
