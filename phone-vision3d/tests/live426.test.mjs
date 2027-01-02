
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
