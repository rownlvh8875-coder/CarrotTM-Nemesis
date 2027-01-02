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

import {curveMemory} from '../www/assets/live-road.mjs';
test("short preview holes require fresh same-direction yaw and expire on reversal",()=>{
 const v={};curveMemory(v,.22,-.18,100,true);
 assert.equal(curveMemory(v,0,-.18,150,true),.22);
 assert.equal(curveMemory(v,0,-.18,311,true),0);
 curveMemory(v,.25,-.2,500,true);
 assert.equal(curveMemory(v,-.1,.2,520,true),-.1);
 assert.equal(curveMemory(v,0,.2,530,false),0);
 assert.equal(curveMemory(v,0,.2,550,true),0);
});

import {parkedBodies} from '../www/assets/live-road.mjs';
test("stopped neighbours absorb centimetre noise, never pin leads, stale or rolling tracks",()=>{
 const m=new Map(),o={last:10,radar:true,vx:.03,vy:0},car={id:1,observation:o,xf:9,vAbs:.09};
 parkedBodies(m,[car],0,12);
 const sample=(extra,speed=0)=>{const b={...car,xf:9.03,...extra};parkedBodies(m,[b],speed,32);return b.xf};
 assert.equal(sample({}),9);assert.equal(sample({lead:1}),9.03);
 assert.equal(m.size,0);assert.equal(sample({},1),9.03);
 assert.equal(sample({observation:{...o,lost:true}}),9.03);
 assert.equal(o.vx,.03);
});

import {dividerEvidence} from '../www/assets/live-road.mjs';
test('trust direction only on unambiguous mapped roads',()=>{
 const way={direction:-1,measured:true,lanes:3};
 assert.equal(dividerEvidence({way},true),false);
 assert.equal(dividerEvidence({way,unsure:true},true),null);
 way.direction=0;
 assert.equal(dividerEvidence({way},true),true);
 assert.equal(dividerEvidence({way},false),null);
});

import {matchedCrossing,insideCrossing} from '../www/assets/live-road.mjs';
test('only uncertain paint in a confirmed four-arm opening is dimmed',()=>{
 const m=[22,8,true,true],state={events:[{type:'junction',distance:20}],level:0};
 assert.equal(matchedCrossing(state,[m]),m);
 assert.equal(matchedCrossing({...state,unsure:true},[m]),null);
 assert.equal(matchedCrossing(state,[[22,8,true,false]]),null);
 assert.equal(insideCrossing(m,4,.5),1);assert.equal(insideCrossing(m,22,.9),1);
 assert.ok(insideCrossing(m,22,.48)<.5);
});

import {rampView} from '../www/assets/live-road.mjs';
test("merge and major fork widen framing progressively and yield to manual view",()=>{
 for(const type of ['exit','merge']){
  const v={},g={way:{},events:[{type,major:true,distance:23,side:'오른쪽'}]};
  assert.equal(rampView(v,{...g,unsure:true},20,.03,true,true),0);
  assert.equal(rampView(v,g,2,.03,true,true),0);
  for(let i=0;i<60;i++)rampView(v,g,20,1/60,true,true);
  assert.ok(v.ramp>.08&&v.ramp<.085);
  assert.ok(rampView(v,null,20,.05,true,true)<.08);
  assert.equal(rampView(v,g,20,.05,false,true),0);
 }
});

import {bridgeAhead,lightWindow} from '../www/assets/live-road.mjs';
test('do not extend an ambiguous bridge through a fork',()=>{
 const e={type:'bridge',distance:30,ref:{end:90}},g={level:0,events:[e]};
 assert.equal(bridgeAhead(g),e);assert.equal(bridgeAhead({...g,unsure:true}),null);
 g.events.push({type:'exit',distance:24});assert.equal(bridgeAhead(g),null);
});
test('small portal corrections follow speed without shifting measured entry',()=>{
 const c={},p={kind:5,entry:13,exit:113};
 lightWindow(c,p,10,.05,true);
 const x=lightWindow(c,p,10,.05,true);
 assert.ok(x.entry<13 && x.entry>12.5 && p.entry===13);
 const lost={...p,estimated:true};assert.equal(lightWindow(c,lost,10,.05,true),lost);
 assert.equal(c.last,null);
});

import {paintWeight} from '../www/assets/live-road.mjs';
test("car paint rises gradually and cannot linger or jump between radar matches",()=>{
 const v={streak:6,track:42,paint:123,at:100},e={};
 assert.ok(paintWeight(e,v,100)<.05);
 for(let t=116;t<=404;t+=16)paintWeight(e,v,t);
 assert.ok(e.tintWeight>.5);
 assert.ok(paintWeight(e,{...v,track:43},405)<.05);
 assert.equal(paintWeight(e,v,651),0);
});

import {waterGloss} from '../www/assets/live-road.mjs';
test("fine water highlights fall away in rain and darkness",()=>{
 assert.equal(waterGloss(NaN,false),1);
 assert.ok(waterGloss(.8,false)<waterGloss(.2,false));
 assert.ok(waterGloss(1,true)>0&&waterGloss(1,true)<.1);
});

import {sampleOpenings} from '../www/assets/live-road.mjs';
import {mouthAt} from '../www/assets/street-marks.mjs';
test('overlapping side roads give the original edge and kerb opacity at every sample',()=>{
 const grid=Array.from({length:110},(_,i)=>i+i*i/200-22);
 const rows=[new Float32Array(110),new Float32Array(110)];
 for(let j=0;j<=60;j++){
   const m=j===60?null:[[j*.7,12,true,false],[j*.8,10,true,true],[j+2,3,false,true]];
   sampleOpenings(grid,rows,m);
   for(let k=0;k<grid.length;k++)for(const side of [0,1])
    assert.ok(Math.abs(rows[side][k]-mouthAt(m,grid[k],side))<.000001);
 }
});
