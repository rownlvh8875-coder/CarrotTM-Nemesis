import test from "node:test";
import assert from "node:assert/strict";
import {slowTurn} from "../www/assets/car-finish.mjs";
test("slow vehicles need consistent lateral motion and a measured range",()=>{
 const c={vAbs:3,vyl:.85,observation:{radar:true,vy:.7}};
 assert.ok(slowTurn(c,4,0)>slowTurn(c,11,0));
 assert.equal(slowTurn(c,4,0),-slowTurn({...c,vyl:-.85,observation:{radar:true,vy:-.7}},4,0));
 for(const patch of [{vAbs:0},{vAbs:10},{vyl:.17},{vyl:-.6},{handoff:true},
   {observation:{vy:.7,radar:true,lost:true}}])assert.equal(slowTurn({...c,...patch},4,0),0);
});

import {sampleRibbon,endPaint} from "../www/assets/drive-view.mjs";
test("corners never overshoot measured lateral extrema",()=>{
 const x=Array.from({length:101},(_,i)=>10+i/10);
 const line=sampleRibbon({xf:[9,10,20,21],yl:[-7,2,2.1,-4],zu:[0,0,0,0]},x);
 assert.ok(line.yl.every(y=>y>=2&&y<=2.101));
 assert.equal(endPaint(18,35),1);
 assert.equal(endPaint(35,35),0);
 assert.ok(endPaint(32,35)>0 && endPaint(32,35)<1);
 assert.equal(endPaint(7,7),1);
});
