
import test from "node:test";
import assert from "node:assert/strict";
import {coastWidth} from "../www/assets/live-road.mjs";
test("fill follows the new curve without holding a missing edge indefinitely",()=>{
  for(const sign of [-1,1]){
    const line=x=>({yl:[x],valid:[1]}), m={}, f=line(3*sign+1);
    coastWidth(m,line(6*sign),null,line(0),sign,.02);
    coastWidth(m,null,f,line(1),sign,.1);
    assert.equal(f.yl[0],6*sign+1);
    const g=line(3*sign);
    coastWidth(m,null,g,line(0),sign,1);
    assert.equal(g.yl[0],3*sign);
  }
});

import {gradeCue} from "../www/assets/fsd-look.mjs";
test("shortened far hill fades as a bend hides 70 m, rejects inconsistent sides",()=>{
  const line=(end,k)=>({x:[0,8,16,24,32,40,48,56,end],z:[0,8,16,24,32,40,48,56,end].map(x=>.02*x-k*Math.max(0,x-50))});
  const cue=(end,k=.05)=>gradeCue({laneLines:[null,line(end,.05),line(end,k)],laneLineProbs:[0,.95,.95]},32,true);
  assert.equal(cue(57),0);
  assert.ok(cue(61)>0 && cue(61)<cue(65));
  assert.equal(cue(64,-.05),0);
  assert.equal(cue(64,0),0);
});

import {sideStreetFade,branchMouth} from "../www/assets/live-road.mjs";
test("branch softens only weak paint facing its opening on the matched level",()=>{
  const g={level:0,events:[{type:"junction",distance:18}]};
  for (const left of [true,false]) {
    const m=[20,6,left,!left], index=left?0:3;
    assert.equal(branchMouth(g,[m]),m);
    assert.equal(branchMouth({...g,level:1},[m]),null);
    assert.equal(branchMouth({...g,unsure:true},[m]),null);
    assert.ok(sideStreetFade(m,index,20,.48)<.6);
    for(const i of [1,2,3-index]) assert.equal(sideStreetFade(m,i,20,.48),1);
    assert.equal(sideStreetFade(m,index,20,.85),1);
    assert.equal(sideStreetFade(m,index,31,.4),1);
  }
});

import {approachingAxis} from "../www/assets/live-road.mjs";
import {laneBodyYaw} from "../www/assets/car-finish.mjs";
test("opposing traffic follows a measured pair while its front stays on radar",()=>{
 const car={xf:8,yl:3.5,oncoming:true,observation:{radar:true}};
 const lane=y=>({xf:[0,20],prob:.95,y});
 const lanes=[lane(5.25),lane(1.75),lane(-1.75)], at=(l,x)=>l.y+.16*(x-8);
 const turn=laneBodyYaw(car,5,lanes,at,0,true);
 assert.ok(turn>.15 && turn<.17);
 for(const yaw of [Math.PI+turn,Math.PI-turn]){
   const rear=approachingAxis(car,5,yaw);
   assert.ok(Math.abs(rear.xf+5*Math.cos(yaw)-8)<1e-6);
   assert.ok(Math.abs(rear.yl+5*Math.sin(yaw)-3.5)<1e-6);
 }
 car.observation.lost=true;
 assert.equal(laneBodyYaw(car,5,lanes,at,0,true),0);
});
