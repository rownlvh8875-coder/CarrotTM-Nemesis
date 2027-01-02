
import test from "node:test";
import assert from "node:assert/strict";
import {coastWidth,regainEdge} from "../www/assets/live-road.mjs";
test("returning edges follow the new path and never delay narrowing",()=>{
 const sample=y=>({yl:[y],valid:[1]});
 for(const s of [-1,1])for(const gap of [0.4,1]){
   const m={}, p=sample(0), r=sample(9*s);
   coastWidth(m,r,r,p,s,.02);
   regainEdge(m,null,p,s,.02);
   coastWidth(m,null,sample(6*s),p,s,gap);
   const edge=sample(2+s*9);
   regainEdge(m,edge,sample(2),s,.016);
   if(gap<.85) assert.ok((edge.yl[0]-2)*s<8.6);
   else assert.equal(edge.yl[0],2+s*9);
   const narrow=sample(s*7.9);
   regainEdge(m,narrow,p,s,.016);
   assert.equal(narrow.yl[0],s*7.9);
 }
});

import {doubleBend} from "../www/assets/live-road.mjs";
test("S bend uses the near lobe only with consistent sensors",()=>{
 for(const s of [1,-1]){
   const h=x=>s*(x<=17.5?(x-5)*.012:.15-(x-17.5)*.018);
   assert.ok(s*doubleBend(0,h,40,12,s*20,-s*.17)>.1);
   for(const yaw of [.17*s,NaN]) assert.equal(doubleBend(.01,h,40,12,s*20,yaw),.01);
   assert.equal(doubleBend(0,h,22,12,s*20,-s*.17),0);
   assert.equal(doubleBend(.05,x=>.006*x,40,12,s*20,-s*.17),.05);
 }
});

import {divergingMask,junctionFade} from "../www/assets/live-road.mjs";
test("only exclusive turning boundaries fade, protecting shared-use arrows and observed paint",()=>{
 const g={arrows:[["left"],["through"],["through"],["right"]]};
 const read=()=>divergingMask(g,{position:2,count:4},{current_lane:2,total_lanes:4,confidence:.9});
 const m=[24,8,true,true];
 assert.equal(read(),10);
 assert.ok(junctionFade(m,read(),1,24,.45)<junctionFade(m,read(),2,24,.45));
 assert.equal(junctionFade(m,read(),1,24,.85),1);
 g.arrows[3]=["through","right"];
 assert.equal(read(),2);
 g.uncertain=true;
 assert.equal(read(),0);
});

import {trafficMotion} from "../www/assets/live-road.mjs";
test("lane change settles on cessation, queue wheels ease from rest and sensor data stays intact",()=>{
 const c={xf:10,vAbs:8,vyl:.9,observation:{radar:true,last:102,vy:0}};
 trafficMotion(c,150);assert.ok(c.bodyVy<.32 && c.vyl===.9 && c.xf===10);
 c.observation.vy=.8;trafficMotion(c,160);assert.equal(c.bodyVy,.9);assert.ok(c.wheelSpeed>8);
 const q={...c,wheelSpeed:undefined,vAbs:.18};
 trafficMotion(q,160);assert.ok(q.wheelSpeed>0 && q.wheelSpeed<.18);
 const old={...q,wheelSpeed:undefined};trafficMotion(old,400);assert.equal(old.wheelSpeed,undefined);
});

import {maskTwinCrops} from "../www/assets/camera-fusion.mjs";
test("a shared crop cannot vote for two bodies or suppress radar positions",()=>{
 const box=x=>({x,r:x+100,y:25,b:125});
 const a={id:1,cost:.3,box:box(10)}, b={id:2,cost:.35,box:box(14)}, c={id:3,cost:.1,box:box(90)};
 const rows=[a,b,c], hidden=new Set();
 maskTwinCrops(rows,hidden);assert.deepEqual([...hidden],[1,2]);
 assert.equal(rows.length,3);
 hidden.clear();b.cost=.96;maskTwinCrops(rows,hidden);
 assert.deepEqual([...hidden],[2]);assert.equal(a.cost,.3);
});

import {groundDetail} from "../www/assets/map-scenery.js";
import {co as Geometry,Xa as Attribute,Ic as Shape,xl as ShapeGeometry} from "../www/assets/three-runtime.js";
test("island rim follows a concave footprint and never crosses the unpaved notch",()=>{
 const g=groundDetail({Geometry,Attribute,Shape,ShapeGeometry},{kind:"island",center:[0,0],radius:6,rings:[[[0,0],[6,0],[6,2],[2,2],[2,6],[0,6],[0,0]]]},1);
 const p=g.attributes.position;
 let rim=0;
 for(let i=0;i<p.count;i++){
   if(p.getY(i)>.145)rim++;
   assert.ok(p.getX(i)<=2.001 || -p.getZ(i)<=2.001);
 }
 assert.equal(rim,24);
 g.dispose();
});

import {goreEdges,goreAligned} from "../www/assets/ramp-gore.mjs";
test("IC noses stop before a projection doubles back or swaps sides",()=>{
 for(const side of [-1,1]) {
   const samples=Array.from({length:12},(_,i)=>({point:[side*(6+i*.22),i*3],
     at:[0,i*3],away:6+i*.22,out:[side,0]}));
   const valid=goreEdges(samples,4,2,1);
   assert.ok(valid.length>=11);
   const last=valid.at(-1);
   assert.equal(goreAligned(last,[[side*4,36],[side*2,36]]),false);
   samples[10].at=[0,20];
   const cut=goreEdges(samples,4,2,1);
   assert.equal(cut.length,10);
 }
});

import {connectedDeck,deckGeometry} from "../www/assets/road-levels.mjs";
test("bent bridge sections share both the girder profile and joint phase",()=>{
 const pieces=connectedDeck([[0,0,1],[60,0,1],[120,0,1],[160,38,1]],1);
 assert.equal(pieces.length,2);
 const [a,b]=pieces.map(part=>deckGeometry({Geometry,Attribute},{...part,way:{scale:1},raise:1,width:10,center:[0,0],rings:[part.path]}));
 const k=a.attributes.position.count-16;
 for(let i=0;i<16;i++){
   for(const key of ["getX","getY","getZ"])assert.equal(a.attributes.position[key](k+i),b.attributes.position[key](i));
   assert.equal(a.attributes.deckDetail.getX(k+i),b.attributes.deckDetail.getX(i));
 }
 a.dispose();b.dispose();
});

import {wearSection} from "../www/assets/live-road.mjs";
test("wheel tracks stay a fixed distance from the lane centre as shoulder width changes",()=>{
 const store=[],attr={setXY(i,x,y){store[i]=[x,y];}};
 for(const width of [4,6,12]){
   wearSection(attr,0,3,-.5,width,-5,true);
   assert.equal(store[0][0],width-1.25);assert.equal(store[1][0],-6.25);
 }
 wearSection(attr,0,4,-1,7,-6,true);assert.equal(store[0][1],0);
 wearSection(attr,0,3,-.5,7,-6,false);assert.equal(store[1][1],0);
});

import {fitDrawingBuffer,lensTransition} from "../www/assets/live-road.mjs";
test("DPR and orientation changes allocate once, a lost canvas is repaired",()=>{
 let count=0;
 const r={domElement:{},setDrawingBufferSize(w,h,d){count++;this.domElement.width=Math.floor(w*d);this.domElement.height=Math.floor(h*d);}};
 const w={renderer:r};
 for(let i=0;i<5;i++)fitDrawingBuffer(w,411,893,1.75);
 assert.equal(count,1);fitDrawingBuffer(w,893,411,2);assert.equal(count,2);
 r.domElement.width=0;fitDrawingBuffer(w,893,411,2);assert.equal(count,3);
});
test("lens returns gently at motorway speed and hands control to manual orbit",()=>{
 const ease=s=>lensTransition({lensValue:.085},0,s,.02,true);
 assert.ok(ease(29)>ease(6));
 const view={lensValue:.08};assert.equal(lensTransition(view,0,15,.01,false),0);
 assert.equal(view.lensValue,0);
});

test("brief dropout enters the fallback gradually without extending its lifetime",()=>{
 const sample=y=>({yl:[y],valid:[1]});
 const m={}, p=sample(0), r=sample(9);
 coastWidth(m,r,r,p,1,.02);
 const f=sample(6);coastWidth(m,null,f,p,1,.4);
 assert.ok(f.yl[0]>8.3 && f.yl[0]<9);
 const g=sample(6);coastWidth(m,null,g,p,1,.46);
 assert.equal(g.yl[0],6);
});

import {RoadUsers} from "../www/assets/road-users.mjs";
test("turn history survives wrap, expires and clears without allocating new buffers",()=>{
 const u=new RoadUsers(), start=u.times;
 for(let i=0;i<=8000;i++)u.sample(i*5,4,[],.11);
 assert.ok(Math.abs(u.delta(39600,40000)-.044)<1e-9);
 assert.ok(Number.isNaN(u.delta(35000,35400)));
 u.clear();
 assert.equal(u.times,start);
 assert.ok(Number.isNaN(u.delta(39600,40000)));
});
