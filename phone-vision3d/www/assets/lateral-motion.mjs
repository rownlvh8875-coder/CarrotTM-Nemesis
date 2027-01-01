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
