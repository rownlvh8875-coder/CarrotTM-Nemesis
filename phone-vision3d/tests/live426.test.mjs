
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
