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
