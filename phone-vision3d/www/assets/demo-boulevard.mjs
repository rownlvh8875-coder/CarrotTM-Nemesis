// A fictional Korean city block. All distances are in metres along the
// tour, positive lateral offsets to the driver's left. No live inputs.
import {cityShift as laneShift} from "./demo-corners.mjs";
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export const urbanMix=x=>smooth((x-65)/55)*smooth((455-x)/52);
export {laneShift};

// Island between the opposing centre bus lane and the general lane.
// Use the same offsets for the buildings, traffic, asphalt and paint.
export const islandWidth=x=>2.6*smooth((x-98)/24)*smooth((180-x)/24);
export function busStopMotion(x,speed){
  const approach=Math.max(0,119-x), leaving=Math.max(0,x-134);
  const travel=t=>t<33?t*t/66:t-16.5;
  return {station:151+1.05*(travel(approach)-travel(leaving)),
    speed:speed*1.05*Math.min(1,(approach+leaving)/33)};
}
export const edgeAt=(x,sign)=>laneShift(x)+(sign>0?12.75+islandWidth(x):-5.75);
export function cityGuide(x){
  if(x<100||x>404)return null;
  return {position:Math.round(laneShift(x)/3.5)+2,
    arrows:x<196||x>260&&x<303?[["left"],["through"],["through","right"]]:null};
}

export function tangent(p,forward,left,angle=0){
  const c=Math.cos(p.th),s=Math.sin(p.th);
  return {xf:p.xf+c*forward-s*left,yl:p.yl+s*forward+c*left,th:p.th+angle};
}

// Leave the incoming tangent on a quarter circle. The outside lane
// continues straight too, depending on the individual car's movement.
export function fork(p,d,lane,turn){
  const start=lane===2?-7:-3.5;
  if(lane!==2||!turn||d<=12)return tangent(p,d,start);
  const r=10.5, a=Math.min(Math.PI/2,(d-12)/r);
  const end=tangent(p,12+r*Math.sin(a),start-r*(1-Math.cos(a)),-a);
  return tangent(end,Math.max(0,d-12-r*a),0);
}

// Incoming, departing and opposing queues use different paths. No
// traffic is inferred from the simulated lead or sent to the tracker.
export function boulevardCars(sim,base,at,cast){
  const x=sim.ego.s-base, mix=urbanMix(x);
  if(!mix)return cast;
  const out=[];
  const add=(id,p,v,alpha,opposite=false,type='car',steer=0)=>{
    const opacity=alpha*smooth((135-Math.hypot(p.xf,p.yl))/36)*smooth((p.xf+24)/14);
    if(opacity<.01)return;
    out.push({id,sensorId:id,vehicleType:type,...(id==="cityBus"?{cameraPaint:0x2076bd,paintMix:.78}:{}),xf:p.xf,yl:p.yl,streetYaw:p.th,streetSteer:steer,
      oncoming:opposite,vAbs:opposite?-v:v,vRel:(opposite?-v:v)-sim.ego.v,vyl:0,
      wheelSpeed:v,opacity,lead:0,bodyBlend:0,leadBlend:0,braking:v<.1});
  };
  const incoming=x<260?at(196):null, second=at(303);
  for(const car of cast){
    if(Math.abs(car.demoSide)<1.75||car.lead){out.push(car);continue;}
    // At the lane split the centre through lane is unchanged. Render
    // it once, and clear the former left lane before oncoming cars enter.
    if(x<120 && car.demoSide>0){
      const opacity=car.opacity*(1-smooth((x-65)/25));
      if(opacity>.01)out.push({...car,opacity});
    }
    if(x>403)out.push({...car,opacity:car.opacity*smooth((x-(car.demoSide<0?425:403))/(car.demoSide<0?30:52))});
  }
  if(x<260){
    for(const a of sim.agents){
      const d=a.s-base-196;
      if(Math.abs(a.d)<1.75||d>135||d< -145)continue;
      const lane=a.d>0?2:1,turn=lane===2&&a.id%3===0;
      const p=d<0?at(196+d,-3.5*lane):fork(incoming,d,lane,turn);
      const entry=lane===1?1:smooth((x-90)/30);
      add('in'+a.id,p,a.v,entry*smooth((260-x)/30)*smooth((135-d)/35),false,a.vehicleType,
        turn&&d>12&&d<12+10.5*Math.PI/2?-.24:0);
    }
  }
  // The first signal is protected. The last oncoming platoon clears
  // before the left arrow. The next waits behind its own stop bar.
  const early=mix*smooth((256-x)/36);
  for(let i=0;i<5&&early>0;i++){
    const lane=i%2, side=3.5+3.5*lane;
    const s=189-(x-136)*1.28-i*25;
    if(!i){
      const bus=busStopMotion(x,sim.ego.v);
      if(bus.station<=196&&bus.station>105)add('cityBus',at(bus.station,3.5,Math.PI),bus.speed,
        early*smooth((196-bus.station)/12)*smooth((bus.station-105)/15),true,'bus');
    }
    if(lane&&s>100&&s<=196)add('pass'+i,at(s,side+islandWidth(s),Math.PI),sim.ego.v*1.28,
      early*smooth((s-100)/20)*smooth((196-s)/13),true);
    add('queue'+i,tangent(incoming,64+10*Math.floor(i/2)+lane*3,side,Math.PI),0,early,true);
  }
  // Cars in the through lane wait during the pedestrian phase, then
  // continue along the tangent rather than following our right turn.
  const next=mix*smooth((x-225)/22)*smooth((372-x)/32);
  if(next>0){
    const distance=Math.max(0,x-283);
    for(let i=0;i<2;i++){
      const s=283-14*i+distance*1.22;
      const p=s<303?at(s,3.5):tangent(second,s-303,3.5);
      add('straight'+i,p,distance?sim.ego.v*1.22:0,next*smooth((s-269)/10));
    }
    for(let i=0;i<4;i++){
      // Even with our car stationary, arrivals roll up to the opposite
      // stop line. A quadratic approach reaches zero speed at the queue.
      const remaining=Math.max(0,4+.8*i-(sim.crossing?.elapsed??0));
      const coast=x>283.01?0:remaining;
      const s=369+Math.floor(i/2)*14+(i%2)*5-distance+.65*coast*coast;
      add('across'+i,tangent(second,s-303,10.5+3.5*(i%2),Math.PI),
        coast?1.3*coast:distance?sim.ego.v:0,next*smooth((s-303)/14),true);
    }
  }
  if(x>316){
    for(let i=0;i<4;i++){
      const s=432-(x-316)*.85+i*21;
      if(s<362||s>416)continue;
      add('return'+i,at(s,10.5+3.5*(i%2),Math.PI),sim.ego.v*.85,
        mix*smooth((s-362)/16)*smooth((416-s)/14)*smooth((x-316)/28),true);
    }
  }
  return out;
}
