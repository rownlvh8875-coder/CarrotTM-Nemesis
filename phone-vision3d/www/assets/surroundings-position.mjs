import { mapPose } from "./map-scenery.js";

// Coordinates from the comma GNSS stream. A position can drive tile selection
// before a reliable course exists. Never assume a stationary car faces north.
export class SurroundingsPosition {
  constructor() { this.reset(); }

  reset() {
    this.fix = this.anchor = this.courseOrigin = null;
    this.heading = null;
    this.lastHeading = this.stamp = -Infinity;
  }

  observe(sample, now) {
    const {latitude:lat, longitude:lon, speed, bearingDeg, bearingAccuracyDeg,
      hasFix, horizontalAccuracy, unixTimestampMillis} = sample ?? {};
    if (!Number.isFinite(now) || hasFix !== true || !Number.isFinite(lat) || !Number.isFinite(lon) ||
        Math.abs(lat)>=85 || Math.abs(lon)>180 || (!lat && !lon) ||
        (horizontalAccuracy != null && !(horizontalAccuracy>=0 && horizontalAccuracy<=20))) {
      this.reset();
      return;
    }
    const stamped = Number.isFinite(unixTimestampMillis) && unixTimestampMillis>0;
    if (stamped && unixTimestampMillis<=this.stamp) return;
    if (this.fix && (now<this.fix.at || now-this.fix.at>=1800)) this.reset();
    if (stamped) this.stamp=unixTimestampMillis;
    const east=(lon-(this.anchor?.lon ?? lon))*111320*Math.cos(lat*Math.PI/180);
    const north=(lat-(this.anchor?.lat ?? lat))*111320;
    const distance=Math.hypot(east,north);
    const point={lat,lon,at:now};
    if (this.anchor && distance>16+Math.max(0,now-this.anchor.at)*.065) {
      // A jump must not create a bearing or inherit the old orientation.
      this.anchor=null;
      this.heading=null;
    }
    if (Number.isFinite(speed) && speed>=2 && Number.isFinite(bearingDeg) &&
        bearingDeg>=0 && bearingDeg<=360 &&
        (bearingAccuracyDeg == null || (bearingAccuracyDeg>=0 && bearingAccuracyDeg<=25))) {
      this.heading=bearingDeg;
      this.lastHeading=now;
      this.anchor=point;
    } else if (this.anchor && distance>=Math.max(9,2*(horizontalAccuracy||0)) &&
        now>this.anchor.at && now-this.anchor.at<=5000 && speed>=2) {
      this.heading=(Math.atan2(east,north)*180/Math.PI+360)%360;
      this.lastHeading=now;
      this.anchor=point;
    } else if (!this.anchor || now-this.anchor.at>5000) this.anchor=point;
    if (now===this.lastHeading) this.courseOrigin=point;
    this.fix=point;
  }

  position(now) {
    return this.fix && now>=this.fix.at && now-this.fix.at<1800 ? this.fix : null;
  }

  pose(now, speed) {
    const p=this.position(now);
    if (!p || !Number.isFinite(this.heading) || !this.courseOrigin) return null;
    // Hold the last measured direction at a red light only with continuing
    // fresh fixes close to the stop. Do not allow creeping GPS drift to
    // rotate the world, nor extrapolate across a gap in reception.
    const stopped=Number.isFinite(speed) && speed>=0 && speed<2;
    const drift=Math.hypot((p.lon-this.courseOrigin.lon)*Math.cos(p.lat*Math.PI/180),
      p.lat-this.courseOrigin.lat)*111320;
    if (now-this.lastHeading > (stopped && drift<9 ? 120000 : 1800)) return null;
    const pose=mapPose(null, Infinity, {
      xPosLon:p.lon,xPosLat:p.lat,xPosAngle:this.heading
    }, now-p.at,speed);
    return pose && {...pose,source:"gpsLocationExternal"};
  }
}
