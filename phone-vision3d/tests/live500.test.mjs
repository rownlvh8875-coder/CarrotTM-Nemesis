import test from "node:test";
import assert from "node:assert/strict";
import {roadPatch,arrowShape} from "../www/assets/pavement-study.mjs";
const shaft=0x1c00,head=0x1ffc0;
const arrow=[...Array(8).fill(shaft),head,head,head,shaft,shaft];
test("a stem, two wings and tip are needed for a forward mark",()=>{
 assert.equal(arrowShape(arrow)?.kind,"straight");
 assert.equal(arrowShape(Array(41).fill(head)),null);
 assert.equal(arrowShape(Array(41).fill(shaft)),null);
 assert.equal(arrowShape(arrow.with(5,null)),null);
 const model={horizon:0,rows:new Float32Array(82)};
 const p=new Uint8Array(640*400*4).fill(90);
 assert.ok(roadPatch(p,640,400,model,[{x:0,y:0,r:640,b:400}],85).every(v=>v===null));
 assert.equal(roadPatch(p,640,400,model,[],35),null);
});
