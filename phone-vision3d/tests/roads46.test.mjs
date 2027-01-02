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
