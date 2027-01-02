import test from "node:test";
import assert from "node:assert/strict";
import {joinStreet} from "../www/assets/demo-street.mjs";

test("joining a turn moves asphalt and markings together without changing lane width",()=>{
  for(const angle of [-.25,0,.25]){
    const road={surface:{pos:new Float32Array(42)},lines:{pos:new Float32Array(36),col:new Float32Array(48).fill(1)}};
    const sim={ego:{s:1},toEgo:()=>({xf:53,yl:8,th:angle})};
    joinStreet(road,sim,[55],1);
    const [x,,z,r,,t]=road.surface.pos;
    assert.ok(Math.abs(x+r+16)<1e-5 && Math.abs(t+z+106)<1e-5);
    assert.ok(Math.abs(Math.hypot(x-r,z-t)-11.7)<1e-5);
    assert.equal(road.lines.col[47],0);
    assert.ok(road.lines.pos.every(Number.isFinite));
  }
});
