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

import {curveLens} from "../www/assets/drive-view.mjs";
test("curve lens keeps the horizon quiet on a straight and frees manual controls",()=>{
 const run=(hz,turn,tall=true,v=9)=>{
  const a={};
  for(let i=0;i<hz*2;i++)curveLens(a,1/hz,turn,v,tall,true);
  return a.spread;
 };
 assert.equal(run(60,.01),0);
 assert.equal(run(60,.3,true,0),0);
 assert.ok(run(30,.4)>run(30,.4,false));
 assert.ok(run(60,.4)>run(60,.4,true,31));
 assert.ok(Math.abs(run(30,-.4)-run(120,.4))<.001);
 assert.equal(curveLens({spread:.09},.02,.3,12,true,false),0);
});

import {gradeCue} from "../www/assets/fsd-look.mjs";
test("short hills use common reach, reject pitch and cancel when boundaries diverge",()=>{
 const line=(end,k)=>{const x=[6,12,18,24,end];return {x,z:x.map(d=>.03*d+k*Math.max(0,d-18))}};
 const cue=(a,b,end=31)=>gradeCue({laneLines:[null,line(end,a),line(32,b)],laneLineProbs:[0,.9,.9]});
 assert.ok(cue(-.05,-.05)>.25 && cue(.05,.05)<-.25);
 assert.ok(Math.abs(cue(0,0))<1e-6);
 assert.equal(cue(.05,-.05),0);
 assert.equal(cue(.05,.05,24),0);
});

import {carFinish,projectedShade} from "../www/assets/car-finish.mjs";
test("reflections use world up and tyre shadow ends inside its texture",()=>{
 for(const part of ["paint","glass"]){
  const s={uniforms:{},vertexShader:"",fragmentShader:"#include <emissivemap_fragment>"};
  carFinish(s,part,{});
  assert.ok(s.fragmentShader.includes("viewMatrix[1].xyz"));
  assert.ok(!s.fragmentShader.includes("carBounce.y"));
 }
 for(const side of [-1,1])for(const end of [-1,1]){
  const x=.71*side,z=.51*end;
  assert.ok(projectedShade(x,z)>projectedShade(x,0));
  assert.equal(projectedShade(side,z),0);
 }
});

import {beamOffset} from "../www/assets/car-finish.mjs";
test("pool follows observed bends without crossing the steering envelope",()=>{
 assert.equal(beamOffset(2,x=>4,35),0);
 assert.equal(beamOffset(30,null,22),0);
 const f=beamOffset(33,x=>x*.24,23);
 assert.ok(f<0 && f>=-21*.31);
 assert.equal(f,-beamOffset(33,x=>-x*.24,23));
 assert.equal(beamOffset(15,()=>null,30),0);
});

import {furnitureGeometry} from "../www/assets/map-scenery.js";
test("guard rails have grounded posts with a hard mesh budget",()=>{
 const engine={Attribute:class{constructor(a){this.array=a}},Geometry:class{setAttribute(k,v){this[k]=v}setIndex(){}}};
 function build(l){return furnitureGeometry(engine,{kind:"rail",barrier:"guard_rail",center:[0,0],height:.85,rings:[[[0,0],[l,0],[l,.21],[0,.21]]]},1).position.array}
 const g=build(15);
 assert.ok(g.every(Number.isFinite)&&g.length>build(2).length);
 assert.ok(build(5000).length<=400);
 assert.ok(g.some((x,i)=>i%3===1&&x===0));
});

import {RoadUsers} from "../www/assets/road-users.mjs";
test("body-edge noise cannot toggle visibility or restart stale steps",()=>{
 const r=new RoadUsers(),t={id:7,kind:"person",hits:6,shown:true,v:4.3,xf:12,yl:1,opacity:.8,seen:0,at:0,drawn:0};
 r.tracks=[t];
 const sample=(now,y)=>r.sample(now,0,[{xf:12,yl:y,opacity:1}])[0];
 assert.equal(sample(10,4).kind,"bike");
 t.v=3.8;
 assert.equal(sample(20,4).kind,"bike");
 assert.equal(sample(30,2.1),undefined);
 assert.equal(sample(50,2.29),undefined);
 t.v=2;
 const visible=sample(70,2.5);
 assert.ok(visible.opacity>0&&visible.opacity<.3);
 assert.equal(visible.kind,"person");
 assert.equal(sample(800,5).along,0);
 assert.equal(sample(1300,5),undefined);
});

import {RoadUserFigures} from "../www/assets/road-user-figures.mjs";
test("road user height shading stays normalized on every shared mesh",()=>{
 const figures=new RoadUserFigures({add(){}}, "#B2CEE0");
 for(const [kind,pose] of [["person",null],["person",0],["bike",null]]){
  const {position,color}=figures.shape(kind,pose).attributes;
  assert.equal(color.count,position.count);
  assert.ok(color.array.every(x=>x>=0 && x<=1));
  assert.ok(color.array.some(x=>x<.1)&&color.array.some(x=>x>.9));
 }
});

import {DemoCrossing,lapLength} from "../www/assets/demo-corners.mjs";
test("one complete pedestrian crossing per city lap with the ego stationary",()=>{
 for(const dt of [.01,1/30,1/60]){
  const stop=new DemoCrossing();
  let x=254,duration=0,previous=7,side=-2.75;
  for(let k=0;k<25/dt;k++){
   const limit=stop.limit(x+lapLength,dt);
   const person=stop.pedestrian();
   const speed=Math.min(7,limit);
   assert.ok((previous-speed)/dt<2.5);
   previous=speed;
   if(person){
    duration+=dt;
    assert.ok(stop.pathEnd(x+lapLength)<5.04);
    assert.ok(Math.abs(x-283)<.04 && person.yl>=side && person.yl<=16.75);
    side=person.yl;
   }else x+=Math.min(7,limit)*dt;
  }
  assert.ok(x>295 && side>16.25 && Math.abs(duration-10)<.05);
  assert.equal(stop.limit(2*lapLength,dt),Infinity);
  assert.equal(stop.at,null);
  assert.equal(stop.pathEnd(x+lapLength),Infinity);
 }
});
