
import test from "node:test";
import assert from "node:assert/strict";
import {settleWidth} from "../www/assets/live-detail.mjs";
test("weak edge follows the new curve, narrowing remains immediate",()=>{
 for(const sign of [-1,1]){
   const memory={},sample=(centre,w,std=1)=>{
     const a={valid:[1],yl:[centre+w*sign]};
     settleWidth(memory,a,{valid:[1],yl:[centre]},sign,std,.016);
     return (a.yl[0]-centre)*sign;
   };
   assert.equal(sample(0,5),5);
   const v=sample(3,5.2);
   assert.ok(v>5 && v<5.2);
   assert.equal(sample(3,4.9),4.9);
   assert.equal(sample(3,5,.2),5);
 }
});

import {cornerOpening,turnPaint} from "../www/assets/live-detail.mjs";
test("a right junction preserves the opposite curb and measured lines",()=>{
 const m=[20,6,false,true];
 assert.equal(cornerOpening(m,0,14,0),0);
 assert.ok(cornerOpening(m,1,14,0)>0);
 assert.equal(cornerOpening(m,1,9,0),0);
 assert.equal(turnPaint(m,4,2,20,.9),1);
 assert.equal(turnPaint(m,4,1,20,.4),1);
 assert.ok(turnPaint(m,4,2,20,.4)<.5);
});

import {sideMotion} from "../www/assets/live-detail.mjs";
test("passing vehicles retain velocity, cut-ins and leaders bypass offsets",()=>{
 const m=new Map(),o={radar:true,last:100,vx:5,vy:0};
 const at=(t,x,y,extra={})=>{const c={id:1,sensorId:2,xf:x,yl:y,vAbs:11,vyl:0,observation:o,...extra};sideMotion(m,[c],t);return c};
 at(100,8,3);
 const car=at(120,8.19,3.06);
 assert.ok(car.xf>8.1 && car.xf<8.19 && car.yl<3.06);
 assert.equal(at(140,8.3,2.91).yl,2.91);
 assert.equal(at(160,8.5,3,{lead:1}).xf,8.5);
 assert.equal(m.size,0);assert.equal(o.vx,5);
});

import {carFinish,projectedShade} from "../www/assets/car-finish.mjs";
test("instanced finishes have complete shader inserts and bounded contact",()=>{
 for(const k of ["lens","glass","paint","rubber"]){
  const s={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>"};
  carFinish(s,k,{});
  assert.doesNotMatch(s.fragmentShader,/undefined/);
  assert.match(s.fragmentShader,/vCarHeight/);
 }
 for(let i=-10;i<=10;i++)assert.ok(projectedShade(i/10,.51)<=1);
});

import {furnitureGeometry} from "../www/assets/map-scenery.js";
import {co as Geometry,Xa as Attribute} from "../www/assets/three-runtime.js";
test("concrete divider keeps its shoulder inside the surveyed footprint",()=>{
 const g=furnitureGeometry({Geometry,Attribute},{height:1,barrier:"jersey_barrier",rings:[[[0,0],[8,0],[8,.6],[0,.6]]],center:[4,.3]},1);
 const p=g.attributes.position;
 assert.ok(p.count>=52);
 for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getZ(i))<=.301 && p.getY(i)>=0 && p.getY(i)<=1);
});

import {fixtureContrast} from "../www/assets/live-detail.mjs";
test("fast tunnel lamps lose contrast without an abrupt speed step",()=>{
 assert.equal(fixtureContrast(30,false),1);
 assert.equal(fixtureContrast(NaN,true),1);
 assert.equal(fixtureContrast(8,true),1);
 assert.ok(fixtureContrast(27,true)<fixtureContrast(20,true));
 assert.ok(fixtureContrast(40,true)>=.6);
});

import {shadeGeometry} from "../www/assets/scene-light.mjs";
test("bridge shade agrees at curved section joins and omits hidden piers",()=>{
 const a=[0,0,1],b=[1,12,1],c=[10,21,1];
 const draw=(line,extra)=>shadeGeometry({Geometry,Attribute},[{kind:"deck",raise:1,width:9,rings:[line],...extra}],1).attributes.position;
 const left=draw([a,b],{next:c}),right=draw([b,c],{prior:a});
 assert.deepEqual([...left.array.slice(12)],[...right.array.slice(0,12)]);
 const ramp=draw([a,[1,12,1,1,.45]],{piers:[[0,4]]});
 assert.equal(ramp.count,8);
});

import {boothShape} from "../www/assets/facilities.mjs";
test("canopy trim spans both sides without entering the aisle",()=>{
 const quads=[];
 boothShape((...q)=>quads.push(q.slice(0,4)),{span:10,angle:0},1);
 const trim=quads.filter(q=>q.every(([x,h,z])=>h>=4.7 && Math.abs(z)>3));
 assert.ok(trim.length>=12);
 assert.ok(quads.flat().every(([x,h])=>Math.abs(x)>4 || h>=4.7));
});

import {reflectionWidth} from "../www/assets/lead-brake.mjs";
test("wet reflection follows lamp separation but stays narrow",()=>{
 assert.equal(reflectionWidth(.7,0),1);
 assert.equal(reflectionWidth(.7,NaN),1);
 assert.ok(reflectionWidth(.6,1)<reflectionWidth(.92,1));
 assert.ok(reflectionWidth(.2,1)>=.68 && reflectionWidth(4,1)<=1);
});

import {sceneryBudget,cameraCrops} from "../www/assets/live-detail.mjs";
test("map work scales down in a slow frame and only secondary camera crops are capped",()=>{
 assert.equal(sceneryBudget(.016,false,true),2.5);
 assert.equal(sceneryBudget(.045,true,false),1.4);
 assert.ok(sceneryBudget(.034,true,true)>.5 && sceneryBudget(.034,true,true)<1);
 assert.equal(cameraCrops(2,.03,260,true),1);
 assert.equal(cameraCrops(2,.016,260,true),2);
 assert.equal(cameraCrops(4,.03,260,false),4);
});
