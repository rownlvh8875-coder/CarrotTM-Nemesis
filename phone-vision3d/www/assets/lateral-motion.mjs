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
  const dt=(b.t-a.t)/1000, dx=b.x-a.x, linear=a.x+dx*t;
  if (!(dt>0 && dt<=.15) || Math.abs(dx)<.005 || !Number.isFinite(a.vx+b.vx)) return linear;
  const secant=dx/dt;
  if (a.vx*secant<0 || b.vx*secant<0 || Math.abs((a.vx+b.vx)/2-secant)>2) return linear;
  const start=Math.min(1.5,a.vx/secant), end=Math.min(1.5,b.vx/secant);
  return linear+dx*t*(1-t)*((1-t)*(start-1)-t*(end-1));
}
