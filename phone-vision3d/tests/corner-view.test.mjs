import test from "node:test";
import assert from "node:assert/strict";
import {curvePreview,adaptView} from "../www/assets/drive-view.mjs";

test("long bends have a visible cue, small noise stays still",()=>{
 for(const r of [500,700,-500,-700]){
  const v={range:0,bend:0},b=curvePreview(x=>x/r,20,80);
  for(let j=0;j<120;j++)adaptView(v,1/60,20,b,[],true);
  assert.ok(v.bend*Math.sign(r)>.04);
 }
 const v={range:0,bend:0};
 adaptView(v,.1,20,.009,[],true);
 assert.equal(v.bend,0);
});

test("consistent close turns survive a short horizon, bad samples do not",()=>{
 assert.ok(curvePreview(x=>x/15,5.5,22)>.2);
 assert.ok(curvePreview(x=>-x/12,4,14)<-.2);
 assert.equal(curvePreview(x=>x<15?0:1.1,5,21),0);
 assert.equal(curvePreview(x=>x/12,4,7),0);
 assert.equal(curvePreview(x=>x/12,0,22),0);
});

import {fusedBend} from "../www/assets/drive-view.mjs";
test("only consistent measured rotation carries a missing path",()=>{
 for(const s of [-1,1]){
   assert.ok(s*fusedBend(0,6,s*130,15,2.76,-s*.32)>.18);
   assert.equal(fusedBend(0,6,s*130,15,2.76,s*.32),0);
   assert.equal(fusedBend(0,6,s*130,15,2.76,NaN),0);
   assert.equal(fusedBend(0,6,NaN,15,2.76,s*.32),0);
   assert.equal(fusedBend(s*.12,6,s*130,15,2.76,s*.32),s*.12);
   assert.equal(fusedBend(s*.12,0,s*130,15,2.76,-s*.32),0);
 }
});

import {orbitRoad,previewYaw,pathAim} from "../www/assets/drive-view.mjs";
test("bend orbit preserves pivot and camera distance in both directions",()=>{
 for(const s of [1,-1]){
 const v={},p={px:0,pz:18,tx:0,tz:-7};
 for(let j=0;j<180;j++)previewYaw(v,1/60,22,s*.065,true);
 assert.ok(s*v.arc>.025 && Math.abs(v.arc)<.11);
 orbitRoad(p,2,v.arc);
 assert.ok(s*p.px>0 && s*p.tx<0);
 assert.ok(Math.abs(Math.hypot(p.px,p.pz-2)-16)<1e-8);
 assert.ok(Math.abs(Math.hypot(p.px-p.tx,p.pz-p.tz)-25)<1e-8);
 assert.ok(Math.abs(pathAim(s*15,.1))<2.7);
 assert.equal(pathAim(3,0),3);
 for(let j=0;j<120;j++)previewYaw(v,1/60,0,0,false);
 assert.ok(Math.abs(v.arc)<.001);
 }
});
