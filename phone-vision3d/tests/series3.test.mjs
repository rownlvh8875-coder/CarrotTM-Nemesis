
import test from "node:test";
import assert from "node:assert/strict";
import { roadLift, gradeCue } from "../www/assets/fsd-look.mjs";
test("camera-relative road rise is bounded and rejects conflicting lane slopes",()=>{
  const l={x:[6,14,22,30,38],z:[1,1,1,.6,.2]};
  const m={laneLines:[null,l,l],laneLineProbs:[0,.95,.92]};
  const g=gradeCue(m);
  assert.ok(g>0);
  assert.equal(roadLift(5,g),0);
  assert.ok(roadLift(30,g)<roadLift(60,g));
  assert.ok(roadLift(200,g)<=1.65);
  m.laneLines[2]={...l,z:[1,1,1,1,1]};
  assert.equal(gradeCue(m),0);
});

import { PassageLayer } from "../www/assets/passage-layer.js";
test("vary lighting with both tunnel mouths, never with the clipped mesh length",()=>{
  const l=Object.create(PassageLayer.prototype);
  Object.assign(l,{portalSpan:{},mesh:{geometry:{setDrawRange(){}}}});
  for(const k of ["coords","positions","tints"])l[k]={setXYZ(){},clearUpdateRanges(){},addUpdateRange(){}};
  l.draw(4,-340,80,{center:()=>0});
  assert.equal(l.portalSpan.value,420);
});

import { railInset } from "../www/assets/road-levels.mjs";
test("bridge rail remains narrow even on a wide carriageway",()=>{
 for (const half of [3,6,12,18]) assert.ok(Math.abs(railInset(half)*half-.32)<1e-6);
 assert.ok(railInset(1)<=.14);
});
