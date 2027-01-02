// Framing and lead readout of the drive screen. Presentation only: distances
// arrive from the tracker and nothing here feeds back into it.
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = t => t * t * (3 - 2 * t);

export const TALL = { from: .8, full: .5, zoom: 1.28, rise: .13 };

// A tall screen used to give its upper half to empty sky. Magnify the drive
// view there and move it up. Wide and square windows keep the earlier framing,
// as do the parked and reverse views (drive = 0).
export function driveFrame(width, height, drive = 1) {
  if (!(width > 0) || !(height > 0)) return { zoom: 1, rise: 0 };
  const tall = smooth(clamp01((TALL.from - width / height) / (TALL.from - TALL.full)));
  const share = tall * clamp01(drive);
  return { zoom: 1 + (TALL.zoom - 1) * share, rise: height * TALL.rise * share };
}

// Whole metres from 10 m on, so the large number does not flicker. A change is
// taken only once the distance has clearly left the number being shown.
export class LeadReadout {
  constructor() { this.shown = null; }

  reset() { this.shown = null; }

  value(metres) {
    if (!Number.isFinite(metres) || metres < 0) { this.reset(); return "–"; }
    const fine = this.shown?.fine ? metres < 10.3 : metres < 9.8;
    const step = fine ? .1 : 1;
    if (!this.shown || this.shown.fine !== fine ||
        Math.abs(metres - this.shown.at) > step * .7) {
      this.shown = { fine, at: Math.round(metres / step) * step };
    }
    return this.shown.at.toFixed(fine ? 1 : 0);
  }
}

// The exact wording, kept for screen readers and tests.
export function leadLabel(metres, rangeOnly, name) {
  const prefix = rangeOnly ? "추정 " : name ? `${name} · ` : "";
  return `${prefix}${metres >= 100 ? metres.toFixed(0) : metres.toFixed(1)} m`;
}

// How hard this car would have to brake to match the speed of the one ahead
// before reaching it, or to stop behind it while it is itself braking. Colours
// the distance only. It is not a collision warning
// and plays no part in steering or braking.
export const APPROACH = {
  gap: 2.5, minSpeed: 2.8, minClosing: 1.5, soon: { need: 1.6, ttc: 6 }, now: { need: 3.2 },
  leadBrake: 1, confirmMs: 250, holdMs: 700, keep: .7,
};

export class ApproachCue {
  constructor() { this.reset(); }

  reset() {
    this.level = 0;
    this.id = null;
    this.risingAt = null;
    this.calmAt = null;
    this.quick = this.slow = this.at = null;
  }

  // Deceleration of the car ahead, from two running means of its speed.
  leadBraking(speed, now) {
    const dt = this.at === null ? Infinity : (now - this.at) / 1000;
    this.at = now;
    if (!(dt >= 0 && dt < .5)) {
      this.quick = this.slow = speed;
      return 0;
    }
    this.quick += (speed - this.quick) * (1 - Math.exp(-dt / .2));
    this.slow += (speed - this.slow) * (1 - Math.exp(-dt / .7));
    return (this.slow - this.quick) / .5;
  }

  // speed and leadSpeed in m/s. measured: radar-confirmed now.
  update({ id, metres, speed, leadSpeed, measured }, now) {
    if (id !== this.id || !Number.isFinite(now)) {
      this.reset();
      this.id = id;
    }
    const closing = speed - leadSpeed;
    const braking = measured && Number.isFinite(leadSpeed) ? this.leadBraking(leadSpeed, now) : 0;
    // Without a fresh measurement nothing is raised, and a shown colour runs out.
    const at = scale => {
      if (!measured || !(metres > 0) || !(closing >= APPROACH.minClosing * scale) ||
          !(speed >= APPROACH.minSpeed * scale)) return 0;
      const room = Math.max(1, metres - APPROACH.gap);
      const match = closing * closing / (2 * room);
      const stop = braking >= APPROACH.leadBrake && leadSpeed > 0
        ? speed * speed / (2 * (room + leadSpeed * leadSpeed / (2 * braking))) : 0;
      const need = Math.max(match, stop);
      if (need >= APPROACH.now.need * scale) return 2;
      return need >= APPROACH.soon.need * scale && metres / closing <= APPROACH.soon.ttc / scale ? 1 : 0;
    };
    const enter = at(1), stay = Math.min(this.level, at(APPROACH.keep));
    if (enter > this.level) {
      this.calmAt = null;
      this.risingAt ??= now;
      if (now - this.risingAt >= APPROACH.confirmMs) {
        this.level = enter;
        this.risingAt = null;
      }
      return this.level;
    }
    this.risingAt = null;
    if (stay < this.level) {
      this.calmAt ??= now;
      if (now - this.calmAt >= APPROACH.holdMs) {
        this.level = stay;
        this.calmAt = null;
      }
    } else this.calmAt = null;
    return this.level;
  }
}

// A camera-only distance comes and goes several times a second when a far car is
// hard to see. Show it once it lasts, and let it bridge its own short gaps.
// A radar-confirmed car is never delayed and never kept after it is gone.
export const LEAD_HOLD = { showAfterMs: 600, keepMs: 1200, gapMs: 300 };

export class LeadPresence {
  constructor() { this.reset(); }

  reset() {
    this.since = this.seenAt = this.shownAt = this.trackId = null;
    this.kept = null;
  }

  // Only bridge momentary losses on the same tracked vehicle. The clock can
  // jump on a replay seek or a resume with no frames in between.
  update(lead, now) {
    if ((this.seenAt !== null && (now < this.seenAt || now-this.seenAt > LEAD_HOLD.keepMs)) ||
        (lead && this.trackId != null && lead.id !== this.trackId)) this.reset();
    if (lead) this.trackId = lead.id;
    if (lead && !lead.rangeOnly) {
      this.since = this.seenAt = this.shownAt = now;
      this.kept = null;
      return lead;
    }
    if (lead) {
      if (this.since === null || now - this.seenAt > LEAD_HOLD.gapMs && !this.kept) this.since = now;
      this.seenAt = now;
      // A car already on screen that is only seen by the camera now stays there.
      const carried = this.shownAt !== null && now - this.shownAt <= LEAD_HOLD.gapMs;
      if (this.kept || carried || now - this.since >= LEAD_HOLD.showAfterMs) return this.kept = lead;
      return null;
    }
    if (this.kept && now - this.seenAt <= LEAD_HOLD.keepMs) return { ...this.kept, held: true };
    this.kept = null;
    if (this.seenAt !== null && now - this.seenAt > LEAD_HOLD.gapMs) this.since = null;
    return null;
  }
}

// Filter centimetre-scale lane noise in the camera only. A single discontinuous
// lane estimate must not pan the view more than a continuous turn would.
export function followView(current, target, dt, rate, maxRate) {
  if (!Number.isFinite(target)) target=0;
  const seconds=Math.min(.1, Math.max(0,dt));
  const distance=target-current;
  const gain=.35+.65*smooth(clamp01(Math.abs(distance)/.18));
  const delta=distance*(1-Math.exp(-rate*gain*seconds));
  const limit=maxRate*seconds;
  return current+Math.max(-limit,Math.min(limit,delta));
}


// Changes only the rendered camera. A junction without a measured turn
// widens the view but never points the driver down a particular branch.
export function adaptView(view,dt,speed,bend,events,enabled) {
  const active=enabled && Number.isFinite(speed) && speed>=0;
  const magnitude=active && Number.isFinite(bend) ? Math.abs(bend) : 0;
  const tight=smooth(clamp01((magnitude-.048)/.18));
  // Small, sustained bends shift the eye before changing the field of view.
  const gentle=.18*smooth(clamp01((magnitude-.014)/.045));
  const fast=active ? smooth(clamp01((speed-20)/11)) : 0;
  const slow=active ? 1-smooth(clamp01((speed-2)/8)) : 0;
  let crossing=0, split=0;
  if(active && events) for(const e of events) {
    if ((e.type==="exit" || e.type==="merge") && e.major && e.distance>=0 && speed>3) {
      const span=Math.max(54,Math.min(145,speed*5.5));
      split=Math.max(split,smooth(clamp01(1-e.distance/span))*smooth(clamp01((speed-3)/7)));
    }
    if(e.type!=="junction" || !(e.distance>=0)) continue;
    const reach=Math.max(50,Math.min(105,speed*5));
    crossing=Math.max(crossing,smooth(clamp01(1-e.distance/reach)));
  }
  const wide=Math.max(.115*crossing,.092*split,.068*tight,.046*fast);
  const bias=wide-.034*slow*(1-crossing);
  const seconds=Math.min(.1,Math.max(0,dt));
  view.range=followView(view.range,bias,seconds,4.6,.10);
  view.bend=followView(view.bend,Math.sign(bend||0)*(gentle+(.65-gentle)*tight),seconds,3.6,.94);
  return view;
}

export function primaryTurn(turn,passage) {
  if (!turn || turn.near || !passage || passage.kind===6 || passage.held || passage.recovering) return turn;
  return passage.confirmedInside || (passage.entry>=0 && passage.entry<=90) ? null : turn;
}

// Look farther at road speed, but don't swing into the second half of an S bend.
export function curvePreview(heading,speed,end) {
  if (!(speed>1 && end>=10)) return 0;
  const stop=Math.min(end,Math.max(20,Math.min(42,16+speed*.95)));
  const near=Math.min(6,stop*.3);
  const start=heading(near), mid=heading((stop+near)/2), far=heading(stop);
  if (![start,mid,far].every(Number.isFinite)) return 0;
  const first=mid-start, second=far-mid;
  if (stop<18 || Math.abs(far-start)>.65) {
    if (first*second<=0 || Math.max(Math.abs(first),Math.abs(second))>.85 ||
        Math.abs(first-second)>.6*Math.abs(far-start)) return 0;
    return Math.max(-.45,Math.min(.45,far-start));
  }
  if(first*second<0){
    const hold=smooth(clamp01(Math.abs(first)/.025));
    return first+(.25*first+.75*second)*(1-hold);
  }
  return .75*(far-start)+.5*first;
}

export function laneGlance(view,dt,active,dir) {
  const target=active ? dir===1 ? .32 : dir===2 ? -.32 : 0 : 0;
  view.glance=followView(view.glance||0,target,dt,5,.64);
  return view.glance;
}

// Both grids run from near to far. Keep slopes local to this frame:
// a sensor update may reuse its arrays with different lane positions.
export function sampleRibbon(line, grid, output = null) {
  const size = grid.length;
  const out = output || {
    yl: new Float32Array(size),
    zu: new Float32Array(size),
    valid: new Uint8Array(size),
    count: 0,
  };
  out.count = 0;
  const x = line?.xf, y = line?.yl, z = line?.zu;
  if (!x || x.length < 2) {
    out.valid.fill(0);
    return out;
  }
  const last = x.length - 1, start = Math.min(3, last);
  const behind = (y[start] - y[0]) / Math.max(.001, x[start] - x[0]);
  let left = 0, cached = -1, slopeA = 0, slopeB = 0, span = 0;
  for (let i = 0; i < size; i++) {
    const at = grid[i];
    if (at > x[last]) {
      out.valid.fill(0, i);
      break;
    }
    if (at < x[0]) {
      out.yl[i] = y[0] + behind * (at - x[0]);
      out.zu[i] = z[0];
    } else {
      while (left < last - 1 && x[left + 1] < at) left++;
      const right = left + 1;
      if (cached !== left) {
        const lo = Math.max(0, left - 1), hi = Math.min(last, right + 1);
        span = Math.max(1e-4, x[right] - x[left]);
        const delta=(y[right]-y[left])/span;
        slopeA = boundedSlope((y[right]-y[lo])/Math.max(1e-4,x[right]-x[lo]),delta);
        slopeB = boundedSlope((y[hi]-y[left])/Math.max(1e-4,x[hi]-x[left]),delta);
        cached = left;
      }
      const t = (at - x[left]) / span, t2 = t*t, t3 = t2*t;
      out.yl[i] = (2*t3 - 3*t2 + 1)*y[left] + (t3 - 2*t2 + t)*span*slopeA
        + (-2*t3 + 3*t2)*y[right] + (t3 - t2)*span*slopeB;
      out.zu[i] = z[left] + (z[right] - z[left])*t;
    }
    out.valid[i] = 1;
    out.count = i + 1;
  }
  return out;
}

// Change the look angle, not the tunnel camera height: keep clear of the ceiling.
export function roadFraming(view,dt,speed,changing,portal,tall,active) {
  const on=active && Number.isFinite(speed) && speed>=0;
  const slow=on ? 1-smooth(clamp01((speed-2)/9)) : 0;
  const fast=on ? smooth(clamp01((speed-18)/13)) : 0;
  const inside=on ? smooth(clamp01(portal)) : 0;
  const pitch=(slow*.012-fast*.006)*(1-inside)+inside*(tall ? .043:.018);
  const width=on ? Math.max(.084*slow,.038*fast,changing ? .086:0) : 0;
  view.pitch=followView(view.pitch||0,pitch,dt,3.1,.045);
  view.width=followView(view.width||0,width,dt,3.2,.09);
}

// A label retained between observations is not a fresh distance.
export function retainedLabel(age){
 return Number.isFinite(age)? .75*clamp01(1-age/360):0;
}

// Positive lateral coordinates point left. Device yaw in the NED frame
// points right. Require two independent cues before supplementing the path.
// Screen-space vertical extent of a nearby lead, including the corner
// that swings closer on a turn. Project without a layout read.
export function leadEnvelope(out,car,pixelY) {
  out.top=out.bottom=null;
  if (!(car.bodyWidth>0 && car.bodyLength>0 && car.bodyHeight>0 &&
        Number.isFinite(car.yaw))) return out;
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw);
  let top=Infinity,bottom=-Infinity;
  for(let i=0;i<4;i++) {
    const side=(i%2-.5)*car.bodyWidth, depth=i<2?0:car.bodyLength;
    const x=car.xf+depth*c-side*s, y=car.yl+depth*s+side*c;
    const upper=pixelY(x,y,car.bodyHeight), lower=pixelY(x,y,0);
    if(Number.isFinite(upper)) top=Math.min(top,upper);
    if(Number.isFinite(lower)) bottom=Math.max(bottom,lower);
  }
  if(Number.isFinite(top)) out.top=top;
  if(Number.isFinite(bottom)) out.bottom=bottom;
  return out;
}

export function fusedBend(path,speed,steer,ratio,wheelbase,yaw) {
  if (!Number.isFinite(path) || !Number.isFinite(speed) || speed<.8) return 0;
  const wheel=Number.isFinite(steer) && Math.abs(steer)<=720 && ratio>=8 && ratio<=25 &&
    wheelbase>2 && wheelbase<4 && Math.abs(steer/ratio)<48 ?
    speed*Math.tan(steer*Math.PI/(180*ratio))/wheelbase : NaN;
  const gyro=Number.isFinite(yaw) && Math.abs(yaw)<=1.2 ? -yaw : NaN;
  const measured=Number.isFinite(gyro);
  const rate=measured ? gyro : wheel;
  if (!Number.isFinite(rate) || Math.abs(rate)<.018 || path*rate<0) return path;
  if (measured && Number.isFinite(wheel) && Math.abs(wheel)>.02 && wheel*gyro<0) return path;
  const pair=measured && wheel*gyro>0 && Math.abs(wheel-gyro)<.08+.45*Math.abs(gyro);
  if (!pair && Math.abs(path)<.017) return path;
  const value=pair ? .75*gyro+.25*wheel : rate;
  const look=Math.min(1.55,.8+7/speed);
  const cue=Math.min(.42,Math.abs(value)*look);
  return path+Math.sign(rate)*Math.max(0,cue-Math.abs(path))*(pair ? .76 : .25);
}

// Orbit the eye and its target together so rotation alone cannot push
// the ego out of frame. The yaw is a display cue, not a steering command.
export function orbitRoad(pose,centerZ,yaw){
  if(!Number.isFinite(yaw)||Math.abs(yaw)<1e-6)return;
  const s=Math.sin(yaw), c=Math.cos(yaw);
  const px=pose.px, pz=pose.pz-centerZ, tx=pose.tx,tz=pose.tz-centerZ;
  pose.px=c*px+s*pz; pose.pz=centerZ+c*pz-s*px;
  pose.tx=c*tx+s*tz; pose.tz=centerZ+c*tz-s*tx;
}
export function previewYaw(view,dt,speed,bend,on) {
  const amount=on && Number.isFinite(speed) && Number.isFinite(bend) ?
    smooth(clamp01((speed-.6)/3))*Math.tanh(bend*5.6)*.105 : 0;
  const reverse=view.arc*amount<0;
  view.arc=followView(view.arc||0,amount,dt,reverse?16:9,reverse?.36:.25);
  return view.arc;
}
export function pathAim(offset,arc){
  if(!Number.isFinite(offset))return 0;
  const share=smooth(clamp01(Math.abs(arc||0)/.065));
  return offset*(1-share)+share*2.7*Math.tanh(offset/2.7);
}

// At a slow corner the camera can see only a short piece of the exit.
// Require actual motion in the intended direction as well as a bend cue.
export function cornerStrength(speed,bend,wheel,yaw) {
  if(!(speed>.9 && speed<16 && Math.abs(bend)>.07))return 0;
  const side=Math.sign(bend);
  const rotating=Number.isFinite(yaw);
  if(rotating && -yaw*side<.055)return 0;
  if(!rotating && !(wheel*side>32))return 0;
  if(rotating && wheel*side < -25)return 0;
  const strength=smooth(clamp01((Math.abs(bend)-.07)/.21));
  return side*strength*smooth(clamp01((speed-.9)/2.1))*(1-smooth(clamp01((speed-9)/7)));
}
export function cornerView(view,dt,strength,manual,crossing=false) {
  const right=Math.max(0,-strength);
  const height=(view.crossLift||0)+Math.max(0,strength)*.105+right*(crossing ? .158:.127);
  view.clearance=manual ? 0 : followView(view.clearance||0,right*(crossing ? .086:.052),dt,8,.15);
  view.corner=manual ? 0 : followView(view.corner||0,strength,dt,5,1.7);
  view.lift=manual ? 0 : followView(view.lift||0,height,dt,6,.18);
}
// Rotate both points about the same lateral axis through the ego centre.
export function liftEye(p,centerZ,angle){
  if(!(angle>1e-6))return;
  const c=Math.cos(angle),s=Math.sin(angle);
  const py=p.py-.72, pz=p.pz-centerZ, ty=p.ty-.72, tz=p.tz-centerZ;
  p.py=.72+py*c+pz*s; p.pz=centerZ+pz*c-py*s;
  p.ty=.72+ty*c+tz*s; p.tz=centerZ+tz*c-ty*s;
}

// Only visible crossings on the matched ground-level road affect framing.
// A crossing can widen an existing turn, never initiate one.
export function crossingNearRight(layer,guide) {
  if (!guide || guide.unsure || guide.level!==0 || !layer?.pose || !layer.placed?.visible ||
      layer.underground || !layer.map?.origin) return false;
  const {x,y,course,scale}=layer.pose;
  const s=Math.sin(course)*scale,c=Math.cos(course)*scale;
  for(const item of layer.meshes.keys()){
    if(item.kind!=="crossing" || item.stopLine) continue;
    const dx=layer.map.origin[0]+item.center[0]-x,dy=layer.map.origin[1]+item.center[1]-y;
    const right=dx*c-dy*s, ahead=dx*s+dy*c;
    if(right>=-2 && right<18 && ahead>=-1 && ahead<22 && right*right+ahead*ahead<484)return true;
  }
  return false;
}

export function suspension(m,dt,speed,steer,base){
  const target=Number.isFinite(steer)?steer:0;
  const ay=Number.isFinite(speed)&&speed>.5&&base>1 ? speed*speed*Math.tan(target)/base : 0;
  m.steer=speed>.5 ? followView(m.steer,target,dt,24,4) : target;
  m.roll=followView(m.roll,-.0139*Math.tanh(ay/3.8),dt,18,.08);
}

// Only accelerate the display filter when both visible boundaries have
// changed heading together. A parallel translation is not a corner.
export function bendInnovation(a,b){
  if(!Number.isFinite(a)||!Number.isFinite(b)||a*b<=0||Math.abs(a-b)>.14)return 0;
  return Math.sign(a)*smooth(clamp01((Math.min(Math.abs(a),Math.abs(b))-.035)/.115));
}

// Limit the derivative at extrema and unevenly spaced lane samples.
export function boundedSlope(slope,delta){
  if(!(slope*delta>0))return 0;
  return Math.sign(slope)*Math.min(Math.abs(slope),2*Math.abs(delta));
}
export function endPaint(x,end){
  if(!(end>9 && end<95 && x>end-7))return 1;
  const fade=smooth(clamp01((end-x)/Math.min(7,end*.19)));
  return 1-(1-fade)*smooth(clamp01((end-9)/6))*smooth(clamp01((95-end)/20));
}

// Adjust projection separately from the orbit pivot. Widen portrait more
// than landscape, without stacking the full effect on a slow junction lift.
export function curveLens(view,dt,bend,speed,tall,active){
  if(!active){view.spread=0;return 0;}
  const turn=Number.isFinite(bend)?smooth(clamp01((Math.abs(bend)-.05)/.31)):0;
  const moving=Number.isFinite(speed)?smooth(clamp01((speed-.6)/4)):0;
  const fast=smooth(clamp01(((speed||0)-12)/16));
  const target=turn*moving*(tall?.079:.043)*(1-.42*fast);
  view.spread=followView(view.spread||0,target,dt,7,.117);
  if(!target&&view.spread<.0002)view.spread=0;
  return view.spread;
}

// Drive the camera only. A short break in turn evidence eases the lens
// back, but steering against the turn releases the old direction quickly.
export function gazeBend(view,dt,raw,speed,enabled){
  if(!enabled || !Number.isFinite(raw) || !(speed>1)){
    view.gaze=0;
    return 0;
  }
  const previous=view.gaze||0;
  const target=Math.max(-.52,Math.min(.52,raw));
  const reversing=previous*target<0;
  const seconds=Math.max(0,Math.min(dt,.1));
  const rate=reversing?17:Math.abs(target)>Math.abs(previous)?11:7;
  const value=previous+(target-previous)*(1-Math.exp(-rate*seconds));
  view.gaze=Math.abs(value)<.0005?0:value;
  return view.gaze;
}
