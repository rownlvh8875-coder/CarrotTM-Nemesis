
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
