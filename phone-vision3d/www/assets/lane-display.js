const showProbability = 0.5;
const keepProbability = 0.3;
const holdMs = 400;
const maxModelGapMs = 1000;
const visionLifetimeMs = 1250;
const emptyLanes = Object.freeze([]);

// A transport heartbeat can contain an old camera frame. Keep its identity even
// after the road expires so another heartbeat cannot make it current again.
export class ModelFrameClock {
  constructor() {
    this.reset();
  }

  reset(keepFrameAge = false) {
    this.id = null;
    this.receipt = -Infinity;
    if (!keepFrameAge) this.frameAt = -Infinity;
  }

  accept(id, at) {
    if (!Number.isFinite(at) || at < 0) return false;
    const indexed = Number.isInteger(id) && id >= 0 && id <= 0xffffffff;
    const repeated = indexed && id === this.id;
    this.id = indexed ? id : null;
    this.receipt = at;
    if (!repeated) this.frameAt = at;
    return !repeated;
  }
}

function hasPoints(line) {
  return line?.xf?.length >= 2 && line.xf.length === line.yl?.length;
}

// LaneStability in the archived Android renderer, using the phone's metre-based line shape.
export class LaneStability {
  constructor() {
    this.reset();
  }

  reset() {
    this.lines = [];
    this.raw = null;
    this.output = null;
    this.modelAt = this.receivedAt = this.drawAt = -Infinity;
    this.nextExpiry = Infinity;
  }

  update(raw, now, modelAt) {
    if (!raw) {
      this.reset();
      return null;
    }
    const gap = this.raw && (now < this.drawAt || now - this.receivedAt > maxModelGapMs ||
      modelAt < this.modelAt || modelAt - this.modelAt > maxModelGapMs);
    this.drawAt = now;
    if (gap && modelAt === this.modelAt && now - this.receivedAt > maxModelGapMs) return raw;
    if (!this.raw || modelAt !== this.modelAt || gap) this.receivedAt = now;
    this.modelAt = modelAt;
    if (raw === this.raw && !gap && now < this.nextExpiry) return this.output;

    if (gap || this.lines.length !== raw.length) {
      this.lines = Array.from({ length: raw.length }, () => ({ good: null, until: -Infinity }));
    }
    this.nextExpiry = Infinity;
    let result = raw;
    for (let i = 0; i < raw.length; i++) {
      const line = raw[i];
      const state = this.lines[i];
      const visible = line?.prob >= showProbability;
      const wasShown = state.good && now < state.until;
      const keep = hasPoints(line) && (visible || (wasShown && line.prob >= keepProbability));
      let paint = line;
      if (keep) {
        state.good = line;
        state.until = Infinity;
        if (!visible) paint = { ...line, prob: showProbability };
      } else if (wasShown) {
        if (state.until === Infinity) state.until = now + holdMs;
        this.nextExpiry = Math.min(this.nextExpiry, state.until);
        paint = { ...state.good, prob: showProbability };
      } else {
        state.good = null;
        state.until = -Infinity;
        if (visible) paint = { ...line, prob: 0 };
      }
      if (paint !== line) {
        if (result === raw) result = raw.slice();
        result[i] = paint;
      }
    }
    this.raw = raw;
    this.output = result;
    return result;
  }
}

function sameSamples(a, b) {
  return a === b || (!!a && !!b && a.length === b.length && a.every((value, i) => value === b[i]));
}

function sameMembership(a, b) {
  return a.length === b.length &&
    b.every((line, i) => (line?.prob >= showProbability) === (a[i]?.prob >= showProbability));
}

function samePaint(a, b) {
  return a === b || (a.length === b.length && b.every((line, i) => {
    const other = a[i];
    return line === other || (line && other && line.index === other.index && line.prob === other.prob &&
      sameSamples(line.xf, other.xf) && sameSamples(line.yl, other.yl) && sameSamples(line.zu, other.zu));
  }));
}

function validGrid(line) {
  return hasPoints(line) && line.xf.every((x, i) =>
    Number.isFinite(x) && Number.isFinite(line.yl[i]) && (!i || x > line.xf[i - 1]));
}

// Align the previous displayed lateral positions to the latest longitudinal grid.
// New samples beyond overlap, or across a hole wider than 20 m, use the new measurement.
function align(old, line) {
  if (!validGrid(old) || !validGrid(line)) return null;
  const x = line.xf;
  const ox = old.xf;
  const start = Math.max(ox[0], x[0]);
  const end = Math.min(ox[ox.length - 1], x[x.length - 1]);
  const span = Math.max(ox[ox.length - 1] - ox[0], x[x.length - 1] - x[0]);
  if (end - start < 0.6 * span) return null;

  let from = null;
  let segment = 0;
  for (let i = 0; i < x.length; i++) {
    const at = x[i];
    if (at < start || at > end) continue;
    while (segment < ox.length - 2 && ox[segment + 1] < at) segment++;
    const left = ox[segment];
    const right = ox[segment + 1];
    let previous;
    if (at === left) previous = old.yl[segment];
    else if (at === right) previous = old.yl[segment + 1];
    else {
      if (right - left > 20) continue;
      const fraction = (at - left) / (right - left);
      previous = old.yl[segment] + fraction * (old.yl[segment + 1] - old.yl[segment]);
    }
    const maxJump = 0.65 + 0.009 * Math.min(120, Math.max(0, at));
    if (Math.abs(previous - line.yl[i]) > maxJump) return null;
    if (previous !== line.yl[i]) {
      if (!from) from = line.yl.slice();
      from[i] = previous;
    }
  }
  return from;
}

// The lane branch of MotionFilter. Each boundary finishes on its own observation's clock.
export class LaneMotion {
  constructor() {
    this.reset();
  }

  reset() {
    this.target = this.shown = null;
    this.previousMs = this.lastModelAt = -Infinity;
    this.transitions = [];
  }

  update(lanes, now, modelAt) {
    if (!lanes || now < 0) {
      this.reset();
      return null;
    }
    const tick = now - this.previousMs;
    const observation = modelAt > 0 ? modelAt : now;
    this.previousMs = now;
    if (!this.shown || tick < 0 || tick > 650 || (tick === 0 && lanes !== this.target)) {
      this.transitions.length = 0;
      this.lastModelAt = observation;
      this.target = this.shown = lanes;
      return lanes;
    }
    if (tick === 0) return this.shown;

    let changed = false;
    if (lanes !== this.target) {
      if (!sameMembership(this.target, lanes)) {
        this.transitions.length = 0;
        changed = true;
      } else {
        const duration = Math.max(50, Math.min(200, observation - this.lastModelAt));
        const start = now - Math.min(tick, Math.floor(duration / 2));
        for (let i = 0; i < lanes.length; i++) {
          const line = lanes[i];
          const previous = this.target[i];
          if (!(line?.prob >= showProbability) ||
              (sameSamples(line.xf, previous.xf) && sameSamples(line.yl, previous.yl))) continue;
          const from = align(this.shown[i], line);
          this.transitions[i] = from && { from, start, duration };
          changed = true;
        }
      }
    }
    if (changed || modelAt > 0) this.lastModelAt = observation;
    this.target = lanes;
    let result = lanes;
    for (let i = 0; i < this.transitions.length; i++) {
      const transition = this.transitions[i];
      if (!transition) continue;
      const remaining = 1 - (now - transition.start) / transition.duration;
      if (remaining <= 0) {
        this.transitions[i] = null;
        continue;
      }
      const line = lanes[i];
      if (result === lanes) result = lanes.slice();
      result[i] = { ...line, yl: line.yl.map((y, j) => y + (transition.from[j] - y) * remaining) };
    }
    if (result === lanes && samePaint(this.shown, lanes)) return this.shown;
    this.shown = result;
    return result;
  }
}

// Reject only small reversals over three camera frames. Leave continuous
// lateral motion, openings, confidence loss and changed lane identities alone.
function quiet(lines, prev, prior, edge) {
  if (!lines?.length || lines.length!==prev?.length || lines.length!==prior?.length) return lines;
  let out=lines;
  for(let i=0;i<lines.length;i++) {
    const a=prior[i], b=prev[i], c=lines[i];
    if (![a,b,c].every(v=>v && v.index===c.index && (edge ? v.std<=2.5 : v.prob>=.5))) continue;
    const before=align(b,c), older=before && align(a,c);
    if (!before || !validGrid(a) || (!older && (!sameSamples(a.xf,c.xf) || !sameSamples(a.yl,c.yl)))) continue;
    let y;
    for(let j=0;j<c.yl.length;j++) {
      const p=c.yl[j], q=before[j], r=older?.[j] ?? p;
      if ((p-q)*(q-r)>=0 || Math.abs(p-q)>(edge ? .24:.10)+.001*Math.max(0,c.xf[j]) ||
          Math.abs(r-p)>.65*Math.abs(q-p) || c.xf[j]<a.xf[0] || c.xf[j]>a.xf[a.xf.length-1]) continue;
      y ??= c.yl.slice();
      y[j]=p+.36*(q-p);
    }
    if(y) {
      if(out===lines) out=lines.slice();
      out[i]={...c,yl:y};
    }
  }
  return out;
}

// observe() receives only modelV2 packets, once each. paint() runs on each display tick.
// Both timestamps use the recording timeline for replay, and monotonic receipt time otherwise.
export class LaneDisplay {
  constructor() {
    this.stability = new LaneStability();
    this.motion = new LaneMotion();
    this.reset();
  }

  reset() {
    this.stability.reset();
    this.motion.reset();
    this.raw = null;
    this.modelAt = this.drawAt = -Infinity;
    this.scene = this.painted = null;
    this.last = this.prior = this.edges = null;
  }

  observe(geometry, modelAt) {
    if (!geometry || !Number.isFinite(modelAt) || modelAt < 0) {
      this.reset();
      return;
    }
    if (modelAt < this.modelAt || modelAt - this.modelAt > maxModelGapMs) this.reset();
    if (modelAt-this.modelAt>160) this.last=this.prior=null;
    this.raw = quiet(geometry.lanes ?? emptyLanes,this.last?.lanes,this.prior?.lanes,false);
    this.edges = quiet(geometry.edges,this.last?.edges,this.prior?.edges,true);
    this.prior=this.last;
    this.last=geometry;
    this.modelAt = modelAt;
    this.stability.update(this.raw, Math.max(this.drawAt, modelAt), modelAt);
  }

  fresh(now) {
    return this.raw !== null && Number.isFinite(now) && now >= this.drawAt &&
      now - this.modelAt < visionLifetimeMs;
  }

  paint(scene, now) {
    if (!scene || !this.fresh(now)) {
      if (this.raw) this.reset();
      return null;
    }
    // An animation callback's timestamp can precede an event dispatched within the frame.
    now = Math.max(this.modelAt, now);
    this.drawAt = now;
    const stable = this.stability.update(this.raw, now, this.modelAt);
    const lanes = this.motion.update(stable, now, this.modelAt);
    if (this.scene === scene && this.painted?.lanes === lanes) return this.painted;
    this.scene = scene;
    const edges = scene.edges === this.last?.edges ? this.edges : scene.edges;
    this.painted = lanes === scene.lanes && edges===scene.edges ? scene : { ...scene, lanes, edges };
    return this.painted;
  }
}
