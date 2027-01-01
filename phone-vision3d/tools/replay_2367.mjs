// 로컬 전용 재생 도구. 원본 영상, 경로, 위치, 추적 번호를 출력하지 않는다.
import {createReadStream} from "node:fs";
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {TrafficTracker,trafficDefaults} from "../www/assets/traffic-tracker.mjs";
import {selectRadarTargets} from "../www/assets/radar-targets.mjs";

export function metrics() {
  return {ticks:0,confusion:{},distant:{},empty:0,falseBodies:0,positive:0,blank:0,blankEvents:0,
    camera:{positive:0,unmatched:0,empty:0,falseMatches:0},
    changes:0,returns:0,jumps:0,slotChanges:0,slotJumps:0,leadChanges:0,leadJumps:0};
}

function lead(row) {
  if (!row) return null;
  const [dRel,yRel,vRel,radarTrackId,radar,modelProb]=row;
  return {status:true,dRel,yRel,vRel,radarTrackId,radar,modelProb};
}
const jumped=(a,b)=>Math.abs(a.xf-b.xf)>4 || Math.abs(a.yl-b.yl)>1.6;

export function replay({label,start,end,radar,frames},lag,result=metrics()) {
  if (!["car","suv","van","truck","heavy","bus","bike","unknown","none","sensor"].includes(label) ||
      !Number.isFinite(start) || !Number.isFinite(end) || start<0 || end<=start ||
      ![120,390].includes(lag) || !radar?.length || !Array.isArray(frames))
    throw Error("평가 구간과 재생 조건을 확인하세요.");
  for (const times of [radar.map(r=>r[0]),frames.map(f=>f.at)]) {
    if (times.some((t,i)=>!Number.isFinite(t) || (i>0 && t<=times[i-1])))
      throw Error("기록 시각은 중복 없이 증가해야 합니다.");
  }
  const tracker=new TrafficTracker(),fusion=new CameraFusion();
  let i=0,j=0,pending=null,previous=[],lastLead,lastType,blank=false;
  for (let tick=0;tick<end*30;tick++) {
    const now=tick*1000/30;
    while (i<radar.length && radar[i][0]<=now) {
      const [at,vEgo,one,two]=radar[i++];
      const {objects}=selectRadarTargets({
        radarState:{leadOne:lead(one),leadTwo:lead(two)},vEgo},trafficDefaults);
      tracker.ingest(objects,at,vEgo);
    }
    if (pending && pending.at+lag<=now) {
      const {targets,boxes,riders,at,primary}=pending;
      const matches=fusion.observe(targets,boxes,526,330,at,at+lag,riders);
      // 지연된 결과를 받을 때 앞차가 바뀔 수 있어 촬영 당시의 번호를 사용한다.
      if (at>=start*1000 && label!=="sensor") {
        const matched=primary!=null && matches.some(m=>m.id===primary);
        if (label==="none") {
          result.camera.empty++;
          if (matched) result.camera.falseMatches++;
        } else {
          result.camera.positive++;
          if (!matched) result.camera.unmatched++;
        }
      }
      pending=null;
    }
    const cars=tracker.sample(now);
    fusion.remember(cars,now);
    fusion.apply(cars,now);
    // 20 Hz 원본의 프레임 번호로 4 Hz 또는 2 Hz를 선택한다.
    while (j<frames.length && frames[j].at<(tick+1)*1000/30) {
      const {at,boxes,riders,index}=frames[j++];
      if (!Number.isInteger(index) || index<0 || !Array.isArray(boxes))
        throw Error("영상 번호와 검출 상자를 확인하세요.");
      if (index%(lag===120?5:10) || pending) continue;
      const targets=fusion.targets(at,cars);
      if (targets.length) pending={targets,boxes,riders,at,primary:cars.find(c=>c.lead===1)?.id};
    }
    const current=cars.find(c=>c.lead===1);
    if (tick>=start*30) {
      result.ticks++;
      for (const c of cars) {
        const p=previous.find(v=>v.id===c.id);
        if (!p) continue;
        if (jumped(c,p)) result.jumps++;
        if (c.sensorId!=null && p.sensorId!=null && c.sensorId!==p.sensorId) {
          result.slotChanges++;
          if (jumped(c,p)) result.slotJumps++;
        }
      }
      if (current && lastLead && current.id!==lastLead.id) {
        result.leadChanges++;
        if (jumped(current,lastLead)) result.leadJumps++;
      }
      const drawn=current && current.opacity>.35 && !current.marker && !current.rangeOnly;
      if (label==="none") {
        result.empty++;
        if (drawn) result.falseBodies++;
      } else if (label!=="sensor") {
        result.positive++;
        if (!drawn) result.blank++;
        if (!drawn && !blank) result.blankEvents++;
        blank=!drawn;
        const type=drawn && current.vehicleType;
        if (label!=="unknown") {
          const row=result.confusion[label]??={};
          const key=drawn ? type || "unconfirmed" : "gap";
          row[key]=(row[key]||0)+1;
          if (current?.xf>=18) {
            const far=result.distant[label]??={};
            far[key]=(far[key]||0)+1;
          }
        }
        if (type) {
          if (lastType?.id===current.id && now-lastType.at<=1000) {
            if (lastType.type!==type) result.changes++;
            else if (lastType.gap) result.returns++;
          }
          lastType={id:current.id,at:now,type};
        } else if (lastType) lastType.gap=true;
      }
    }
    lastLead=current;
    previous=cars;
  }
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  if (!process.argv[2]) throw Error("구간별 JSONL 파일을 지정하세요.");
  const sets={120:metrics(),390:metrics()};
  const stream=createInterface({input:createReadStream(process.argv[2]),crlfDelay:Infinity});
  for await (const line of stream) {
    if (!line.trim()) continue;
    const clip=JSON.parse(line);
    for (const lag of [120,390]) replay(clip,lag,sets[lag]);
  }
  console.log(JSON.stringify(sets,null,2));
}
