import test from "node:test";
import assert from "node:assert/strict";
import {structurePreview,previewSlope} from "../www/assets/simulation-map.js";
import {PassageLayer} from "../www/assets/passage-layer.js";
test("the underpass fades up before the merge notice clears on all three laps",()=>{
 for(const lap of [0,1056,2112]){
  const layer={material:{color:{set(){}}},mesh:{},badge:{},draw(){}};
  for(const at of [868,881,904,959,961,994,1010,1033]){
    const {tunnel}=structurePreview({ego:{s:lap+at}});
    assert.equal(tunnel.entry,994-at);
    const state=PassageLayer.prototype.preview.call(layer,tunnel,'dark');
    assert.equal(layer.badge.hidden,at<960||at>=1032);
    assert.equal(state.interiorLighting,at>=994&&at<1032);
    if(at>=904)assert.equal(layer.material.opacity,1);
    if(at===868)assert.equal(layer.material.opacity,0);
  }
 }
 assert.ok(previewSlope(985)<0 && previewSlope(1045)>0);
});

import {slot,mergeCar,approachLane,rampOffset} from "../www/assets/demo-interchange.mjs";
test("a parallel approach has a real auxiliary lane then a tangent merge",()=>{
 const line=approachLane();
 assert.equal(line[0][0],-106);
 assert.ok(line.every(([s,d],i)=>!i||line[i-1][1]<=d));
 assert.equal(rampOffset(909),rampOffset(917));
 assert.equal(rampOffset(960),-3.5);
 assert.ok(Math.abs(rampOffset(959.9)+3.5)<.001);
});
test("the simulated car chooses a clear slot or yields; it is never the lead",()=>{
 const ego={s:800,v:22},actors=[32,48,18,64].map(d=>({s:800+d,d:-3.5,v:22}));
 assert.equal(slot(actors,ego),null);
 assert.equal(slot(actors.slice(0,1),ego),48);
 const sim={ego,agents:[],toEgo:(s,d)=>({xf:s-ego.s,yl:d})};
 let last=-100;
 for(;ego.s<1020;ego.s+=.25){
  const c=[];mergeCar(sim,c);
  if(!c.length)continue;
  assert.ok(c[0].yl>=last && c[0].lead===0);
  last=c[0].yl;
 }
 assert.equal(last,-3.5);
});

import {highwayFrame,exitLane,branchCentre} from "../www/assets/demo-interchange.mjs";
test("coastal expressway has two opposing lanes behind the median and two exits",()=>{
 for(const [s,y] of exitLane().slice(1))assert.equal(y,branchCentre(590+s));
 const cars=[],sim={ego:{s:511,v:17},time:14,toEgo:(s,d)=>({xf:s-511,yl:d,th:0})};
 let vertices=0;
 const strip={mesh:{},commit(){},writeVert(k,x,y,h,col,a){
  assert.ok(k>=0&&k<2800&&Number.isFinite(x+y+h+a));
  vertices++;
 }};
 highwayFrame(strip,sim,100,cars,{});
 assert.equal(vertices,2800);
 assert.ok(cars.length>=2&&cars.every(c=>c.oncoming&&c.yl>7&&c.yl<14&&c.vAbs<0));
 sim.ego.s=701;
 highwayFrame(strip,sim,100,cars,{});
 assert.equal(strip.mesh.visible,false);
});

import {onTownStreet} from "../www/assets/simulation-map.js";
test("no simulated pedestrians or cyclists in either motorway exit lane",()=>{
 for(const base of [0,1056,2112])for(let s=441;s<=675;s++)assert.equal(onTownStreet(base+s),false);
});
