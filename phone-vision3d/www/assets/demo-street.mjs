// The simulator owns a continuous route, unlike a forward-facing sensor.
// Use distance along that route even when a turn has several points at the
// same forward depth. All layers share one render-time pose.
import {lapLength,lapType} from "./demo-corners.mjs";

export function citySection(s) {
  const x=s%lapLength;
  return lapType(s)!==0 && x>=40 && x<650;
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
      leadBlend:+first,bodyBlend:+first,demoYaw:p.th,stationGap:along});
  }
  return cars;
}

// Warp a straight strip and its chevrons together. The strip is rebuilt
// from scratch by the path renderer before this pass, never re-warped.
export function bendBuffer(buffer,sim){
  for(let i=0;i<buffer.length;i+=3){
    const p=sim.toEgo(sim.ego.s-buffer[i+2],-buffer[i]);
    buffer[i]=-p.yl;buffer[i+2]=-p.xf;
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

export function streetFrame(road,sim,count,extra,map){
  const s=sim.ego.s;
  const city=lapType(s)===1 && s%lapLength<455;
  const base=s-s%lapLength, surface=road.surface,lines=road.lines;
  const asphalt=road.surfaceColor, white=road.laneColor;
  const start=Math.floor(s/2)*2-26;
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
    pair(surface,k,p,sin,cos,0,5.85,0,asphalt,1);
    // Dim, short guide marks on the arc; outer paint opens for side streets.
    const guide=toTurn<30;
    for(let line=0;line<4;line++){
      const inside=line===1||line===2;
      const a=inside?(guide?0:.98):Math.min(1,Math.max(0,(toTurn-29)/3));
      const width=.075;
      pair(lines,k+line*count*2,p,sin,cos,5.25-line*3.5,width,.021,white,a*fade);
    }
  }
  lines.hide(4);lines.hide(5);
  extra.mesh.visible=city;
  if(city){
    const pose=map.pose(sim.ego);
    let arm=0;
    for(const center of [220,327])for(const side of [-1,1]){
      const edge=base+center+side*24;
      const p=armPose(map,pose,edge),sn=Math.sin(p.th),cs=Math.cos(p.th);
      const offset=2*count*arm;
      for(let j=0;j<count;j++){
        const distance=150*j/(count-1);
        const q={xf:p.xf-side*cs*distance,yl:p.yl-side*sn*distance};
        // Slightly recess the extensions. No z fighting where asphalt overlaps.
        pair(surface,offset+count*2+2*j,q,sn,cs,0,5.85,-.003-arm*.001,asphalt,1);
        const alpha=Math.max(0,Math.min(1,(distance-37)/3,(144-distance)/35));
        for(let l=0;l<4;l++){
          pair(extra,4*offset+2*count*l+j*2,q,sn,cs,5.25-l*3.5,
            (l===1||l===2) ? .055 : .075,.016,white,alpha*((l===1||l===2) ? .65 : 1));
        }
      }
      arm++;
    }
    // Short rectangular guide marks, separated by degenerate triangles
    // at their centres, avoid stretched triangular points on bends.
    for(let lane=0;lane<2;lane++){
      const k=(16+lane)*count*2;
      for(let i=0;i<count;i++){
        const mark=Math.min(19,Math.floor(i/5)), part=i%5;
        const at=base+(mark<10?220:327)-27+6*(mark%10);
        const d=at+Math.sign(part-2);
        const point=sim.toEgo(d,0);
        const width=part===0||part===4||i>=100?0:.068;
        const alpha=Math.min(1,Math.max(0,(155-(d-s))/38))* .74;
        pair(extra,k+i*2,point,Math.sin(point.th),Math.cos(point.th),
          lane===0?1.75:-1.75,width,.023,white,alpha);
      }
    }
    for(let n=0;n<2;n++){
      const station=base+(n===0?183:290);
      const k=(18+n)*count*2;
      for(let i=0;i<count;i++){
        const point=sim.toEgo(station+(i===0?-.18:.18),0);
        const alpha=Math.min(1,Math.max(0,(145-(station-s))/30));
        pair(extra,k+i*2,point,Math.sin(point.th),Math.cos(point.th),0,5.25,.022,white,alpha);
      }
    }
    extra.commit();
  }
  surface.commit();lines.commit();
}
