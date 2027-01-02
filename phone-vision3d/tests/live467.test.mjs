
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

import {dayVector,shadeProgram} from "../www/assets/live-finish.mjs";
test("sun and contact offset turn in opposite directions, missing heading resets",()=>{
  const m={},light={set(){}},p={x:0,z:0};
  function settle(h){
    for(let i=0;i<160;i++)dayVector(m,light,p,h,{bearing:Math.PI/2,height:30},0,.08);
  }
  settle(0);assert.ok(m.x>9 && p.x<0);
  settle(90);assert.ok(m.z< -9 && p.z>0 && Math.abs(p.x)<.001);
  settle(null);assert.ok(Math.abs(m.z-9)<.001 && Math.abs(p.z)<.001);
});
test("directional shadow preserves the instance opacity hook",()=>{
  const m={customProgramCacheKey:()=>"test",onBeforeCompile(s){s.uniforms.opacity=true;}};
  const s={vertexShader:"#include <common>\n#include <project_vertex>",uniforms:{}};
  shadeProgram(m,{}).onBeforeCompile(s);
  assert.ok(s.uniforms.opacity && s.uniforms.sunOffset);
  assert.match(s.vertexShader,/vec4\(sunOffset,0\./);
});

import {coveredSun} from "../www/assets/live-finish.mjs";
test("directional vehicle light eases only inside a confirmed portal",()=>{
 const p={confirmedInside:true,entry:-15,exit:180};
 const x=coveredSun(1.85,.96,p,.05);
 assert.ok(x>1.11 && x<1.85);
 assert.ok(coveredSun(x,1,{...p,exit:-1},.05)>x);
 assert.equal(coveredSun(1.85,1,{...p,estimated:true},.05),1.85);
 assert.equal(coveredSun(1.85,1,null,.05),1.85);
});

import {furnitureGeometry} from "../www/assets/map-scenery.js";
test("station pole, timetable case and pictogram share one scaled mesh",()=>{
 const engine={Attribute:class{constructor(a){this.array=a}},Geometry:class{setAttribute(k,v){this[k]=v}setIndex(i){this.i=i}}};
 const g=furnitureGeometry(engine,{kind:"stop",height:3.1},.8);
 const p=g.position.array;
 assert.ok(p.every(Number.isFinite));
 assert.ok(g.i.every(i=>i*3<p.length));
 assert.ok(p.some((v,i)=>i%3===1 && v>1 && v<2));
 assert.ok(p.every((v,i)=>i%3===1 || Math.abs(v*.8)<.41));
 assert.equal(p.length,g.color.array.length);
});

import {NightLights} from "../www/assets/night-lights.mjs";
test("wet streaks respect bike width and the available gap to a nearby leader",()=>{
 const lights=new NightLights({add(){}},null,(x,y,at)=>at.set(-y,0,-x));
 const sample=car=>{
   lights.update([{vAbs:9,xf:20,yl:0,opacity:1,...car}],true,1,1);
   const m=lights.mesh.instanceMatrix.array;
   return [m[0],m[10]];
 };
 const [w,l]=sample({});
 assert.ok(sample({vehicleType:"bike"})[0]<w*.65);
 assert.ok(sample({vehicleType:"bus"})[0]>w);
 assert.ok(sample({lead:1,xf:3})[1]<l*.6);
 assert.equal(sample({lead:1,xf:20})[1],l);
});

import {streetBands,streetHit} from "../www/assets/live-finish.mjs";
test("dense road queries agree with all segments including long and zero length rows",()=>{
 const streets=Array.from({length:180},(_,i)=>[i-91,i*4-400,i-85,i*4-385,i%6]);
 streets.push([111,-500,112,500,3],[-98,-20,-98,-20,4]);
 assert.equal(streetBands(streets.slice(0,5),1),null);
 for(const scale of [.64,1]){
   const m=streetBands(streets,scale),pad=2.4/scale;
   assert.ok(m.long.length===1 && m.bins.size>12);
   for(let y=-432;y<432;y+=6)for(let x=-120;x<=120;x+=8){
     const expected=streets.some(([a,b,c,d,h])=>{
       const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
       return (x-a-t*u)**2+(y-b-t*v)**2<(h+pad)**2;
     });
     const rows=m.bins.get(Math.floor(y*m.unit));
     assert.equal(streetHit(rows,x,y,pad)||streetHit(m.long,x,y,pad),expected);
   }
 }
});
