
import test from "node:test";
import assert from "node:assert/strict";
import {settleWidth} from "../www/assets/live-detail.mjs";
test("weak edge follows the new curve, narrowing remains immediate",()=>{
 for(const sign of [-1,1]){
   const memory={},sample=(centre,w,std=1)=>{
     const a={valid:[1],yl:[centre+w*sign]};
     settleWidth(memory,a,{valid:[1],yl:[centre]},sign,std,.016);
     return (a.yl[0]-centre)*sign;
   };
   assert.equal(sample(0,5),5);
   const v=sample(3,5.2);
   assert.ok(v>5 && v<5.2);
   assert.equal(sample(3,4.9),4.9);
   assert.equal(sample(3,5,.2),5);
 }
});

import {cornerOpening,turnPaint} from "../www/assets/live-detail.mjs";
test("a right junction preserves the opposite curb and measured lines",()=>{
 const m=[20,6,false,true];
 assert.equal(cornerOpening(m,0,14,0),0);
 assert.ok(cornerOpening(m,1,14,0)>0);
 assert.equal(cornerOpening(m,1,9,0),0);
 assert.equal(turnPaint(m,4,2,20,.9),1);
 assert.equal(turnPaint(m,4,1,20,.4),1);
 assert.ok(turnPaint(m,4,2,20,.4)<.5);
});
