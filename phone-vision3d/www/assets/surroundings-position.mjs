import { mapPose } from "./map-scenery.js";

// Coordinates from the comma GNSS stream. A position can drive tile selection
// before a reliable course exists. Never assume a stationary car faces north.
const fixLifetime=1800;

function reachable(from,to,speed) {
  const elapsed=(to.at-from.at)/1000;
  if (elapsed<0 || elapsed>=fixLifetime/1000) return false;
  const distance=Math.hypot((to.lon-from.lon)*Math.cos(to.lat*Math.PI/180),to.lat-from.lat)*111320;
  const rate=Number.isFinite(speed) && speed>=0 ? Math.min(65,speed+9) : 65;
  return distance<=16+rate*elapsed;
}

function turn(a,b) {
  return Math.abs(((b-a+540)%360)-180);
}

// carState reports a standstill as a speed that wavers around zero. A reading of
// -0.001 m/s is still standing still, not a missing speed.
const wheelSpeed=speed => Number.isFinite(speed) && speed>-1 ? Math.max(0,speed) : speed;

export class SurroundingsPosition {
  constructor() { this.reset(); }

  reset() {
    this.motionFix = null;
    this.motionBarrier = -Infinity;
    this.fix = this.anchor = this.courseOrigin = this.pending = this.stop = null;
    this.accuracy = this.stopAccuracy = Infinity;
    this.heading = this.pendingHeading = null;
    this.lastHeading = this.stamp = -Infinity;
  }

  observe(sample, now, vehicleSpeed) {
    vehicleSpeed=wheelSpeed(vehicleSpeed);
    const {latitude:lat, longitude:lon, speed, bearingDeg, bearingAccuracyDeg,
      hasFix, horizontalAccuracy, unixTimestampMillis} = sample ?? {};
    const stamped = Number.isFinite(unixTimestampMillis) && unixTimestampMillis>0;
    if (stamped && unixTimestampMillis<=this.stamp) return;
    if (!Number.isFinite(now) || hasFix !== true || !Number.isFinite(lat) || !Number.isFinite(lon) ||
        Math.abs(lat)>=85 || Math.abs(lon)>180 || (!lat && !lon) ||
        (horizontalAccuracy != null && !(horizontalAccuracy>=0 && horizontalAccuracy<=20))) {
      const lastStamp=stamped ? unixTimestampMillis : this.stamp;
      this.reset();
      this.stamp=lastStamp;
      return;
    }
    const point={lat,lon,at:now};
    const measured=Number.isFinite(speed) && speed>=2 && Number.isFinite(bearingDeg) &&
      bearingDeg>=0 && bearingDeg<=360 &&
      (bearingAccuracyDeg == null || (bearingAccuracyDeg>=0 && bearingAccuracyDeg<=25));
    const motion=Number.isFinite(vehicleSpeed) && vehicleSpeed>=0 ? vehicleSpeed : speed;
    if (this.fix && !this.position(now)) this.reset();
    if (stamped) this.stamp=unixTimestampMillis;
    if (this.fix && !reachable(this.fix,point,motion)) {
      // A single outlier must never request a new map, change the course or
      // renew the old fix. Confirm a new cluster with an independent sample.
      if (!this.pending || now<=this.pending.at || !reachable(this.pending,point,motion)) {
        this.pending={...point,measured};
        return;
      }
      this.anchor=this.courseOrigin=this.heading=this.stop=this.pendingHeading=null;
      this.lastHeading=-Infinity;
    }
    // A lost wheel sample must not lock the map to a false standstill.
    // Require two coherent fixes and keep the fallback out of the speed HUD.
    const prior=this.fix, elapsed=prior ? (now-prior.at)/1000 : 0;
    this.motionFix=null;
    if (measured && speed<=55 && horizontalAccuracy>0 && horizontalAccuracy<=5 &&
        elapsed>=.08 && elapsed<=1.5 && this.accuracy<=5 && !this.pending &&
        !this.stop && prior.at>this.motionBarrier &&
        Number.isFinite(this.heading) && turn(this.heading,bearingDeg)<30) {
      const dx=(lon-prior.lon)*111320*Math.cos(lat*Math.PI/180), dy=(lat-prior.lat)*111320;
      const along=dx*Math.sin(bearingDeg*Math.PI/180)+dy*Math.cos(bearingDeg*Math.PI/180);
      if (along>speed*elapsed*.4 && Math.abs(along-speed*elapsed)<Math.max(2,speed*elapsed*.6) &&
          Math.hypot(dx,dy)-along<1) this.motionFix={speed,at:now};
    }
    this.pending=null;
    if (!measured || motion<2) this.pendingHeading=null;
    // A fresh wheel-speed reading takes precedence over a noisy GNSS speed.
    // Pin both map selection and rendering, never the timestamp or expiry.
    if (Number.isFinite(motion) && motion>=0 && motion<.3) {
      if(!this.stop) {
        this.stop=point;
        this.stopAccuracy=horizontalAccuracy ?? Infinity;
      }
      const drift=Math.hypot((lon-this.stop.lon)*Math.cos(lat*Math.PI/180),lat-this.stop.lat)*111320;
      if (this.fix && drift<9) {
        // A held pose does not make a new, inaccurate fix precise.
        this.accuracy=Math.max(this.stopAccuracy,horizontalAccuracy ?? Infinity,drift);
        this.fix={...this.stop,at:now};
        return;
      }
      // Once the old anchor is abandoned, do not snap back to it.
      this.stop=point;
      this.stopAccuracy=horizontalAccuracy ?? Infinity;
    } else this.stop=null;
    const east=(lon-(this.anchor?.lon ?? lon))*111320*Math.cos(lat*Math.PI/180);
    const north=(lat-(this.anchor?.lat ?? lat))*111320;
    const distance=Math.hypot(east,north);
    if (measured && motion>=2) {
      // Hold just the orientation for one large reversal. Continue moving
      // with the accepted positions and allow a consistent new direction.
      const sudden=Number.isFinite(this.heading) &&
        turn(this.heading,bearingDeg)>45+Math.max(0,now-this.lastHeading)*.09;
      if (sudden && (this.pendingHeading==null || turn(this.pendingHeading,bearingDeg)>25)) {
        this.pendingHeading=bearingDeg;
      } else {
        this.pendingHeading=null;
        this.heading=bearingDeg;
        this.lastHeading=now;
      }
      this.anchor=point;
    } else if (this.anchor && distance>=Math.max(9,2*(horizontalAccuracy||0)) &&
        now>this.anchor.at && now-this.anchor.at<=5000 && motion>=2 && speed>=2) {
      this.heading=(Math.atan2(east,north)*180/Math.PI+360)%360;
      this.lastHeading=now;
      this.anchor=point;
    } else if (!this.anchor || now-this.anchor.at>5000) this.anchor=point;
    if (now===this.lastHeading) this.courseOrigin=point;
    this.fix=point;
    this.accuracy=horizontalAccuracy ?? Infinity;
  }

  drawingSpeed(now, wheel) {
    if (Number.isFinite(wheel)) {
      // A standstill can arrive between fixes. A brief wheel dropout
      // must not revive a pre-stop pair or pair across that stop.
      if (wheel<.3 && Number.isFinite(now)) {
        this.motionFix=null;
        this.motionBarrier=now;
      }
      return wheel;
    }
    const p=this.motionFix;
    return p && !this.pending && !this.stop && now>=p.at && now-p.at<650 ? p.speed : 0;
  }

  position(now) {
    return this.fix && now>=this.fix.at && now-this.fix.at<fixLifetime ? this.fix : null;
  }

  // The measured position itself, for finding the lane on a surveyed map.
  measured(now, speed) {
    const p=this.pose(now,speed), fix=this.fix;
    return p && {lat:fix.lat,lon:fix.lon,heading:p.heading%360,receipt:fix.at,accuracy:this.accuracy};
  }

  pose(now, speed) {
    speed=wheelSpeed(speed);
    const p=this.position(now);
    if (!p || !Number.isFinite(this.heading) || !this.courseOrigin) return null;
    if (this.pending && !this.pending.measured && !this.stop) return null;
    // Hold the last measured direction at a red light only with continuing
    // fresh fixes close to the stop. Do not allow creeping GPS drift to
    // rotate the world, nor extrapolate across a gap in reception.
    const stopped=Number.isFinite(speed) && speed>=0 && speed<2;
    const drift=Math.hypot((p.lon-this.courseOrigin.lon)*Math.cos(p.lat*Math.PI/180),
      p.lat-this.courseOrigin.lat)*111320;
    if (now-this.lastHeading > (stopped && drift<9 ? 120000 : fixLifetime)) return null;
    const pose=mapPose(null, Infinity, {
      xPosLon:p.lon,xPosLat:p.lat,xPosAngle:this.heading
    }, now-p.at,this.stop && speed<.3 ? 0 : speed);
    return pose && {...pose,source:"gpsLocationExternal",receipt:p.at};
  }
}
