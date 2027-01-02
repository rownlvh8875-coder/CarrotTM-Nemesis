// Display-space shoulder width. Never move a sensor point or keep a lost edge.
export function settleEdge(edge, lane, memory, dt, side) {
  const weight = 1-Math.exp(-Math.min(dt,.2)/.105);
  for(let i=0;i<memory.length;i++){
    if(!edge.valid[i] || !lane?.valid[i]){memory[i]=NaN; continue;}
    const width=side*(edge.yl[i]-lane.yl[i]), prev=memory[i];
    const stable=width>.15 && prev>.15 && Math.abs(width-prev)<.48 && dt>0 && dt<.15;
    const value=stable ? prev+weight*(width-prev) : width;
    memory[i]=value;
    if(stable)edge.yl[i]=lane.yl[i]+side*value;
  }
}

// Hold only a recently supported camera heading, never a driving path.
export function curveMemory(state, raw, yaw, now, active){
  if(!active || !Number.isFinite(raw+now) || now<state.time){
    state.time=state.turn=undefined;
    return Number.isFinite(raw)?raw:0;
  }
  const rate=-yaw;
  if(!Number.isFinite(rate)||Math.abs(rate)<.028||Math.abs(rate)>1.2||raw*rate<0){
    state.time=state.turn=undefined;
    return raw;
  }
  if(Math.abs(raw)>=.045){state.turn=raw;state.time=now;return raw;}
  const age=now-state.time;
  if(!(age>=0&&age<210&&state.turn*rate>0))return raw;
  const blend=Math.min(1,(210-age)/140);
  const supported=Math.min(Math.abs(state.turn),Math.abs(rate)*1.35,.3);
  return raw+Math.sign(rate)*Math.max(0,supported-Math.abs(raw))*blend;
}

// Body rendering only. Pin centimetre noise in a stopped queue. Never touch
// the tracker history, leader, camera matches or measured range.
export function parkedBodies(map, cars, speed, now) {
  if(!(speed>=0 && speed<.15)){map.clear();return;}
  for(const car of cars){
    const o=car.observation;
    if(!o?.radar || o.lost || car.handoff || car.marker || car.rangeOnly ||
       car.oncoming || car.lead || car.leadBlend>0 || !(Math.abs(car.vAbs)<.22) ||
       !(Math.abs(o.vx)<.2 && Math.abs(o.vy)<.18 && now-o.last>=0 && now-o.last<150)){
      map.delete(car.id);continue;
    }
    let row=map.get(car.id);
    if(!row || now-row.at>120 || now<row.at || Math.abs(row.x-car.xf)>.12)
      map.set(car.id,row={x:car.xf});
    row.at=now;
    row.x=Math.min(car.xf+.04,Math.max(car.xf-.04,row.x));
    car.xf=row.x;
    car.wheelSpeed=0;
  }
  for(const [id,row] of map)if(row.at!==now)map.delete(id);
}

// A mapped one-way link may run beside an opposing carriageway. Its outer
// boundary is not the centre of a two-way street.
export function dividerEvidence(state,enabled){
  if(!enabled || !state || state.unsure || state.uncertain || state.way?.vague)return null;
  if(state.way?.direction)return false;
  return state.way?.direction===0 && state.way.measured && state.way.lanes>=2 ? true : null;
}

// Match the map event to the physical opening. No extra turn or path
// is inferred from the presence of a junction.
export function matchedCrossing(guide,mouths){
  if(!guide || guide.unsure || guide.uncertain || guide.level!==0 || !mouths?.length)return null;
  const event=guide.events?.find(e=>e.type==="junction" && e.distance>=0 && e.distance<65);
  if(!event)return null;
  for(const m of mouths){
    if(m[2] && m[3] && m[1]>=4 && Math.abs(m[0]-event.distance)<6)return m;
  }
  return null;
}
export function insideCrossing(m,x,confidence){
  if(!m || confidence>=.8 || !Number.isFinite(confidence))return 1;
  const depth=Math.min(1,Math.max(0,(Math.min(m[1],14)-Math.abs(x-m[0]))/3));
  return 1-.68*depth*Math.min(1,(.8-confidence)/.35);
}

// Only widen an automatic camera. Distance to the next ramp is not a route instruction.
export function rampView(view,guide,speed,dt,active,tall){
  if(!active){view.ramp=0;return 0;}
  let target=0;
  if(speed>6 && !guide?.unsure && !guide?.uncertain && !guide?.way?.link){
    const reach=Math.max(50,Math.min(150,speed*5));
    for(const ev of guide?.events??[]){
      if(!(ev.distance>=0 && ev.distance<reach) ||
         !(ev.type==="merge" || ev.type==="exit" && ev.major) ||
         !["왼쪽","오른쪽"].includes(ev.side))continue;
      const t=Math.min(1,(reach-ev.distance)/(reach*.65));
      target=Math.max(target,t*t*(3-2*t)*(tall ? .085:.045));
    }
  }
  const prev=view.ramp||0;
  view.ramp=prev+(target-prev)*(1-Math.exp(-Math.min(.1,dt)*(target>prev?4:2.6)));
  return view.ramp;
}

// Require both ends of a single, unambiguous mapped span on our route.
export function bridgeAhead(guide){
  if(!guide || guide.unsure || guide.uncertain || guide.way?.deck || guide.level!==0)return null;
  const span=guide.events?.find(e=>e.type==="bridge" && e.distance>0 && e.distance<75);
  if(!span || !Number.isFinite(span.ref?.end) || span.ref.end-span.distance<12 ||
    guide.events.some(e=>e.distance<=span.distance && ["merge","exit","junction"].includes(e.type)))return null;
  return span;
}
// Keep small corrections to the light envelope separate from measured portal positions.
export function lightWindow(cache,p,speed,dt,live){
  if(!live || !p || p.estimated || p.recovering || p.held || !Number.isFinite(speed) ||
     !(speed>=0 && speed<65 && dt>0 && dt<=.1 && p.exit>p.entry)){
    cache.last=null;return p;
  }
  const old=cache.last, advance=dt*speed;
  let offset=0;
  if(old && old.kind===p.kind){
    const a=old.entry-advance-p.entry,b=old.exit-advance-p.exit;
    if(Math.abs(a)<2 && Math.abs(b)<2 && Math.abs(a-b)<.6)offset=(a+b)*.5*Math.exp(-dt*9);
  }
  cache.last={kind:p.kind,entry:p.entry+offset,exit:p.exit+offset};
  return offset ? {...p,entry:p.entry+offset,exit:p.exit+offset}:p;
}

// Each colour streak already requires three observations of the same track.
// Ease only the increase. A stale or occluded match must lose its tint immediately.
export function paintWeight(entry,v,now){
  const cap=Math.max(0,Math.min(.53,.17*(v.streak-2),(.55-(now-v.at)/1000)*3));
  const dt=now-entry.tintAt;
  const same=entry.tint===v.paint && entry.tintTrack===v.track && dt>=0 && dt<=170 && v.streak>=entry.lastStreak;
  const from=same?entry.tintWeight:0;
  entry.tint=v.paint;entry.tintTrack=v.track;entry.tintAt=now;entry.lastStreak=v.streak;
  return entry.tintWeight=Math.min(cap,from+(same?dt:16)*.0024);
}

// Rain broadens reflected light but suppresses fine, point-like highlights.
export function waterGloss(wet,night){
  const moisture=Number.isFinite(wet)?Math.max(0,Math.min(1,wet)):0;
  return (night ? .24:1)*(1-.65*moisture);
}

// Project every opening once onto the fixed ribbon grid. Edges and kerbs
// use the same values. Intersections overlap by maximum, never by addition.
export function sampleOpenings(grid,rows,mouths){
  rows[0].fill(0);rows[1].fill(0);
  if(!mouths?.length)return;
  for(const m of mouths){
    const low=Math.min(m[4]?.[0]??Infinity,m[5]?.[0]??Infinity,m[0]-m[1]);
    const high=Math.max(m[4]?.[1]??-Infinity,m[5]?.[1]??-Infinity,m[0]+m[1]);
    let a=0,b=grid.length;
    while(a<b){
      const mid=(a+b)>>>1;
      if(grid[mid]<low)a=mid+1;else b=mid;
    }
    for(let k=a;k<grid.length && grid[k]<=high;k++){
      const f=Math.min(1,(m[1]-Math.abs(grid[k]-m[0]))/1.5);
      for(let side=0;side<2;side++){
        const r=m[4+side],amount=r?Math.min(1,(grid[k]-r[0])/1.5,(r[1]-grid[k])/1.5):f;
        if(m[side+2] && amount>rows[side][k])rows[side][k]=amount;
      }
    }
  }
}

// Only the unmarked road fill may coast through a short boundary dropout.
export function coastWidth(memory, edge, fallback, path, sign, dt) {
  memory.age = edge ? 0 : (memory.age ?? 1) + Math.max(0, dt);
  const linear = Math.max(0,Math.min(1, (0.85 - memory.age) / 0.6));
  // Ease into and out of the fallback without changing its expiry.
  const weight = linear*(.4+.6*linear*(3-2*linear));
  if (!path || weight <= 0) return;
  const last=memory.lastFill ??= new Float32Array(path.yl.length);
  const widths = memory.widths ??= new Float32Array(path.yl.length);
  for (let i=0; i<widths.length; ++i) {
    const centre = path.yl[i];
    if (edge) {
      const w = sign*(edge.yl[i]-centre);
      widths[i] = edge.valid[i] && path.valid[i] && w>=1.5 && w<=12 ? w : 0;
    } else if (fallback?.valid[i] && widths[i] && path.valid[i]) {
      const old = sign*(fallback.yl[i]-centre);
      const target = Math.abs(old-7)<.001 ? widths[i] : Math.max(old-1, widths[i]);
      fallback.yl[i] += sign*(target-old)*weight;
    }
    last[i]=fallback?.valid[i] && path.valid[i] ? sign*(fallback.yl[i]-centre) : 0;
  }
}

// A one-sided mouth must not erase through lanes, even if an opposite road is nearby.
export function branchMouth(guide,mouths) {
  if (!guide || guide.level!==0 || guide.unsure || guide.uncertain || !mouths?.length) return null;
  let best=null, error=5;
  for (const event of guide.events??[]) {
    if (event.type!=="junction" || !(event.distance>=0 && event.distance<55)) continue;
    for (const m of mouths) {
      const d=Math.abs(m[0]-event.distance);
      if (!!m[2]===!!m[3] || !(m[1]>=3 && m[1]<=14 && d<error)) continue;
      best=m; error=d;
    }
  }
  return best;
}
export function sideStreetFade(m,index,x,prob) {
  if (!m || index!==(m[2]?0:3)) return 1;
  const mix=Math.max(0,Math.min(1,m[0]/5,(55-m[0])/10));
  return 1-mix*(1-insideCrossing(m,x,prob));
}

// The nearest point of an approaching vehicle is the front, while the
// model pivot is at its rear. Rotate about the measured point.
export function approachingAxis(car,length,yaw) {
  if (!Number.isFinite(yaw) || !(length>0 && length<=16)) return null;
  return {xf:car.xf-length*Math.cos(yaw), yl:car.yl-length*Math.sin(yaw)};
}

// Camera slots 1 and 2 bound the current lane. Only tint an internal
// divider between designated and ordinary lanes, never a road edge.
export function busDivider(guide,steady,result,index) {
  const bus=guide?.bus, pos=steady?.position;
  if (!bus || guide.unsure || guide.uncertain || !Number.isInteger(pos) ||
      bus.length!==steady.count || pos<1 || pos>bus.length ||
      result?.total_lanes!==bus.length || result.current_lane!==pos || !(result.confidence>=.8)) return false;
  const right=pos+index-2;
  return right>0 && right<bus.length && bus[right-1]!==bus[right];
}

// Settle only a small outward correction when an observed edge returns.
// Inward edges, large changes and discontinuities take effect immediately.
export function regainEdge(memory,edge,path,sign,dt) {
  if (!memory || !path) return;
  if (!edge) {
    memory.absent=true;
    memory.left=0;
    return;
  }
  const width=memory.lastFill;
  if(memory.absent) {
    memory.left=memory.age<.85 ? .23 : 0;
    memory.absent=false;
  }
  if (!width || !(memory.left>0 && dt>0 && dt<.15)) {memory.left=0;return;}
  const retain=Math.exp(-dt/.051)*Math.min(1,memory.left/.045);
  memory.left-=dt;
  for(let k=0;k<width.length;k++){
    const delta=sign*(edge.yl[k]-path.yl[k])-width[k];
    if(edge.valid[k] && path.valid[k] && width[k]>1.5 && delta>0 && delta<1.6)
      edge.yl[k]-=sign*delta*retain;
  }
}

// For an S curve, the far lobe must not swing the view across the
// road while the steering and gyro still support the near lobe.
export function doubleBend(raw,heading,end,speed,steer,yaw) {
  if (!(speed>=4 && speed<=40 && end>=24 && Math.abs(steer)>=1 &&
        Math.abs(steer)<550 && Math.abs(yaw)>.02 && Math.abs(yaw)<.75 && steer*yaw<0)) return raw;
  const x=Math.min(end,Math.max(24,Math.min(48,14+speed*1.25)));
  const a=heading(5),b=heading(5+(x-5)*.25),c=heading(5+(x-5)*.5);
  const d=heading(5+(x-5)*.75),f=heading(x);
  const first=c-a,last=f-c;
  if(!((b-a)*(c-b)>0 && (d-c)*(f-d)>0 && first*steer>0 && first*last<0 &&
       Math.abs(first)<.48 && Math.abs(last)<.55 && Math.abs(last)>.04)) return raw;
  const support=Math.min(1,Math.abs(first)/.05,Math.abs(yaw)*12,(Math.abs(last)-.04)/.08);
  const angle=Math.sign(first)*Math.min(.38,Math.abs(first)*1.45,Math.abs(yaw)*1.6);
  return raw+(angle-raw)*support*.68;
}

// A through-only lane adjoining a turn-only lane stops sharing a
// divider in a junction. Never erase shared-use or strong camera paint.
export function divergingMask(guide,held,result) {
  const arrows=guide?.arrows, pos=held?.position;
  if(!arrows || guide.unsure || guide.uncertain || !Number.isInteger(pos) ||
    arrows.length!==held.count || result?.current_lane!==pos || result.total_lanes!==held.count ||
    !(result.confidence>=.78))return 0;
  let mask=0;
  for(let i=0;i<4;i++){
    const j=pos+i-2, l=arrows[j-1],r=arrows[j];
    if(l?.length!==1 || r?.length!==1)continue;
    if((l[0]==="left" && r[0]==="through") || (l[0]==="through" && r[0]==="right")) mask|=1<<i;
  }
  return mask;
}
export function junctionFade(m,mask,slot,x,prob){
  const base=insideCrossing(m,x,prob);
  if(!m || !(mask&(1<<slot)) || base===1) return base;
  const reach=Math.min(1,Math.max(0,(m[0]-x+Math.min(14,m[1]))/3));
  return base*(1-.8*reach*(1-base));
}

// Dampen residual body yaw after lateral movement has stopped. The
// radar position and velocity used by association and range stay intact.
export function trafficMotion(car,now) {
  const o=car.observation;
  if(!o?.radar || o.lost || o.roadside || car.rangeOnly || car.marker ||
      car.handoff || car.oncoming || !(now>=o.last && now-o.last<180))return;
  const speed=car.vAbs;
  if(car.wheelSpeed==null && speed>=-.2 && speed<1.2){
    const t=Math.min(1,Math.max(0,(speed-.08)/.38));
    car.wheelSpeed=Math.max(0,speed)*t*t*(3-2*t);
  }
  if(!(speed>2 && speed<45 && Math.abs(o.vy)<4 && Math.abs(car.vyl)<4))return;
  const y=car.vyl;
  const support=Math.min(1,Math.max(0,o.vy*Math.sign(y)/Math.max(.28,Math.abs(y)*.65)));
  car.bodyVy=y*(.32+.68*support);
  if (speed>3 && speed<16 && support>.85)
    car.wheelSpeed=Math.hypot(speed,Math.min(1.8,Math.abs(y)));
}

// Project the two wheel paths onto the current measured lane, rather
// than normalising them by the entire visible width of the road.
export function wearSection(attr,i,left,right,a,b,valid) {
  const width=left-right, centre=(left+right)*.5;
  const ok=valid && width>2.55 && width<4.7 && a>=left && b<=right;
  attr.setXY(i,ok?a-centre:0,ok?1:0);
  attr.setXY(i+1,ok?b-centre:0,ok?1:0);
}

// Allocate once for a simultaneous rotation and quality change. The
// bundled renderer otherwise resizes once inside setPixelRatio and again
// in setSize. Keep CSS dimensions owned by the view.
export function fitDrawingBuffer(world,width,height,dpr){
  const old=world.drawSize;
  if(old && old.w===width && old.h===height && old.dpr===dpr &&
      world.renderer.domElement.width===Math.floor(width*dpr) &&
      world.renderer.domElement.height===Math.floor(height*dpr))return;
  world.renderer.setDrawingBufferSize(width,height,dpr);
  world.drawSize={w:width,h:height,dpr};
}

// Smooth only the field of view. Never hold on to a stale turn direction.
export function lensTransition(view,target,speed,dt,automatic){
  if(!automatic || !(speed>=0) || !(dt>0 && dt<.15)) {
    view.lensValue=0;return target;
  }
  const before=view.lensValue||0;
  const fast=Math.min(1,Math.max(0,(speed-10)/16));
  const rate=target>before?14:9-4*fast;
  const limit=(target>before?.19:.14-.055*fast)*dt;
  const delta=(target-before)*(1-Math.exp(-rate*dt));
  view.lensValue=before+Math.max(-limit,Math.min(limit,delta));
  if(!target && view.lensValue<.00012)view.lensValue=0;
  return view.lensValue;
}
