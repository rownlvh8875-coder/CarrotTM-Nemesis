// The simulator owns a continuous route, unlike a forward-facing sensor.
// Use distance along that route even when a turn has several points at the
// same forward depth. All layers share one render-time pose.
import {islandWidth,urbanMix,laneShift,tangent,boulevardCars} from "./demo-boulevard.mjs";
import {courtMix} from "./demo-tour.mjs";
import {lapLength,lapType} from "./demo-corners.mjs";

export function citySection(s) {
  const x=s%lapLength;
  return lapType(s)!==0 && x>=40 && x<650;
}

// Only the synthetic route has a measured arc length. Radar stays in its own frame.
export function leadMetres(car,sim) {
  return sim && Number.isFinite(car.stationGap) && car.stationGap>=0 ? car.stationGap : car.xf;
}

export function castCars(sim) {
  const cars=[], lead=sim.leadAgent();
  for(const actor of sim.agents){
    const along=actor.s-sim.ego.s;
    if(along < -25 || along>=144)continue;
    const p=sim.toEgo(actor.s,actor.d);
    const opacity=Math.min(1,(144-along)/32,(along+25)/8);
    const first=actor===lead && p.xf>0 && Math.abs(p.th)<1.28;
    cars.push({id:actor.demoId,sensorId:actor.demoId,vehicleType:actor.vehicleType,
      xf:p.xf,yl:p.yl,vAbs:actor.v,vRel:actor.v-sim.ego.v,vyl:0,
      aAbs:actor.a,braking:actor.a<-.8,opacity,lead:first?1:0,
      leadBlend:+first,bodyBlend:+first,demoYaw:p.th,stationGap:along,demoSide:actor.d,
      wheelSpeed:rollingSpeed(actor.v,actor.d,sim.toEgo(actor.s+.5,0).th-sim.toEgo(actor.s-.5,0).th)});
  }
  return cars;
}

// Warp a straight strip and its chevrons together. The strip is rebuilt
// from scratch by the path renderer before this pass, never re-warped.
export function bendBuffer(buffer,sim,weight=1){
  for(let i=0;i<buffer.length;i+=3){
    const p=sim.toEgo(sim.ego.s-buffer[i+2],-buffer[i]);
    buffer[i]+=(-p.yl-buffer[i])*weight;
    buffer[i+2]+=(-p.xf-buffer[i+2])*weight;
  }
}

export const straightPath={xf:[-12,115],yl:[0,0],zu:[.02,.02]};
// A side street may remain visible long after its anchor leaves the
// forward sensor range. Project from its fixed world point, without clamping.
export function armPose(map,pose,edge){
  const [x,y]=map.point(edge,0);
  const heading=Math.PI/2-pose.course;
  const c=Math.cos(heading), sn=Math.sin(heading);
  return {xf:(x-pose.x)*c+(y-pose.y)*sn,yl:(y-pose.y)*c-(x-pose.x)*sn,
    th:map.roadHeading(edge)-heading};
}

// Repeated identical vertices produce zero-area triangles at strip ends.
function closeStrip(mesh,first,end){
  if(!mesh.pos || first>=end)return;
  const a=mesh.pos,start=first*3;
  const x=a[start-3],y=a[start-2],z=a[start-1];
  for(let i=start;i<end*3;i+=3){a[i]=x;a[i+1]=y;a[i+2]=z;}
}

export function streetFrame(road,sim,count,extra,map){
  const s=sim.ego.s;
  const city=lapType(s)===1 && s%lapLength<455;
  const base=s-s%lapLength, surface=road.surface,lines=road.lines;
  const asphalt=road.surfaceColor, white=road.laneColor;
  const gold={r:1,g:.55,b:.025},blue={r:.018,g:.26,b:1},paving={r:.63,g:.62,b:.55};
  const start=Math.floor(s/2)*2-26;
  const finalMark=20*5;
  const activeRows=Math.min(count,finalMark);
  surface.mesh.visible=true;
  // Reuse the six kerb strips as four intersection arms; no new surface draw.
  surface.geometry.setDrawRange(0,(city?5:1)*(count-1)*6);
  const pair=(mesh,k,p,sin,cos,y,w,h,color,alpha)=>{
    const left=y+w,right=y-w;
    mesh.writeVert(k,p.xf-sin*left,p.yl+cos*left,h,color,alpha);
    mesh.writeVert(k+1,p.xf-sin*right,p.yl+cos*right,h,color,alpha);
  };
  for(let i=0;i<count;i++){
    const at=start+i*2, d=at-s, p=sim.toEgo(at,0);
    const sin=Math.sin(p.th),cos=Math.cos(p.th), k=2*i;
    const toTurn=city?Math.min(Math.abs(at-base-220),Math.abs(at-base-327)):Infinity;
    const fade=Math.max(0,Math.min(1,(172-d)/42));
    const x=at-base,mix=city?urbanMix(x):0, shift=laneShift(x)*mix;
    const bay=city?islandWidth(x):0,court=courtMix(at);
    pair(surface,k,p,sin,cos,shift+3.5*mix+bay/2,5.85-2.6*court+3.4*mix+bay/2,0,asphalt,1);
    if(city){
      const mid=shift+5.25;
      const alpha=mix*fade*Math.min(1,Math.max(0,(toTurn-31)/3));
      const dedicated=x>=104&&x<=184;
      pair(lines,k+8*count,p,sin,cos,mid+3.5,.083,.021,dedicated?blue:white,
        alpha*(dedicated?1:at%10<6?.94:0));
      const stop=x>=118&&x<=160?alpha:0;
      pair(extra,k+78*count,p,sin,cos,mid+3.5+bay/2,Math.max(0,bay/2-.21),.16,paving,stop);
      pair(extra,k+80*count,p,sin,cos,mid+3.5+bay-.16,.06,.17,gold,stop);
      pair(extra,k+82*count,p,sin,cos,mid+3.66,.06,.17,gold,stop);
      pair(lines,k+10*count,p,sin,cos,mid+7+bay,.075,.021,white,alpha);
      pair(extra,k+40*count,p,sin,cos,mid+.23,.075,.023,gold,alpha);
    }
    // Dim, short guide marks on the arc; outer paint opens for side streets.
    const guide=toTurn<30;
    for(let line=0;line<4;line++){
      const inside=line===1||line===2;
      const a=city&&line===3&&x>=140&&x<=146?0:inside?(guide?0:.98*(mix>.9&&toTurn>48&&at%10>=6?0:1)):Math.min(1,Math.max(0,(toTurn-30)/3));
      const width=.075;
      pair(lines,k+line*count*2,p,sin,cos,shift+(5.25-line*3.5)*(1-.44*court),width,.021,line===0&&mix>.5?gold:white,a*fade*(inside?1-court:1));
    }
  }
  if(!city){lines.hide(4);lines.hide(5);}
  extra.mesh.visible=city;
  if(city){
    const pose=map.pose(sim.ego);
    let arm=0;
    for(const center of [220,327])for(const side of [-1,1]){
      const edge=base+center+side*24;
      const p=armPose(map,pose,edge),sn=Math.sin(p.th),cs=Math.cos(p.th);
      const offset=2*count*arm, shift=laneShift(center);
      const throat=side<0 && center===327?49:side>0&&center===220?42:39;
      for(let j=0;j<count;j++){
        const distance=150*j/(count-1);
        const q={xf:p.xf-side*cs*distance,yl:p.yl-side*sn*distance};
        // Slightly recess the extensions. No z fighting where asphalt overlaps.
        pair(surface,offset+count*2+2*j,q,sn,cs,shift+3.5,9.25,-.003-arm*.001,asphalt,1);
        const alpha=Math.max(0,Math.min(1,(distance-throat)/3,(144-distance)/35));
        for(let l=0;l<4;l++){
          pair(extra,4*offset+2*count*l+j*2,q,sn,cs,shift+5.25-l*3.5,
            (l===1||l===2) ? .055 : .075,.016,l===0?gold:white,alpha*((l===1||l===2) ? .65 : 1));
        }
        const k=2*count*(21+arm*3)+2*j;
        pair(extra,k,q,sn,cs,shift+5.48,.075,.017,gold,alpha);
        pair(extra,k+2*count,q,sn,cs,shift+8.75,.062,.017,white,alpha*(distance%9<5?.8:0));
        pair(extra,k+4*count,q,sn,cs,shift+12.25,.075,.017,white,alpha);
      }
      arm++;
    }
    // Short rectangular guide marks, separated by degenerate triangles
    // at their centres, avoid stretched triangular points on bends.
    for(let lane=0;lane<2;lane++){
      const k=(16+lane)*count*2;
      for(let i=0;i<activeRows;i++){
        const mark=Math.floor(i/5), part=i%5;
        const at=base+(mark<10?220:327)-27+6*(mark%10);
        const d=at+Math.sign(part-2);
        const point=sim.toEgo(d,0);
        const width=part===0||part===4?0:.068;
        const alpha=Math.min(1,Math.max(0,(155-(d-s))/38))* .74;
        pair(extra,k+i*2,point,Math.sin(point.th),Math.cos(point.th),
          lane===0?1.75:-1.75,width,.023,white,alpha);
      }
      closeStrip(extra,k+activeRows*2,k+count*2);
    }
    for(let n=0;n<2;n++){
      const station=base+(n===0?183:290);
      const k=(18+n)*count*2;
      // The stop bar is one quad. Collapse unused vertices at its
      // trailing corner instead of projecting the same point 100 times.
      for(let i=0;i<2;i++){
        const point=sim.toEgo(station+(i===0?-.18:.18),0);
        const alpha=Math.min(1,Math.max(0,(145-(station-s))/30));
        pair(extra,k+i*2,point,Math.sin(point.th),Math.cos(point.th),laneShift(station-base),5.25,.022,white,alpha);
      }
      closeStrip(extra,k+4,k+count*2);
    }
    // A single batch for all six pavement arrows. Each stroke tapers
    // to zero at both ends so no strip joins two unrelated strokes.
    for(let n=0;n<6;n++){
      const station=base+(n<3?169:278),lane=n%3;
      const k=(33+n)*count*2;
      const opacity=Math.min(1,Math.max(0,(station-s+12)/5),Math.max(0,(125-station+s)/30));
      let cursor=k;
      const stroke=(a,b,c,d,w)=>{
        const length=Math.hypot(c-a,d-b);
        for(const t of [0,0,1,1]){
          const width=(cursor-k)%8===0||(cursor-k)%8===6?0:w;
          const x=a+(c-a)*t,y=b+(d-b)*t;
          for(const side of [-1,1]){
            const f=x+side*width*(d-b)/length;
            const p=sim.toEgo(station+f,laneShift(station+f-base)+3.5*(1-lane)+y-side*width*(c-a)/length);
            extra.writeVert(cursor++,p.xf,p.yl,.027,white,opacity);
          }
        }
      };
      stroke(-2,0,lane===0?.45:2,0,.105);
      if(lane!==0)for(const sign of [-1,1])stroke(2,0,.98,.48*sign,.108);
      if(lane!==1){
        const sign=lane===0?1:-1;
        stroke(.36,0,.36,sign*1.05,.105);
        for(const dx of [-.5,.5])stroke(.36,sign*1.05,.36+dx,sign*.53,.1);
      }
      closeStrip(extra,cursor,k+count*2);
    }
    extra.geometry.setDrawRange(0,42*(count-1)*6);
    extra.commit();
  }
  surface.commit();lines.commit();
}

// Give the two render paths an overlap on the straight approach and
// departure. The simulator still emits radar frames for tracker diagnostics.
export function tourWeight(s){
  if(!lapType(s))return 0;
  const x=s%lapLength;
  const t=Math.max(0,Math.min(1,x/40,(690-x)/40));
  return t*t*(3-2*t);
}

export function tourTraffic(sim,tracked,map){
  const weight=tourWeight(sim.ego.s);
  // Outside the city keep the tracker in charge of visibility, but
  // anchor a known simulated target to its physical pose. Do not move
  // inferred ranges, stand-ins or vehicles in live and recorded streams.
  if(!weight)return tracked.map(car=>{
    if(!car.sensorId || car.marker || car.handoff || car.rangeOnly)return car;
    const actor=sim.agents.find(a=>a.demoId===car.sensorId);
    if(!actor)return car;
    const p=sim.toEgo(actor.s,actor.d);
    return {...car,xf:p.xf,yl:p.yl};
  });
  const cast=castCars(sim);
  if(map && lapType(sim.ego.s)===1 && urbanMix(sim.ego.s%lapLength)>0){
    const pose=map.pose(sim.ego),base=sim.ego.s-sim.ego.s%lapLength;
    return boulevardCars(sim,base,(x,d=0,angle=0)=>tangent(armPose(map,pose,base+x),0,d,angle),cast);
  }
  if(weight===1)return cast;
  const pending=new Map(cast.map(c=>[c.sensorId,c]));
  const result=[];
  for(const car of tracked){
    const actor=pending.get(car.sensorId);
    if(!actor || car.marker || car.handoff || car.rangeOnly){
      result.push({...car,opacity:car.opacity*(1-weight)});
      continue;
    }
    pending.delete(car.sensorId);
    const blend=(a,b)=>a+(b-a)*weight;
    result.push({...actor,
      opacity:blend(car.opacity,actor.opacity),
      leadBlend:blend(car.leadBlend,actor.leadBlend),
      bodyBlend:blend(car.bodyBlend,actor.bodyBlend)});
  }
  for(const actor of pending.values()){
    actor.opacity*=weight;
    actor.leadBlend*=weight;
    result.push(actor);
  }
  return result;
}

// Distance along the road is continuous through a right-angle turn.
// Bound the angle smoothly so a tight corner never snaps the view back.
export function tourBend(sim,speed){
  if(!(speed>1))return 0;
  const s=sim.ego.s;
  const far=Math.min(42,Math.max(20,16+speed*.95));
  const bend=sim.toEgo(s+far,0).th-sim.toEgo(s+6,0).th;
  return .45*Math.tanh(bend/.45);
}

// On straight approaches the regular renderer samples at a fixed depth.
// Reproject every strip onto the same route stations before changing grids.
export function joinStreet(road,sim,depths,weight){
  if(!(weight>0))return;
  const surface=road.surface.pos,lines=road.lines.pos, stride=6*depths.length;
  for(let i=0;i<depths.length;i++){
    const offset=i*6, at=depths[i];
    if(at>145)break;
    const mix=weight*Math.min(1,(145-at)/55);
    const p=sim.toEgo(sim.ego.s+at,0);
    const c=Math.cos(p.th),s=Math.sin(p.th);
    for(let side=0;side<2;side++){
      const k=offset+3*side, sign=1-2*side;
      const dx=(-p.yl-sign*5.85*c-surface[k])*mix;
      const dz=(-p.xf+sign*5.85*s-surface[k+2])*mix;
      surface[k]+=dx;surface[k+2]+=dz;
      for(let part=1+3*side;part<=3+3*side;part++){
        for(let j=offset+part*stride;j<offset+part*stride+6;j+=3){
          surface[j]+=dx;surface[j+2]+=dz;
          surface[j+1]*=1-mix;
        }
      }
      for(let line=0;line<4;line++){
        const j=k+line*stride;
        const lateral=5.25-3.5*line+sign*.075;
        lines[j]+=(-p.yl-c*lateral-lines[j])*mix;
        lines[j+2]+=(-p.xf+s*lateral-lines[j+2])*mix;
      }
      for(let edge=4;edge<6;edge++)road.lines.col[(k/3+edge*depths.length*2)*4+3]*=1-mix;
    }
  }
}

// Cars are drawn from the rear bumper. A tangent at that bumper puts
// the nose outside the lane; use the chord over the actual model length.
export function demoAxles(sim,gap,lateral,length){
  const s=sim.ego.s+gap, start=sim.toEgo(s,lateral);
  let end=sim.toEgo(s+length,lateral);
  const distance=Math.hypot(end.xf-start.xf,end.yl-start.yl);
  if(!(length>1 && distance>length*.6))return {yaw:start.th,steer:0};
  end=sim.toEgo(s+length*length/distance,lateral);
  const yaw=Math.atan2(end.yl-start.yl,end.xf-start.xf);
  const bend=end.th-start.th;
  return {yaw,steer:Math.max(-.32,Math.min(.32,Math.atan(.6*bend)))};
}
export function rollingSpeed(speed,offset,bend){
  return Math.max(0,speed)*Math.max(.7,Math.min(1.3,1-offset*bend));
}
