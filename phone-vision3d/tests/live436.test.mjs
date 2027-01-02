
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
