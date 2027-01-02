// Monotone Hermite interpolation for short, measured lateral segments.
// Use a linear segment when velocities cannot describe the measured motion.
export function lateralAt(y0,y1,v0,v1,seconds,t) {
  const delta=y1-y0, line=y0+t*delta;
  if (!(seconds>0 && seconds<=.15) || Math.abs(delta)<.001 ||
      !Number.isFinite(v0+v1) || Math.abs(delta)>4*seconds) return line;
  const slope=delta/seconds;
  const a=Math.min(1.5,Math.max(0,v0/slope));
  const b=Math.min(1.5,Math.max(0,v1/slope));
  return line+delta*t*(1-t)*((1-t)*(a-1)-t*(b-1));
}


// Adjacent traffic only. Use measured speeds when consistent with the
// range samples, otherwise fall back to the original linear segment.
export function passingRange(a,b,t) {
  return rangeAt(a.x,b.x,a.vx,b.vx,(b.t-a.t)/1000,t);
}

// Also used for projecting the range at capture time. No lookahead or
// delay is introduced into the lead distance shown to the driver.
export function rangeAt(x0,x1,v0,v1,dt,t) {
  const dx=x1-x0, linear=x0+dx*t;
  if (!(dt>0 && dt<=.15) || Math.abs(dx)<.005 || !Number.isFinite(v0+v1)) return linear;
  const secant=dx/dt;
  if (v0*secant<0 || v1*secant<0 || Math.abs((v0+v1)/2-secant)>2) return linear;
  const start=Math.min(1.5,v0/secant), end=Math.min(1.5,v1/secant);
  return linear+dx*t*(1-t)*((1-t)*(start-1)-t*(end-1));
}

// A car alongside can finish changing lanes while a delayed velocity
// estimate still points across the stripe. Within a measured segment
// follow the derivative of lateralAt, bounded by credible lateral speed.
// Leave stationary jitter, gaps, sensor positions and lead range alone.
export function neighbourVelocity(a,b,t) {
  const dt=(b.t-a.t)/1000, delta=b.y-a.y;
  const fallback=a.vy+(b.vy-a.vy)*t;
  if(!(dt>=.02 && dt<=.15) || Math.abs(delta)<.001 || Math.abs(delta)>4*dt ||
     !Number.isFinite(fallback)) return fallback;
  const slope=delta/dt;
  if(Math.abs(slope)<.3) return fallback;
  const start=Math.min(1.5,Math.max(0,a.vy/slope));
  const end=Math.min(1.5,Math.max(0,b.vy/slope));
  const tangent=slope*(6*t*(1-t)+start*(1-t)*(1-3*t)+end*t*(3*t-2));
  // Avoid turning a single noisy interval into a large steering cue.
  const limit=Math.min(4,Math.max(Math.abs(a.vy),Math.abs(b.vy))+.45);
  const share=Math.min(1,(Math.abs(slope)-.3)/.5);
  return fallback+share*(Math.max(-limit,Math.min(limit,tangent))-fallback);
}
