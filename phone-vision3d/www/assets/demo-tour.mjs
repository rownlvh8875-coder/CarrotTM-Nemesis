
import {lapLength,lapType,demoPace} from "./demo-corners.mjs";

// All bookmarks enter the same continuous drive. Only synthetic sources
// can use these stations; no map download, location or camera is needed.
export const tourStops=[
  ["처음부터",0,0],["터널 · 야간",32,92],["사거리 · 횡단보도",199,10],
  ["고가 · 나선 램프",326,15],["요금소",431,20],["진출 · 해안도로",538,25],
  ["강 · 교량",675,90],["합류 · 지하차도",851,36],
  ["버스 · 맞은편 차량",1145,48],["도심 좌회전",1213,55],
  ["횡단보도 정차",1305,64],["도심 우회전",1350,91],
  ["S자 곡선",1460,35],["회전교차로",2296,55],
  ["아파트 진입",2548,15],["주차 구획",2596,25],["지하주차장",2635,51],
  ["야간 빗길",667,73],["눈길",320,105],["추월 · 끼어들기",305,4],["차로 변경",435,64],["앞차 감속",715,29],
  ["철길 · 보행자와 자전거",252,18],["지하차도 입구",956,45],["교량 야간",723,97],
  ["주차장 야간",2586,96],["터널 출구",144,12],["주차장 출구",2676,37]
];
export function startTour(sim,index){
  const stop=tourStops[index];
  if(!stop || !index)return;
  const [,s,time]=stop;
  sim.ego.s=s;
  sim.time=sim.lastLoop=time;
  sim.ego.d=sim.ego.dPrev=sim.egoLaneChange(time).d;
  // Do not replay earlier cut-ins and brake events on a jump.
  sim.events(time, true);
  sim.ego.v=demoPace(s);
  if(lapType(s)===1 && s%lapLength>283 && s%lapLength<=358){
    sim.crossing.at=s-s%lapLength+283;
    sim.crossing.elapsed=10;
  }
  for(const car of sim.agents){
    car.s+=s;
    car.v=Math.min(car.v,demoPace(car.s));
  }
  sim.table=null;
}

// After the rotary, taper three lanes to an apartment driveway, then
// return to the highway before the next river bridge.
export function courtMix(s){
  if(lapType(s)!==2)return 0;
  const x=s%lapLength;
  const t=Math.max(0,Math.min(1,(x-414)/43,(640-x)/53));
  return t*t*(3-2*t);
}
export function courtyard(sim,cars){
  const s=sim.ego.s,at=s%lapLength,base=s-at;
  if(lapType(s)!==2 || at<314 || at>650)return;
  for(let k=cars.length-1;k>=0;k--){
    const c=cars[k],along=c.stationGap??c.xf;
    const fade=1-Math.max(courtMix(s),courtMix(s+along));
    if(fade<=0)cars.splice(k,1);
    else c.opacity=(c.opacity??1)*fade;
  }
  for(const side of [-1,1])for(let j=0;j<14;j++){
    if((j+side+1)%4===0)continue;
    const pos=base+479.5+3*j;
    if(pos-s>51 || pos-s< -14)continue;
    const p=sim.toEgo(pos,side*3.9);
    cars.push({id:9500+30*side+j,xf:p.xf,yl:p.yl,vAbs:0,vRel:-sim.ego.v,vyl:0,
      wheelSpeed:0,vehicleType:j%3===0?"suv":"car",streetSteer:0,streetYaw:p.th+side*Math.PI/2,
      lead:0,leadBlend:0,bodyBlend:0,parkedDemo:true,
      opacity:Math.min(1,(51-pos+s)/12,(pos-s+14)/6)});
  }
}
export function demoSite(objects,pt,make){
  const push=(kind,path,closed,width,extra={})=>objects.push({...make(kind,closed,[path],0,width),...extra});
  const access=[435,459,468,507,550].map(x=>pt(x,0));
  push("access",access,false,6.5,{gates:[access[2]]});
  for(const side of [-1,1]){
    const rect=(a,b,l,r)=>[pt(a,l*side),pt(b,l*side),pt(b,r*side),pt(a,r*side)];
    push("lot",rect(474,525,3,10),true,1);
    for(let j=0;j<14;j++){
      const x=478+3*j;
      push("stall",rect(x,x+3,3.55,9.05),true,1);
    }
    for(const x of [450,491,532])push("building",rect(x,x+30,side===1?11:14,side===1?17:25),true,0,
      {height:34,levels:11,facade:"home",shade:.3});
  }
}
