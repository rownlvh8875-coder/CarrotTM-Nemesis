
// Keep the measured bend. Damp only small outward changes in the
// distance from the current path to a noisy edge.
export function settleWidth(memory,edge,path,sign,std,dt){
  if(!memory || !path || !edge)return;
  const widths=memory.relative??=new Float32Array(path.yl.length);
  const retain=dt>0 && dt<.1 && std>.45 ? Math.exp(-dt/.078)*Math.min(1,(std-.45)*2):0;
  for(let i=0;i<widths.length;i++){
    const width=sign*(edge.yl[i]-path.yl[i]);
    if(!(edge.valid[i] && path.valid[i] && width>1.5 && width<12)){
      widths[i]=0;continue;
    }
    const change=width-widths[i];
    if(retain && widths[i]>0 && change>0 && change<.52)
      edge.yl[i]-=sign*change*retain*(1-change/.52);
    widths[i]=sign*(edge.yl[i]-path.yl[i]);
  }
}

// Recess only the kerb at a matched mouth. Preserve the actual edge
// and high-confidence paint even at a side street.
export function cornerOpening(m,side,x,base){
  if(!m || !m[side+2] || !(m[1]>=3 && m[1]<=18))return base;
  const r=m[4+side];
  const d=r?Math.min(x-r[0],r[1]-x):m[1]-Math.abs(x-m[0]);
  const t=Math.max(0,Math.min(1,(d+.85)/2.35));
  return Math.max(base,t*t*(3-2*t));
}
export function turnPaint(m,mask,slot,x,prob){
  if(!m || !(mask&(1<<slot)) || !(prob>=.25 && prob<.8))return 1;
  const inside=Math.max(0,Math.min(1,(m[1]-Math.abs(x-m[0]))/2));
  const dash=.5+.5*Math.cos((x-m[0])*Math.PI/2);
  return 1-inside*dash*Math.min(.8,(.8-prob)*2);
}

// A side track may receive a small position correction every radar tick.
// Carry only the render offset. Never smooth a leader or the sensor data.
export function sideMotion(rows,cars,now){
  for(const c of cars){
    const o=c.observation;
    if(!o?.radar || o.lost || o.roadside || c.lead || c.leadBlend>0 || c.oncoming ||
       c.handoff || c.marker || c.rangeOnly || !(now-o.last>=0 && now-o.last<140 &&
       c.vAbs>2 && c.xf>-8 && c.xf<42 && Math.abs(c.yl)>2 && Math.abs(c.yl)<8 &&
       Math.abs(o.vy)<2.8 && Math.abs(c.vyl)<3 && Math.abs(o.vx)<22))continue;
    const r=rows.get(c.id)??{};
    const dt=(now-r.at)/1000;
    if(dt>0 && dt<.085 && r.slot===c.sensorId){
      const dx=r.x+dt*o.vx-c.xf,dy=r.y+dt*c.vyl-c.yl;
      if(Math.abs(dx)<.3 && Math.abs(dy)<.14 && Math.abs(c.yl)>=Math.abs(r.y)){
        const retain=Math.exp(-dt/.049);
        c.xf+=Math.max(-.065,Math.min(.065,retain*dx));
        c.yl+=Math.max(-.044,Math.min(.044,retain*dy));
      }
    }
    r.x=c.xf;r.y=c.yl;r.at=now;r.slot=c.sensorId;
    rows.set(c.id,r);
  }
  for(const [id,r] of rows)if(r.at!==now)rows.delete(id);
}

// Temporal contrast of regularly spaced tunnel lamps, not scene exposure.
export function fixtureContrast(speed,active){
  if(!active || !Number.isFinite(speed))return 1;
  const t=Math.min(1,Math.max(0,(speed-10)/21));
  return 1-.38*t*t*(3-2*t);
}

// Moving average is measured in seconds. Budget only map construction;
// never defer live sensor samples or delay a radar update.
export function sceneryBudget(avg,low,active){
  const base=low?1.4:2.5;
  if(!active || !Number.isFinite(avg))return base;
  const pressure=Math.min(1,Math.max(0,(avg-.017)/.013));
  return base*(1-pressure*.55);
}
export function remainingBuild(budget,scanMs,active){
  return active && scanMs>0 ? Math.max(0,budget-scanMs) : budget;
}

// Shed optional classification only. No changes to detector deadlines.
export function pressuredUntil(previous,now,interval,workerMs){
  if(interval>.024 && workerMs>=270)return now+1400;
  return previous>now && previous-now<=1400 ? previous : 0;
}

export function cameraCrops(limit,pressure,workerMs,warm){
  if(!warm || !(pressure>.022 && workerMs>=200))return limit;
  return Math.min(limit,1);
}
