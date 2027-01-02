
import test from "node:test";
import assert from "node:assert/strict";
import {advanceWidth} from "../www/assets/live-finish.mjs";
test("width follows distance on uneven samples without bridging a break",()=>{
  const a=[4,4.5,5,0,7,5];
  advanceWidth(a,[0,1,3,4,7,9],10,.05);
  assert.deepEqual(a,[4.25,4.625,0,0,0,0]);
  advanceWidth(a,[0,1,3,4,7,9],NaN,.015);
  assert.ok(a.every(x=>x===0));
});
test("moving several grid cells never reads the overwritten side",()=>{
  const a=[3,3.1,3.2,3.3,3.4];
  advanceWidth(a,[0,1,2,3,4],40,.05);
  assert.deepEqual(a,[3.2,3.3,0,0,0]);
});
