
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
