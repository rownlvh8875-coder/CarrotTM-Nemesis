
import test from "node:test";
import assert from "node:assert/strict";
import { roadLift, gradeCue } from "../www/assets/fsd-look.mjs";
test("camera-relative road rise is bounded and rejects conflicting lane slopes",()=>{
  const l={x:[6,14,22,30,38],z:[1,1,1,.6,.2]};
  const m={laneLines:[null,l,l],laneLineProbs:[0,.95,.92]};
  const g=gradeCue(m);
  assert.ok(g>0);
  assert.equal(roadLift(5,g),0);
  assert.ok(roadLift(30,g)<roadLift(60,g));
  assert.ok(roadLift(200,g)<=1.65);
  m.laneLines[2]={...l,z:[1,1,1,1,1]};
  assert.equal(gradeCue(m),0);
});

import { PassageLayer } from "../www/assets/passage-layer.js";
test("vary lighting with both tunnel mouths, never with the clipped mesh length",()=>{
  const l=Object.create(PassageLayer.prototype);
  Object.assign(l,{portalSpan:{},mesh:{geometry:{setDrawRange(){}}}});
  for(const k of ["coords","positions","tints"])l[k]={setXYZ(){},clearUpdateRanges(){},addUpdateRange(){}};
  l.draw(4,-340,80,{center:()=>0});
  assert.equal(l.portalSpan.value,420);
});

import { railInset } from "../www/assets/road-levels.mjs";
test("bridge rail remains narrow even on a wide carriageway",()=>{
 for (const half of [3,6,12,18]) assert.ok(Math.abs(railInset(half)*half-.32)<1e-6);
 assert.ok(railInset(1)<=.14);
});

import { axleAngle } from "../www/assets/car-finish.mjs";
test("passenger wheel angle is symmetric and limited to plausible curves",()=>{
 assert.equal(axleAngle(20,0,.33,4.8),.13);
 assert.equal(axleAngle(20,.33,0,4.8),-.13);
 for(const row of [[0,0,.1,4],[10,0,1,4],[6,0,.2,12],[20,NaN,0,4]])assert.equal(axleAngle(...row),0);
});

import { obscuredRears } from "../www/assets/camera-fusion.mjs";
test("near cut-in with strong range evidence vetoes rear size only",()=>{
 const behind={id:1,cost:.2,box:{x:50,r:100,y:20,b:80,score:.95}};
 const near={id:2,cost:.4,box:{x:75,r:140,y:45,b:115,score:.8}};
 const targets=[{id:1,xf:23},{id:2,xf:11}];
 const blocked=()=>[...obscuredRears([behind,near],targets)];
 assert.deepEqual(blocked(),[1]);
 near.bridge=true;assert.deepEqual(blocked(),[]);
 near.bridge=false;targets[1].xf=22;assert.deepEqual(blocked(),[]);
 targets[1].xf=11;near.box.x=99;assert.deepEqual(blocked(),[]);
});

import { crossingGeometry } from "../www/assets/surface-roads.mjs";
test("mapped stop lines are continuous, two-line crossings have two borders",()=>{
 const engine={Attribute:class{constructor(data){this.data=data}},Geometry:class{setAttribute(k,v){this[k]=v} setIndex(i){this.i=i}}};
 const line={rings:[[[0,0],[5,0],[10,0]]],center:[5,0],step:.86,width:3};
 const stop=crossingGeometry(engine,{...line,width:.38,stopLine:true});
 assert.equal(stop.i.length,12);
 assert.ok(stop.position.data.every(Number.isFinite));
 assert.equal(crossingGeometry(engine,{...line,linesOnly:true}).i.length,24);
 assert.ok(crossingGeometry(engine,line).i.length>24);
});

import { frontageCode } from "../www/assets/scene-light.mjs";
test("balconies leave blank walls, narrow faces and shops intact",()=>{
 assert.equal(frontageCode(0,true,12,8),0);
 assert.equal(frontageCode(1,false,6,2),1);
 assert.equal(frontageCode(1,false,6,8),1.45);
 assert.equal(frontageCode(2,true,8,4),2.25);
});

import {parseSceneryMap} from "../www/assets/map-scenery.js";
test("surface water requires a closed and uncovered footprint",()=>{
 const ring=[[127,37],[127.001,37],[127.001,37.001],[127,37]];
 const feature=(coordinates,properties={})=>({type:"Feature",geometry:{type:"Polygon",coordinates:[coordinates]},properties:{natural:"water",...properties}});
 const map=parseSceneryMap({type:"FeatureCollection",features:[feature(ring),feature(ring.slice(0,-1)),feature(ring,{covered:"yes"})]});
 assert.equal(map.objects.length,1);assert.equal(map.objects[0].kind,"water");
});
