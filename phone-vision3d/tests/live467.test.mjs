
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

import {bendNeighbour} from "../www/assets/live-finish.mjs";
test("bend correction follows centre but never delays inward motion or a lead",()=>{
  const rows=new Map(),run=(t,y,lead=0,slot=5)=>{
    const c={id:4,sensorId:slot,xf:14,yl:y,vAbs:14,vyl:0,lead,observation:{last:t,radar:true,vx:0,vy:0}};
    bendNeighbour(rows,[c],t,()=>t===100?1:2,.2);
    return c.yl;
  };
  assert.equal(run(100,4.5),4.5);
  const v=run(117,5.56);
  assert.ok(v>=5.519 && v<5.56);
  assert.equal(run(134,5.45),5.45);
  assert.equal(run(151,5.49,0,6),5.49);
  assert.equal(run(168,5.53,1,6),5.53);
  assert.equal(rows.size,0);
});

import {branchDivider} from "../www/assets/live-finish.mjs";
import {divergingMask} from "../www/assets/live-road.mjs";
test("one-sided opening affects only its turn separator when map and model agree",()=>{
  const arrows=[["left"],["through"],["right"]];
  const mask=divergingMask({arrows},{position:2,count:3},{current_lane:2,total_lanes:3,confidence:.9});
  assert.equal(branchDivider([22,6,true,false],arrows,2,mask),2);
  assert.equal(branchDivider([22,6,false,true],arrows,2,mask),4);
  assert.equal(branchDivider([22,6,true,true],arrows,2,mask),0);
  arrows[0].push("through");
  assert.equal(branchDivider([22,6,true,false],arrows,2,mask),0);
});

import {exitGaze} from "../www/assets/live-finish.mjs";
test("the gaze unwinds before a reverse bend but does not change direction",()=>{
  for(const d of [-1,1]){
    const cue=.24*d;
    const curve=x=>d*(x<=14?x:28-x)*.015;
    const out=exitGaze(cue,curve,40,10,-d*.21);
    assert.ok(out*d>.16 && out*d<.22);
    assert.equal(exitGaze(cue,curve,18,10,-d*.21),cue);
    assert.equal(exitGaze(cue,curve,40,10,d*.21),cue);
    assert.equal(exitGaze(cue,x=>d*x*.01,40,10,-d*.21),cue);
  }
});

import {vehicleBody} from "../www/assets/vehicle-bodies.mjs";
test("commercial roof details use existing batches and stay within body limits",()=>{
  for(const type of ["bus","truck","heavy","van","suv"]){
    const {parts,length,height}=vehicleBody(type);
    assert.equal(new Set(parts.map(p=>p.name)).size,parts.length);
    for(const {geometry} of parts){
      geometry.computeBoundingBox();
      const b=geometry.boundingBox;
      assert.ok(b.max.y<height+.15 && b.min.z>=-length-.1 && b.max.z<=.1);
      geometry.dispose();
    }
  }
});
