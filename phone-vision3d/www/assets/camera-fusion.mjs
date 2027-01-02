import {lateralAt,rangeAt} from "./lateral-motion.mjs";
// Local display only. Reconstruct radar positions at the camera frame timestamp.
// Sensor coordinates never flow back from the camera or the display.
import {bodyProfile,tallSuv,recedingRear,steadyRear,measuredVan,continueSuv} from "./camera-profile.mjs";
import {departingVan} from "./carrier-continuity.mjs";
import {passengerSequence} from "./passenger-support.mjs";
import {rearDecision} from "./rear-pair.mjs";
import {CameraTracks,consensus} from "./camera-tracks.mjs";
import {TypeMemory,sizeScores} from "./type-memory.mjs";
import {associate,targetsAtFrame,TypeHistory} from "./vehicle-types.mjs";

export function cropBudget(current,latency,fastFrames) {
  if (latency>500) return Math.max(1,current/2);
  if (latency<440 && fastFrames>=5) return Math.min(4,current*2);
  return current;
}

export function frameTime(when,meta) {
  const received=Number.isFinite(meta.receiveTime) ? Math.min(when,meta.receiveTime) : when;
  // Capture timestamps are optional on WebRTC. Never use remote clock epochs.
  return Number.isFinite(meta.captureTime) && meta.captureTime<=received &&
    meta.captureTime>=received-2000 ? meta.captureTime : received;
}

export function matchCamera(targets,boxes,width,height,trim=0,limit=1.28) {
  const nominal=associate(targets,boxes,width,height,true,limit);
  if (!(Math.abs(trim)>=.006 && Math.abs(trim)<=.03) || !nominal.length) return nominal;
  // A measured horizon can veto a disputed type but cannot acquire a new target.
  const check=associate(targets,boxes,width,height,true,limit,trim);
  return nominal.filter(m=>check.some(c=>c.id===m.id && c.box===m.box));
}

function exposed(car,boxes,width,height) {
  // Treat missing visual evidence conservatively. Ignore distant, edge and
  // possibly occluded vehicles. A loose candidate is enough to veto a miss.
  const f=width*.77/(car.xf+1.5);
  const x=width*.51-car.yl*f, bottom=height*.445+1.4*f;
  if (car.xf<5 || car.xf>25 || x-f*1.25<width*.04 || x+f*1.25>width*.96) return false;
  return !boxes.some(b=>b.x<x+f*1.25 && b.r>x-f*1.25 &&
    b.y<bottom+height*.065 && b.b>bottom-f*1.6-height*.05);
}

// A narrow hatchback can look like a van, especially at night. Estimated
// image extents are a consistency check, never size or distance readouts.
function checkCarrier(entry,car,box,width,at) {
  const scale=(car.xf+1.5)/(.77*width);
  const w=(box.r-box.x)*scale, h=(box.b-box.y)*scale;
  const full=box.x>width*.01 && box.r<width*.99 && car.xf>=4 && car.xf<=27;
  const evidence=(entry.extents||[]).filter(x=>at-x.at<=1650).slice(-4);
  if (at-(evidence.at(-1)?.at??-Infinity)<140) return null;
  const scores=box.bodyReview;
  const valid=scores?.length===3 && scores.every(Number.isFinite) &&
    box.appearance?.length===4 && box.appearance.every(Number.isFinite);
  const reviewed=full && valid;
  // At short range a broad oblique view can underestimate height.
  // Keep the full-frame and range checks. Require two independent views.
  const oblique=valid && car.xf>=2.4 && car.xf<12 && box.score>=.74 &&
    box.x>width*.01 && box.r<width*.99 && box.r-box.x>=width*.23 &&
    box.appearance[2]>.25 && scores[0]<.15 && scores[2]>.59;
  // Range rounding can push an already confirmed van a few centimetres
  // below the compact threshold. Require the current full rear and agreement
  // from all three classifiers. This exception never acquires a new van.
  const stableVan=entry.confirmed==="van" && at-entry.confirmedAt<=850 &&
    entry.streak>=2 && !entry.bridged && reviewed && box.type==="van" &&
    w>=1.92 && h>=1.62 && scores[2]>=.62 && box.appearance[2]>=.60 &&
    box.rear?.scores?.[2]>=.60 && !box.rear.pickup;
  evidence.push({at,
    van:w>=2.01 && w<=3.25 && h<=2.8 && ((reviewed && scores[2]>=.52 &&
      scores[0]<.25 && box.appearance[2]>.19 && h>=1.65) || (oblique && h>=1.35)),
    // A broad view changing to a rear view may briefly fall outside
    // the acquisition gate. This weaker check only renews a recent pair.
    stillVan:valid && box.x>width*.01 && box.r<width*.99 &&
      car.xf>=2.4 && car.xf<=27 && w>=1.90 && w<=3.25 && h>=1.55 && h<=2.8 &&
      scores[2]>.50 && scores[0]<.18 && box.appearance[2]>.30 && box.appearance[3]<.20,
    suv:reviewed && scores[1]>=.68 && scores[2]<.17 &&
      box.appearance[1]>.27 && !box.shape && !box.longBody && !box.carrier &&
      w>=1.90 && w<=2.95 && h>=1.50 && h<=2.48,
    tallSuv:tallSuv(box,w,h,reviewed),
    scores:reviewed || oblique ? scores : null,
    // Two unambiguous rear views can arrive half a second apart. Check
    // the scale at *each* capture, including the second one.
    strong:(full && box.shape===true && w>=2.14 && w<=3.25 && h>=1.78 && h<=2.75) ||
      (box.longBody===true && car.xf>=2.35 && car.xf<=24 &&
       w>=2.02 && w<=3.25 && h>=1.35 && h<=2.65),
    // Small boxy cars can repeatedly receive a van label even with
    // no fine-grained appearance scores. Require three close, aligned,
    // uncropped observations before withholding that label.
    narrow:!stableVan && box.x>width*.01 && box.r<width*.99 && car.xf>=2.4 && car.xf<=7 &&
      w<1.96 && h<2 && box.score>=.6 && box.type==="van",
    w,h,carrier:full && box.carrier===true && w>=2.1 && h>=1.65,
    compact:!stableVan && box.x>width*.01 && box.r<width*.99 && car.xf>=2.4 &&
      w<2 && (h<1.55 || (car.xf<5 && h<1.85))});
  entry.extents=evidence;
  // At higher frame rates an intervening view can be inconclusive.
  // Never bridge a compact classification or a broken match.
  const b=evidence.at(-1);
  const a=entry.streak<1 ? null : evidence.at(-2)?.strong ? evidence.at(-2) :
    entry.streak>=2 ? evidence.at(-3) : null;
  if (a?.strong && b.strong && at-a.at>=205 && at-a.at<=780 &&
      Math.abs(a.w-b.w)<.55 && Math.abs(a.h-b.h)<.46 &&
      !evidence.slice(-3).some(v=>v.compact)) return "van";
  // Only a continuous pair may speed up an initial decision. The
  // support must be spatially consistent at both capture times.
  const previous=evidence.at(-2);
  if (entry.streak>=1 && previous?.scores && b.scores &&
      at-previous.at>=205 && at-previous.at<=780 &&
      Math.abs(previous.w-b.w)<.50 && Math.abs(previous.h-b.h)<.40 &&
      !evidence.slice(-3).some(v=>v.compact)) {
    if (previous.van && b.van && Math.max(previous.scores[2],b.scores[2])>=.70)
      return "van";
    if (previous.suv && b.suv && !evidence.some(v=>v.carrier || v.strong || v.van))
      return "suv";
  }
  if (evidence.length<3 || at-evidence[0].at<380) return null;
  const renewing=entry.confirmed==="suv" && at-entry.confirmedAt<=1000 &&
    !entry.bridged && reviewed && box.id===2 && h>=1.73 && h>=w*.81 &&
    w>=1.85 && w<=2.5 && scores[2]<.15 && box.rear?.scores?.[2]<.23 &&
    scores[1]>=.30 && box.appearance[1]>=.23;
  if (entry.streak>=2 && (b.tallSuv || renewing) &&
      evidence.filter(v=>v.tallSuv).length>=(renewing ? 2 : 3) &&
      !evidence.some(v=>v.compact || v.carrier || v.strong || v.van) &&
      evidence.every(v=>Math.abs(v.w-w)<.4 && Math.abs(v.h-h)<.4)) return "tallSuv";
  const votes=evidence.filter(x=>x.carrier).length;
  if (votes>=3 && evidence.slice(-2).some(x=>x.carrier)) return "van";
  if (evidence.filter(x=>x.compact).length>=3 || (entry.streak>=2 &&
      evidence.slice(-3).every(x=>x.narrow))) return "compact";
  // Avoid flashing SUV while two independent, size-supported MPV
  // observations are waiting for a deciding view. No extra votes.
  if (votes===2 && evidence.length<=4) return "undecided";
  return null;
}

import {rearTrend} from "./rear-features.mjs";
import {splitReturn} from "./live-depth.mjs";
import {paintWeight} from "./live-road.mjs";
export class CameraFusion {
  constructor() {
    this.history=new TypeHistory();
    this.memory=new TypeMemory();
    this.optical=new CameraTracks();
    this.samples=new Map();
    this.evidence=new Map();
    this.clear();
  }
  clear() {
    this.history.clear();
    this.memory.clear();
    this.optical.clear();
    this.samples.clear();
    this.evidence.clear();
    this.last=this.tick=-Infinity;
    this.expiry=Infinity;
  }

  remember(cars,now) {
    if (!Number.isFinite(now)) return;
    if (now<this.tick || now-this.tick>1000) this.clear();
    const previousTick=this.tick;
    this.tick=now;
    for (const car of cars) {
      const s=car.observation;
      const ring=this.samples.get(car.id)||[];
      // Display state can change between radar packets. Block late crops
      // until a new measured rear is available, even on a repeated tick.
      const blocked=s?.lost || car.handoff || car.oncoming || car.rangeOnly || car.fadingEstimate || !s?.radar;
      // A radar slot can change without a position jump. Preserve the
      // body class, but require fresh colour and lamp evidence on that slot.
      const switched=ring.length && ring.sensorId!==car.sensorId && s?.at>ring.at(-1).at;
      // Overlap suppression can remove a rear from the sampled list
      // without retiring its radar ID. Count display ticks, not packets:
      // repeated draws of a visible car must keep their evidence.
      const returned=ring.length && ring.lastShown!==previousTick;
      ring.lastShown=now;
      if (blocked || switched || returned) {
        ring.swatchSince=Infinity;
        const old=this.evidence.get(car.id);
        if (old) old.swatch=null;
      }
      if (!s || s.lost || !Number.isFinite(s.at) || !Number.isFinite(s.last) ||
          !Number.isFinite(s.xf) || !Number.isFinite(s.yl) ||
          !Number.isFinite(s.vx) || !Number.isFinite(s.vy)) continue;
      if (!ring.length) ring.splitAt=s.at;
      if (ring.length && s.at<=ring.at(-1).at) continue;
      // Never reuse the old body or interpolate across a discontinuous
      // sensor identity. Reject pending camera work from before the split.
      const prev=ring.at(-1);
      if (prev) {
        const dt=(s.at-prev.at)/1000;
        const dx=Math.abs(s.xf-prev.xf-prev.vx*dt);
        const dy=Math.abs(s.yl-prev.yl-prev.vy*dt);
        // A slot change with continuous motion is normal. A simultaneous
        // position jump inside the wider display gate invalidates the crop.
        const relink=s.radar && prev.radar && ring.sensorId!=null &&
          car.sensorId!=null && car.sensorId!==ring.sensorId;
        if (splitReturn(prev,s,relink,returned,dt,dx,dy) || dt>.70 || dx>3.5+6*dt || dy>1.45+2*dt ||
            (relink && (dx>1.6+4*dt || dy>.65+1.5*dt))) {
          ring.length=0;
          ring.splitAt=s.at;
          ring.supported=false;
          this.evidence.delete(car.id);
          this.history.forget(car.id);
          this.memory.forget(car.id);
        }
      }
      // Keep a gap in camera association even if the worker returns after
      // the lead has recovered. Never interpolate through a fading estimate.
      if (!ring.length || ring.sensorId!==car.sensorId || !s.radar) ring.slotSince=s.at;
      // Tint and lamp evidence need an uninterrupted measured rear. Do
      // not invalidate the independent vehicle type or range history.
      if (!blocked && ring.swatchSince===Infinity) ring.swatchSince=returned ? Math.max(now,s.at) : s.at;
      ring.sensorId=car.sensorId;
      if (s.radar) ring.supported=true;
      ring.push(car.rangeOnly || car.fadingEstimate ? {...s, estimateOnly:true} : s);
      while(ring.length>16 || s.at-ring[0].at>600) ring.shift();
      this.samples.set(car.id,ring);
      this.expiry=Math.min(this.expiry,s.at+800);
    }
    // A deadline may be early after a renewal but can never be late.
    // Avoid iterating both maps at display refresh rate.
    if (now<=this.expiry) return;
    this.expiry=Infinity;
    for (const [id,ring] of this.samples) {
      const end=ring.at(-1).at+800;
      if (now<=end) { this.expiry=Math.min(this.expiry,end); continue; }
      this.samples.delete(id);
      this.evidence.delete(id);
      this.history.forget(id);
      this.memory.forget(id);
    }
    for (const [id,e] of this.evidence) {
      const end=e.at+1500;
      if (now>end) this.evidence.delete(id);
      else this.expiry=Math.min(this.expiry,end);
    }
  }

  targets(at,cars,yaw=NaN) {
    const aligned=[];
    if (!Number.isFinite(at) || at<=this.last) return aligned;
    for (const c of cars) {
      if (c.marker || (c.rangeOnly && !c.cameraRangeOnly) || c.fadingEstimate ||
          c.opacity<.35 || c.observation?.lost) continue;
      const ring=this.samples.get(c.id);
      if (!ring) {
        if (!c.observation) aligned.push(...targetsAtFrame([c]));
        continue;
      }
      let prev,next;
      for (let i=ring.length-1;i>=0;i--) if (ring[i].at<=at) {prev=ring[i];next=ring[i+1];break;}
      if (!prev || prev.estimateOnly || at-prev.last>180 || at-prev.at>150) continue;
      if (next?.estimateOnly && at>prev.at) continue;
      const dt=(at-prev.at)/1000;
      let xf=prev.xf+prev.vx*dt,yl=prev.yl+prev.vy*dt;
      if (next && !next.estimateOnly && next.at-prev.at<=150 && next.at-next.last<=180) {
        const t=(at-prev.at)/(next.at-prev.at);
        xf=rangeAt(prev.xf,next.xf,prev.vx,next.vx,(next.at-prev.at)/1000,t);
        yl=lateralAt(prev.yl,next.yl,prev.vy,next.vy,(next.at-prev.at)/1000,t);
      } else if (dt>.05 && Math.abs(yaw)<=1.2 && Math.abs(yaw)*dt*xf>.75) {
        // A single extrapolation may put the crop on another car while turning.
        // Skip this image association only. Never move or discard the radar track.
        continue;
      }
      if (xf<2 || xf>48 || Math.abs(yl)>8) continue;
      const stationary=c.lead===1 && prev.vision && !ring.supported && !prev.radar &&
        Math.abs(prev.vx)<.35 && Math.abs(c.vAbs)<.35 && Math.abs(yl)<.8 && xf>=7;
      aligned.push({id:c.id,xf,yl,splitAt:ring.splitAt,radar:!!prev.radar,stationary,weak:c.lead===0 && prev.radar && !prev.vision &&
        (prev.raw || prev.slow)});
    }
    return aligned;
  }

  observe(targets,boxes,width,height,at,now,riders,trim=0) {
    if (![at,now].every(Number.isFinite) || at<=this.last || at>now || now-at>700) return [];
    this.last=at;
    // A completed camera job can outlive the last sample of its sensor
    // track. Reject it even when that ID has already been allocated again.
    const submitted=targets.length;
    targets=targets.filter(c=>{
      const splitAt=this.samples.get(c.id)?.splitAt;
      return at>=(splitAt??-Infinity) && (c.splitAt==null || c.splitAt===splitAt);
    });
    if (submitted && !targets.length) return [];
    const linked=this.optical.update(boxes,width,height,at);
    const matches=matchCamera(targets,boxes,width,height,trim);
    // A small change in pitch can briefly push an established pair
    // outside the nominal projection. Never widen acquisition. Inspect
    // surrounding alternatives before allowing a single bridge.
    if (matches.length<targets.length && matches.length<boxes.length) {
      const wide=matchCamera(targets,boxes,width,height,trim,1.85);
      for(const m of wide) {
        if (!(m.cost>1.28 && m.cost<=1.60) || m.box.score<.62 ||
            !["car","van","suv"].includes(m.type)) continue;
        const e=this.evidence.get(m.id);
        if (!e || e.track!==linked.get(m.box) || e.streak<2 || e.bridged ||
            at-e.pairedAt>550 || !(e.pairedAt-e.firstPair>=170) ||
            matches.some(p=>p.id===m.id || p.box===m.box)) continue;
        matches.push({...m,bridge:true});
      }
    }
    // Even if the detector still separates both boxes, a covered rear
    // must not renew the optical binding, crop history or horizon sample.
    const masked=obscuredRears(matches,targets);
    // A cut-in can hide a rear before the detector separates the two boxes.
    // Only veto body evidence. Never modify the measured track or lead distance.
    maskCutIn(matches,targets,width,height,masked,trim);
    maskTwinCrops(matches,masked);
    for(const m of matches) if(masked.has(m.id)) m.type=null;
    const byId=new Map(matches.map(m=>[m.id,m]));
    const ready=new Map(),compact=new Set(),pending=new Set();
    // A small COCO car box has no passenger-body classifier. Keep its
    // presence but don't let the default sedan vote win on tall returns.
    for (const c of targets) {
      const m=byId.get(c.id);
      if (masked.has(c.id)) continue;
      if (m) this.optical.bind(linked,m.box,c,at);
      if (m && linked.get(m.box)?.partial) m.type=null;
      if (m?.type!=="car" || !(m.box.generic || m.box.rear?.lowLight)) continue;
      const scale=(c.xf+1.5)/(.77*width);
      const w=(m.box.r-m.box.x)*scale, h=(m.box.b-m.box.y)*scale;
      if (m.box.generic && ((h>=1.80 && w>=1.82 && w<=2.62 && h>=.91*w) ||
          (c.xf>=21 && w>=2.40 && h>=1.70 && m.box.score<.60))) m.type=null;
      // Bright lamps can make a high, wide rear look like a sedan.
      // A withheld vote never promotes a van or creates a target.
      if (m.box.rear?.lowLight && w>=2.10 && w<=2.85 && h>=2 && h<=2.8 &&
          m.cost<=.50 && m.box.appearance?.[2]>=.18 && m.box.appearance[1]<.40) m.type=null;
    }
    // Require another good, well-aligned observation in the same frame.
    // A dark frame, dropout, empty detection list or conflict cannot dim a car.
    const reference=matches.some(m=>!masked.has(m.id) && m.box.score>=.65 && m.cost<=.7);
    const visibleScene=boxes.some(b=>b.id===2 && b.score>=.80 &&
      b.r-b.x>=width*.08 && b.b-b.y>=height*.12);
    for (const c of targets) {
      if (masked.has(c.id)) {
        const hidden=this.evidence.get(c.id);
        if(hidden)hidden.swatch=null;
        continue;
      }
      const entry=this.evidence.get(c.id)||{at:-Infinity,miss:0,scale:1};
      const match=byId.get(c.id);
      const track=match && linked.get(match.box);
      if (at-entry.at>850 || (track && entry.track && track!==entry.track)) {
        this.history.forget(c.id);
        entry.confirmed=null;
        entry.pairedAt=entry.firstPair=-Infinity;
        entry.track=null;
        entry.extents=[];
        entry.sizes=[];
        entry.fullRear=null;
        entry.steady=null;
        entry.measuredVan=null;
        entry.measuredSuv=null;
        entry.passenger=null;
        entry.departure=null;
        entry.roof=null;
        entry.rears=[];
        entry.promotedAt=-Infinity;
        entry.miss=0;
        entry.streak=0;
        entry.lastNamed=null;
      }
      entry.bridged=!!match?.bridge;
      const clipped=track?.partial;
      const sample=match?.box.swatch;
      entry.swatch=sample && at>=(this.samples.get(c.id)?.swatchSince??-Infinity) &&
        c.radar && !c.weak && !clipped && !match.bridge && track &&
        match.cost<=.72 && now-at<=450 && Math.abs(c.yl)<5 && c.xf>=4 && c.xf<=32
          ? rearTrend(entry.swatch,sample,at,track) : null;
      const profile=bodyProfile(entry,c,clipped ? null : match,width,at);
      const side=profile==="side" || profile==="car";
      if (side && match.type==="suv") match.type=null;
      if (profile==="car" && entry.streak>=2 && entry.track===track &&
          (!entry.confirmed || entry.confirmed==="car")) ready.set(c.id,"car");
      if (side) entry.track=track;
      const partial=clipped || side;
      const fullMatch=partial ? null : match;
      const live=this.history.value(c.id,at);
      const slotSince=this.samples.get(c.id)?.slotSince;
      if (entry.passenger?.at<slotSince) entry.passenger=null;
      const supported=passengerSequence(entry,c,at<slotSince?null:fullMatch,width,height,at,live);
      const steady=steadyRear(entry,c,fullMatch,width,at,live);
      const keepVan=measuredVan(entry,c,fullMatch,width,at,live);
      const shortRoof=recedingRear(entry,c,match,width,at) &&
        this.history.value(c.id,at)==="van";
      if (partial && shortRoof) ready.set(c.id,"van");
      const keepSuv=continueSuv(entry,c,fullMatch,width,at,live);
      const rear=rearDecision(entry,c,fullMatch,width,at) || (keepSuv ? "suv" : null);
      const leaving=departingVan(entry,c,fullMatch,width,at,
        entry.confirmed==="van" && this.history.value(c.id,at)==="van");
      if (track && !partial) {
        entry.track=track;
        const hasView=match.cost<=.98 && match.box.score>=.52;
        let geometry=hasView && (match.box.appearance || match.type==="van")
          ? checkCarrier(entry,c,match.box,width,at) : null;
        // Three nonconsecutive compact estimates in the five-view window
        // can include old clipped rooflines. Require a fresh compact pair
        // before revoking a size-confirmed, continuously departing van.
        if (geometry==="compact" && leaving && entry.extents?.at(-1)?.at===at &&
            entry.extents.slice(-3,-1).every(v=>!v.compact && v.h>=1.85) &&
            entry.extents.at(-1).h>=1.80) geometry=null;
        if (profile==="compact") geometry="compact";
        if (geometry==="compact") {
          entry.promotedAt=-Infinity;
          compact.add(c.id);
          if (this.history.value(c.id,at)==="van") this.history.forget(c.id);
          if (entry.confirmed==="van") entry.confirmed=null;
        }
        if (hasView && match.box.appearance) {
          if (!(at-entry.pairedAt<=780)) entry.firstPair=at;
          entry.pairedAt=at;
          let type=consensus(track,at);
          let renewal=false;
          if (geometry==="tallSuv" && !entry.bridged && match.cost<=.5 &&
              this.history.value(c.id,at)!=="van") type="suv";
          if (geometry==="suv" && !type && !this.history.value(c.id,at)) type="suv";
          if (geometry==="van") {
            type="van";
            entry.promotedAt=at;
          } else if (geometry!=="compact" && entry.confirmed==="van" &&
              entry.streak>=3 && at-entry.confirmedAt<=1000 && at-entry.promotedAt<=2400 &&
              this.history.value(c.id,at)==="van" && !entry.bridged &&
              entry.extents.at(-1)?.at===at && entry.extents.length>=2 &&
              entry.extents.slice(-2).every(s=>at-s.at<=1000 && !s.compact && s.stillVan)) {
            // One missing crop can reset firstPair even when the box
            // and sensor never separated. Renew only a still-live label
            // without extending the initial promotion time.
            type="van";
            renewal=true;
          } else if (at-entry.promotedAt<1250 && this.history.value(c.id,at)==="van" &&
              entry.streak>=2 && match.box.bodyReview?.[2]>.48 && match.box.bodyReview[0]<.22 &&
              match.box.appearance[3]<.22 && geometry!=="compact") {
            type="van";
          } else if (at-entry.promotedAt<950 && this.history.value(c.id,at)==="van" &&
              geometry!=="compact" && match.box.appearance[2]>.29 &&
              match.box.appearance[1]<.55 && match.box.appearance[3]<.22) {
            // One ambiguous following view cannot reverse a recent pair.
            type="van";
          }
          if ((geometry==="undecided" || entry.extents.at(-1)?.strong) && !this.history.value(c.id,at)) {
            pending.add(c.id);
            if (type==="suv") type=null;
          }
          if (geometry==="compact" && type==="van") type=null;
          if (type && (renewal || at-entry.firstPair>=170)) ready.set(c.id,type);
        }
        // A receding van can alternate between the truck and bus detectors.
        // If both are relabelled as SUV without passenger-car evidence, avoid
        // overwriting a live, size-confirmed van solely with those votes.
        if (entry.confirmed==="van" && entry.streak>=4 && !entry.bridged &&
            at-entry.promotedAt<=3200 && this.history.value(c.id,at)==="van" &&
            match.type==="suv" && [5,7].includes(match.box.id) &&
            match.cost<=.40 && match.box.score>=.55 && !match.box.appearance &&
            match.box.x>width*.01 && match.box.r<width*.99 &&
            c.xf>=3 && c.xf<=20) {
          const scale=(c.xf+1.5)/(.77*width);
          const w=(match.box.r-match.box.x)*scale, h=(match.box.b-match.box.y)*scale;
          if (w>=1.92 && w<=2.60 && h>=1.65 && h<=2.55) ready.set(c.id,"van");
        }
        if (rear && geometry!=="compact" && geometry!=="undecided" &&
            geometry!=="van" && (rear==="van" || (at-entry.promotedAt>1800 &&
              this.history.value(c.id,at)!=="van"))) ready.set(c.id,rear);
        if ((leaving || shortRoof || keepVan) && geometry!=="compact") ready.set(c.id,"van");
        if (steady && !ready.has(c.id) && geometry!=="compact" && geometry!=="undecided")
          ready.set(c.id,steady);
        if (supported && !ready.has(c.id) && (supported==="car" || geometry!=="compact"))
          ready.set(c.id,supported);
        // At 2 Hz one untyped observation spans the vote timeout. A fresh
        // well-aligned match on the very same optical and sensor pair can
        // renew the existing body without accepting an old vote as new.
        if (!ready.has(c.id) && !match.bridge && match.type===entry.confirmed &&
            entry.lastNamed===entry.confirmed && entry.streak>=4 &&
            at-entry.confirmedAt<=1050 &&
            match.cost<=.40 && match.box.score>=.70 && !match.box.generic &&
            geometry!=="compact" && geometry!=="undecided") {
          const label=entry.confirmed;
          const index=label==="suv"?1:label==="van"?2:-1;
          const rear=match.box.rear;
          if (index>=0 && !rear?.pickup && rear?.scores?.[index]>=.50 &&
              match.box.bodyReview?.[index]>=.36 && match.box.appearance?.[index]>=.25 &&
              (label!=="suv" || !(match.box.shape || match.box.carrier || match.box.longBody)))
            ready.set(c.id,label);
        }
      }
      const miss=!match && c.weak && reference && exposed(c,boxes,width,height);
      // A parked vision-only return can be a wall. Keep the range but
      // withhold the mesh only after two seconds of clear, repeated misses.
      // Never demote a track that has had radar or a paired camera box.
      const ring=this.samples.get(c.id);
      if (ring && match) ring.supported=true;
      if (c.stationary && ring && !ring.supported && visibleScene &&
          exposed(c,boxes,width,height)) {
        if (at-entry.at>600 || entry.emptySince==null) entry.emptySince=at;
      } else entry.emptySince=null;
      entry.miss=miss ? entry.miss+1 : 0;
      entry.at=at;
      entry.weak=c.weak;
      entry.streak=match ? (entry.streak||0)+1 : 0;
      if (match?.type) {
        entry.lastNamed=match.type;
        entry.namedAt=at;
      }
      if (!miss) entry.scale=1;
      this.evidence.set(c.id,entry);
      this.expiry=Math.min(this.expiry,at+1500);
    }
    for (const c of targets) if (c.xf<20 && !byId.has(c.id)) this.memory.miss(c.id,at);
    for (const hint of riders || []) {
      // Tail lamps at night can look faintly like a motorcycle. A clear box as
      // wide as a car on the same target outweighs anything but a strong sign.
      if (masked.has(hint.id)) continue;
      const target=targets.find(c=>c.id===hint.id);
      if (!target || target.weak || target.radar===false) continue;
      const box=byId.get(hint.id)?.box, xf=target.xf;
      const solid=box && box.id!==3 && box.score>=.6 && (box.r-box.x)*(xf+1.5)/(width*.77)>=1.5;
      this.memory.rider(hint.id,solid && hint.cycle<.25 ? 0 : hint.cycle,at);
    }
    for (const m of matches) if (!m.bridge && m.box.look && !masked.has(m.id))
      this.memory.add(m.id,m.box,width,at,sizeScores(m.box,targets.find(c=>c.id===m.id)?.xf,width,height));
    // A bridge may maintain a previously confirmed mesh, never cast
    // the deciding vote for a different class.
    this.history.observe(matches.filter(m=>m.type && m.box.score>=.42 &&
      !(m.type==="van" && compact.has(m.id)) &&
      !(m.type==="suv" && pending.has(m.id)) &&
      (!ready.has(m.id) || ready.get(m.id)===m.type) &&
      (!m.bridge || this.history.value(m.id,at)===m.type)),at,now);
    for (const [id,type] of ready) this.history.confirmBody(id,type,at);
    for (const {id,type:local} of matches) {
      const type=ready.get(id)||local;
      const e=this.evidence.get(id);
      if (e && type && this.history.value(id,at)===type) {
        e.lastNamed=type;
        e.namedAt=at;
        e.confirmed=type;
        e.confirmedAt=at;
      }
    }
    return masked.size ? matches.filter(m=>!masked.has(m.id)) : matches;
  }

  apply(cars,now) {
    for (const c of cars) {
      if(c.cameraPaint!=null)c.cameraPaint=c.paintMix=undefined;
      if(c.lampRise)c.lampRise=false;
      if (c.marker || c.rangeOnly) continue;
      const e=this.evidence.get(c.id);
      const s=c.observation;
      if (e?.emptySince!=null && e.at-e.emptySince>=2000 && now>=e.at && now-e.at<=950 &&
          !this.samples.get(c.id)?.supported && c.lead===1 && s?.vision && !s.radar &&
          !s.lost && !c.fadingEstimate && Math.abs(s.vx)<.35 && Math.abs(c.vAbs)<.35 &&
          s.xf>=7 && Math.abs(s.yl)<.8 && now-s.last<=180) {
        c.cameraRangeOnly=c.rangeOnly=true;
        continue;
      }
      if (e && s && !c.lead && !c.leadBlend && !s.vision && s.radar &&
          (s.raw || s.slow) && e.weak && now>=e.at && now-e.at<=1100) {
        const dt=Math.min(100,Math.max(0,now-(e.draw??now)));
        e.draw=now;
        e.scale=Math.max(.18,Math.min(1,e.scale+(e.miss>=3 ? -1 : 1)*dt/240));
        c.opacity*=e.scale;
      }
      c.vehicleType=this.history.value(c.id,now);
      // A brief loss of the fine-grained type need not change the mesh when
      // the same radar track still has positive visual support.
      if (!c.vehicleType && e?.confirmed && e.streak>=3 && e.lastNamed===e.confirmed &&
          now>=e.at && now-e.at<=700 && now-e.namedAt<=1500 && now-e.confirmedAt<=1500)
        c.vehicleType=e.confirmed;
      // Very large lorries are told apart by the older rules, and riders first
      // of all by the two-wheeler seen exactly where the radar holds the target.
      if (this.memory.riding(c.id,now)) c.vehicleType="bike";
      else if (!["bike","heavy"].includes(c.vehicleType))
        c.vehicleType=this.memory.value(c.id,now) || c.vehicleType;
      const v=e?.swatch;
      if(v && s?.radar && !s.lost && !c.handoff && !c.fadingEstimate && !c.oncoming &&
         now>=v.at && now-v.at<550 && v.at>= (this.samples.get(c.id)?.splitAt??0) &&
         ["car","suv","van"].includes(c.vehicleType)){
        if(v.streak>=3 && v.paint){
          c.cameraPaint=v.paint;
          c.paintMix=paintWeight(e,v,now);
        }
        c.lampRise=v.rise>=2;
      }
    }
  }
}

// Another radar-associated object covers the lower rear. Do not use its
// silhouette to reclassify the vehicle behind it. Keep both radar returns.
export function obscuredRears(matches, targets) {
  const hidden = new Set();
  if (matches.length<2) return hidden;
  const range = new Map(targets.map(t=>[t.id,t.xf]));
  for (const m of matches) {
    const b=m.box, w=b.r-b.x, h=b.b-b.y;
    let leftCover=0,rightCover=0;
    if (!(w>0 && h>0)) continue;
    for (const n of matches) {
      const front=n.box;
      if (m===n || n.bridge || !(front.score>=.65 && n.cost<=.8 &&
          range.get(n.id)+2<range.get(m.id) && front.b>b.b+.05*h)) continue;
      const overlap=Math.min(front.r,b.r)-Math.max(front.x,b.x);
      if (!(overlap>0 && front.y<=b.b-.3*h)) continue;
      // Two distinct foreground vehicles can each cover less than 40%
      // while together hiding most of the rear. Count each edge once.
      if(front.x<=b.x) leftCover=Math.max(leftCover,overlap);
      if(front.r>=b.r) rightCover=Math.max(rightCover,overlap);
      if (overlap>=.4*w || leftCover+rightCover>=.55*w) {
        hidden.add(m.id);
        break;
      }
    }
  }
  return hidden;
}

// Class-specific NMS may keep the same silhouette twice. A competing
// crop can veto appearance evidence only, never a sensor track.
export function maskTwinCrops(matches,hidden) {
  for(let i=0;i<matches.length;i++) {
    const a=matches[i], x=a.box;
    for(let j=i+1;j<matches.length;j++){
      const b=matches[j], y=b.box;
      const w=Math.min(x.r,y.r)-Math.max(x.x,y.x);
      const h=Math.min(x.b,y.b)-Math.max(x.y,y.y);
      if(!(w>0 && h>0 && Math.abs(x.b-y.b)<.09*h)) continue;
      const union=(x.r-x.x)*(x.b-x.y)+(y.r-y.x)*(y.b-y.y)-w*h;
      if(w*h<.76*union)continue;
      if(a.bridge!==b.bridge && !!a.bridge!==!!b.bridge) hidden.add(a.bridge?a.id:b.id);
      else if(Math.abs(a.cost-b.cost)>.32) hidden.add(a.cost>b.cost?a.id:b.id);
      else {hidden.add(a.id);hidden.add(b.id);}
    }
  }
}

export function maskCutIn(matches,targets,width,height,hidden,trim=0){
  if (!matches.length || targets.length<=matches.length || !(width>0 && height>0)) return;
  for(const front of targets) {
    if(!front.radar || front.weak || front.xf<3 || front.xf>24 ||
        !Number.isFinite(front.yl) || matches.some(m=>m.id===front.id)) continue;
    const f=.77*width/(front.xf+1.5);
    const x=.51*width-front.yl*f;
    if(x<0 || x>width) continue;
    for(const m of matches){
      const b=m.box,w=b.r-b.x,h=b.b-b.y;
      if (!(w>0 && h>0 && x>b.x+.12*w && x<b.r-.12*w) || hidden.has(m.id))continue;
      const back=targets.find(t=>t.id===m.id);
      if(!back || !(back.xf>front.xf+3 && front.xf<back.xf*.83))continue;
      const base=height*.445;
      // Require substantial overlap even with a narrow foreground vehicle.
      const corrected=base+(Math.abs(trim)>=.006 && Math.abs(trim)<=.03 ? trim*height : 0);
      if(Math.min(base,corrected)+1.4*f>b.b+.12*h && Math.max(base,corrected)+.18*f<b.b-.28*h &&
          Math.min(b.r,x+.62*f)-Math.max(b.x,x-.62*f)>.57*w) hidden.add(m.id);
    }
  }
}
