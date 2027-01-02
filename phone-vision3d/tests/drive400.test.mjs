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

import {cornerWalks} from "../www/assets/simulation-map.js";
test("both junctions have three tangent corner returns outside the traffic lanes",()=>{
 for(const side of [-1,1]){
   const paths=cornerWalks([-29,0],[0,29*side],0,side*Math.PI/2);
   assert.equal(paths.length,3);
   for(const path of paths)for(const [x,y] of path){
    assert.ok(Math.min(Math.abs(x),Math.abs(y))>7.3);
    assert.ok(x>0 || y*side<0);
   }
 }
 assert.deepEqual(cornerWalks([0,0],[3,0],0,.1),[]);
});

import {demoAxles,rollingSpeed} from "../www/assets/demo-street.mjs";
test("both ends of the truck follow the arc, with no wheel roll at rest",()=>{
 for(const radius of [-24,24])for(const length of [4.6,10]){
  const sim={ego:{s:0},toEgo:(s,d)=>({xf:(radius-d)*Math.sin(s/radius),yl:radius-(radius-d)*Math.cos(s/radius),th:s/radius})};
  const {yaw,steer}=demoAxles(sim,0,3.5,length);
  const r=Math.hypot(length*Math.cos(yaw),3.5+length*Math.sin(yaw)-radius);
  assert.ok(Math.abs(r-Math.abs(radius-3.5))<.04);
  assert.equal(Math.sign(steer),Math.sign(radius));
  assert.equal(rollingSpeed(0,3.5,1/radius),0);
  assert.equal(rollingSpeed(10,0,1/radius),10);
 }
});

import {gazeBend} from "../www/assets/drive-view.mjs";
test("camera holds a brief missing cue, follows S turns and gives manual orbit priority",()=>{
  for(const hz of [30,60,90,120]){
    const v={};
    for(let k=0;k<hz;k++)gazeBend(v,1/hz,.35,8,true);
    assert.ok(gazeBend(v,1/hz,0,8,true)>.27);
    for(let k=0;k<hz*.14;k++)gazeBend(v,1/hz,-.35,8,true);
    assert.ok(v.gaze<-.19);
    assert.equal(gazeBend(v,1/hz,.4,8,false),0);
    assert.equal(gazeBend(v,1/hz,.4,0,true),0);
  }
});

import {markingWear} from "../www/assets/road-dressing.mjs";
test("wear shading declares its interpolant in both stages and leaves confidence intact",()=>{
 const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <color_fragment>"};
 markingWear(shader,{},{},{});
 for(const src of [shader.vertexShader,shader.fragmentShader])assert.match(src,/varying float vUvPaint/);
 assert.doesNotMatch(shader.fragmentShader,/diffuseColor\.a\s*=/);
});

test("demo street lamps sit off the carriageway and clear both crossings",async()=>{
 const {SimulationMap}=await import("../www/assets/simulation-map.js");
 const map=new SimulationMap(()=>0,[5.85,-5.85]);
 map.prepare(1056+280);
 const {edgeAt}=await import("../www/assets/demo-boulevard.mjs");
 const city=map.map.objects.filter(o=>o.kind==="lamp" && o.center[0]>1056+176+100 && o.center[0]<1056+176+420);
 assert.equal(city.length,12);
 for(const o of city){
   const side=Math.sign(o.center[1]);
   assert.ok(side*(o.center[1]-edgeAt(o.center[0]-1056-176,side))>1.6);
   for(const c of map.map.objects.filter(x=>x.kind==="crossing"))
     assert.ok(Math.hypot(o.center[0]-c.center[0],o.center[1]-c.center[1])>6);
 }
});

import {readFileSync} from "node:fs";
test("arched lining and soffit trims fade at subpixel sizes",()=>{
 const source=file=>readFileSync(new URL("../www/assets/"+file,import.meta.url),"utf8");
 assert.match(source("passage-layer.js"),/ribFade=1.-smoothstep.*frameWidth/);
 assert.match(source("map-scenery.js"),/underside\*bevel/);
});

import {SteadyPose} from "../www/assets/steady-pose.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {leadMetres} from "../www/assets/demo-street.mjs";

test("the simulated bend uses arc length but a radar range remains unchanged",()=>{
  assert.equal(leadMetres({xf:11,stationGap:13},true),13);
  assert.equal(leadMetres({xf:11,stationGap:13},false),11);
  assert.equal(leadMetres({xf:11},true),11);
});
test("map rotation follows a confirmed turn up to the observed heading only",()=>{
  for(const sign of [-1,1]){
    const start=sign*(Math.PI-.01);
    const a={source:"gps",lat:0,lon:0,x:0,y:0,scale:1,course:start};
    const b={...a,course:-start};
    const run=(yaw,v=7,t=50)=>{
      const s=new SteadyPose();s.update([a],v,0);
      return s.update([b],v,t,yaw).course;
    };
    assert.ok(Math.abs(run(sign*.6)-start-sign*.02)<1e-8);
    assert.equal(run(-sign*.6),run(NaN));
    assert.equal(run(sign*2),run(NaN));
    assert.equal(run(sign*.6,7,200),run(NaN,7,200));
    assert.equal(run(sign*.6,0),start);
    assert.equal(a.course,start);
  }
});
test("a fast bend skips uncertain crops, preserving radar and bracketed observations",()=>{
  const f=new CameraFusion(),car={id:"test",lead:1,opacity:1};
  const put=at=>f.remember([{...car,observation:{at,last:at,xf:32,yl:0,vx:0,vy:0,radar:true}}],at);
  put(100);
  for(const yaw of [-.4,.4]) assert.equal(f.targets(200,[car],yaw).length,0);
  assert.equal(f.targets(200,[car],0)[0].xf,32);
  assert.equal(f.targets(125,[car],.4)[0].xf,32);
  put(220);
  assert.equal(f.targets(200,[car],.4)[0].xf,32);
});
