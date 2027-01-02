
import test from "node:test";
import assert from "node:assert/strict";
import {coastWidth,regainEdge} from "../www/assets/live-road.mjs";
test("returning edges follow the new path and never delay narrowing",()=>{
 const sample=y=>({yl:[y],valid:[1]});
 for(const s of [-1,1])for(const gap of [0.4,1]){
   const m={}, p=sample(0), r=sample(9*s);
   coastWidth(m,r,r,p,s,.02);
   regainEdge(m,null,p,s,.02);
   coastWidth(m,null,sample(6*s),p,s,gap);
   const edge=sample(2+s*9);
   regainEdge(m,edge,sample(2),s,.016);
   if(gap<.85) assert.ok((edge.yl[0]-2)*s<8.6);
   else assert.equal(edge.yl[0],2+s*9);
   const narrow=sample(s*7.9);
   regainEdge(m,narrow,p,s,.016);
   assert.equal(narrow.yl[0],s*7.9);
 }
});

import {doubleBend} from "../www/assets/live-road.mjs";
test("S bend uses the near lobe only with consistent sensors",()=>{
 for(const s of [1,-1]){
   const h=x=>s*(x<=17.5?(x-5)*.012:.15-(x-17.5)*.018);
   assert.ok(s*doubleBend(0,h,40,12,s*20,-s*.17)>.1);
   for(const yaw of [.17*s,NaN]) assert.equal(doubleBend(.01,h,40,12,s*20,yaw),.01);
   assert.equal(doubleBend(0,h,22,12,s*20,-s*.17),0);
   assert.equal(doubleBend(.05,x=>.006*x,40,12,s*20,-s*.17),.05);
 }
});

import {divergingMask,junctionFade} from "../www/assets/live-road.mjs";
test("only exclusive turning boundaries fade, protecting shared-use arrows and observed paint",()=>{
 const g={arrows:[["left"],["through"],["through"],["right"]]};
 const read=()=>divergingMask(g,{position:2,count:4},{current_lane:2,total_lanes:4,confidence:.9});
 const m=[24,8,true,true];
 assert.equal(read(),10);
 assert.ok(junctionFade(m,read(),1,24,.45)<junctionFade(m,read(),2,24,.45));
 assert.equal(junctionFade(m,read(),1,24,.85),1);
 g.arrows[3]=["through","right"];
 assert.equal(read(),2);
 g.uncertain=true;
 assert.equal(read(),0);
});
