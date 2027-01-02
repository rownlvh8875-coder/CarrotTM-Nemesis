import test from 'node:test';
import assert from 'node:assert/strict';
import {settleEdge} from '../www/assets/live-road.mjs';
test('live shoulders absorb width noise without lagging the lane, exits or dropouts',()=>{
 for(const side of [-1,1]){
  const mem=[NaN],edge={valid:[1],yl:[side*6]},lane={valid:[1],yl:[side*2]};
  const step=()=>settleEdge(edge,lane,mem,.016,side);
  step(); lane.yl[0]+=1; edge.yl[0]=1+side*6.25;step();
  assert.ok(Math.abs(edge.yl[0]-1-side*6)<.05);
  edge.yl[0]=1+side*9;step();assert.equal(edge.yl[0],1+side*9);
  edge.valid[0]=0;step();assert.ok(Number.isNaN(mem[0]));
 }
});
