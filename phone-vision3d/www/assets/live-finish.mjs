
// Width is relative to the current path, not a point in the vehicle frame.
// Resample the preceding profile at the distance now in front of the car.
// Walk forward in place: only values at or ahead of i are ever needed.
export function advanceWidth(widths,grid,speed,dt){
  if(!widths)return;
  if(!(speed>=0 && speed<65 && dt>0 && dt<.09)){
    widths.fill(0);return;
  }
  const step=speed*dt;
  if(step<.005)return;
  for(let i=0,j=0;i<grid.length;i++){
    const x=grid[i]+step;
    while(j+1<grid.length && grid[j+1]<=x)j++;
    const a=widths[j],b=widths[j+1];
    widths[i]=a>0 && b>0 && Math.abs(a-b)<.8 ?
      a+(b-a)*(x-grid[j])/(grid[j+1]-grid[j]) : 0;
  }
}

// A neighbour following our bend keeps roughly the same lane offset even
// while its screen-space lateral coordinate is changing rapidly.
export function bendNeighbour(rows,cars,now,centre,yaw){
  for(const c of cars){
    const o=c.observation;
    if(!o?.radar || o.lost || o.roadside || c.lead || c.leadBlend>0 || c.handoff ||
       c.marker || c.rangeOnly || c.oncoming || c.sensorId==null ||
       !(now>=o.last && now-o.last<125 && c.xf>3 && c.xf<32 && c.vAbs>3 &&
         Math.abs(o.vx)<13 && Math.abs(o.vy)<2 && Math.abs(c.vyl)<1.8))continue;
    const y=centre(c.xf);
    if(!Number.isFinite(y))continue;
    const offset=c.yl-y;
    if(!(Math.abs(offset)>2.7 && Math.abs(offset)<5))continue;
    const r=rows.get(c.id)??{},dt=(now-r.time)*.001;
    if(dt>0 && dt<.075 && r.slot===c.sensorId && r.yaw*yaw>0 &&
        Math.abs(yaw-r.yaw)<.05 && Math.abs(offset-r.offset)<.12 &&
        Math.abs(offset)>=Math.abs(r.offset) && Math.abs(c.xf-r.x-dt*o.vx)<.28){
      const correction=(r.offset-offset)*Math.exp(-dt/.052);
      c.yl+=Math.max(-.04,Math.min(.04,correction));
      if(Math.abs(c.vyl)<.45 && Number.isFinite(c.bodyVy))c.bodyVy*=.72;
    }
    r.slot=c.sensorId;r.x=c.xf;r.offset=c.yl-y;r.yaw=yaw;r.time=now;
    rows.set(c.id,r);
  }
  for(const [id,r] of rows)if(r.time!==now)rows.delete(id);
}

// T junctions open one side only. Use a weak, existing lane stroke, never
// draw a turn across a shared through lane or an absent connecting road.
export function branchDivider(m,arrows,pos,mask){
  if(!m || !!m[2]===!!m[3] || !mask || !arrows)return 0;
  let bits=0;
  for(let i=0;i<4;i++){
    if(!(mask & (1<<i)))continue;
    const j=pos+i-2;
    const lane=m[2]?arrows[j-1]:arrows[j];
    if(lane?.length===1 && lane[0]===(m[2]?"left":"right"))bits|=1<<i;
  }
  return bits;
}

// Begin unwinding the automatic view as the next stretch straightens or
// turns back. Never initiate a turn or look past the current bend.
export function exitGaze(cue,heading,end,speed,yaw){
  if(!(speed>3 && speed<38 && end>21 && Math.abs(cue)>.075 &&
      Math.abs(yaw)<.72 && cue*yaw<0))return cue;
  const far=Math.min(end-1,Math.max(21,14+speed*1.2));
  const start=heading(4),mid=heading(far*.58),late=heading(far*.8),last=heading(far);
  const direction=Math.sign(cue),into=direction*(mid-start);
  const a=direction*(mid-late),b=direction*(late-last);
  if(!(into>.035 && into<.58 && a>.006 && b>.006 && a+b<.55))return cue;
  const release=Math.min(1,(a+b-.012)/.14,into/.09);
  return cue*(1-.32*release);
}

// Scene axes are right and rearward. Angle is clockwise from north.
export function dayVector(memory,light,offset,heading,day,cloud,dt){
  const ok=Number.isFinite(heading) && day?.height>0 && Number.isFinite(day.bearing);
  const angle=ok?day.bearing-heading*Math.PI/180:0;
  const a=ok?Math.min(day.height,82)*Math.PI/180:0;
  const k=ok?Math.min(1,day.height/12)*(1-.72*Math.max(0,Math.min(1,cloud))):0;
  const reach=12*Math.cos(a),right=Math.sin(angle)*reach,back=-Math.cos(angle)*reach;
  const step=1-Math.exp(-Math.max(0,Math.min(dt,.1))*3);
  memory.x=(memory.x??-5)*(1-step)+step*(right*k-5*(1-k));
  memory.z=(memory.z??9)*(1-step)+step*(back*k+9*(1-k));
  memory.y=(memory.y??12)*(1-step)+step*(12-k*7*(1-Math.sin(a)));
  light.set(memory.x,memory.y,memory.z);
  // A small displaced penumbra leaves the contact under the tyres.
  offset.x+=(-right*k*.006-offset.x)*step;
  offset.z+=(-back*k*.006-offset.z)*step;
}
export function shadeProgram(mat,uniform){
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"-contact-direction";
  mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.sunOffset=uniform;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nuniform vec3 sunOffset;")
      .replace("#include <project_vertex>","#include <project_vertex>\ngl_Position += projectionMatrix * (viewMatrix * vec4(sunOffset,0.));");
  };
  return mat;
}

// Reflect adaptation in the directional light on vehicles too. Do not
// darken a surface street based solely on a nearby tunnel on the map.
export function coveredSun(intensity,shade,passage,dt){
  const inside=passage?.confirmedInside && !passage.estimated && !passage.recovering &&
    passage.entry<=0 && passage.exit>0;
  const cover=inside && Number.isFinite(shade)?Math.min(1,Math.max(0,shade)):0;
  const target=1.85-.74*cover;
  const step=1-Math.exp(-Math.min(.1,Math.max(0,dt))*(target<intensity?5:3.8));
  return intensity+(target-intensity)*step;
}

// Index only dense snapshots. Every segment occupies all northing bands
// covered by its width plus a margin. Long spans are tested separately.
export function streetBands(streets,scale){
  if(!(scale>0 && scale<=2 && streets.length>=64 && streets.length<=8192))return null;
  const bins=new Map(),long=[];
  const unit=scale/24,pad=4/scale;
  for(const row of streets){
    const r=row[4]+pad;
    const low=Math.floor((Math.min(row[1],row[3])-r)*unit);
    const high=Math.floor((Math.max(row[1],row[3])+r)*unit);
    if(!Number.isSafeInteger(low)||!Number.isSafeInteger(high)||high-low>6){
      long.push(row);continue;
    }
    for(let i=low;i<=high;i++){
      let list=bins.get(i);
      if(!list)bins.set(i,list=[]);
      list.push(row);
    }
  }
  return {bins,long,unit,pad};
}
export function streetHit(rows,x,y,pad){
  if(!rows)return false;
  for(let i=0;i<rows.length;i++){
    const p=rows[i],r=p[4]+pad;
    if((x<p[0]-r && x<p[2]-r)||(x>p[0]+r && x>p[2]+r)||
       (y<p[1]-r && y<p[3]-r)||(y>p[1]+r && y>p[3]+r))continue;
    const dx=p[2]-p[0],dy=p[3]-p[1],u=x-p[0],v=y-p[1];
    const t=Math.min(1,Math.max(0,(u*dx+v*dy)/(dx*dx+dy*dy||1)));
    if((u-t*dx)**2+(v-t*dy)**2<r*r)return true;
  }
  return false;
}
