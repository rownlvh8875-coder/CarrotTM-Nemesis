
import test from "node:test";
import assert from "node:assert/strict";
import {coastWidth} from "../www/assets/live-road.mjs";
test("fill follows the new curve without holding a missing edge indefinitely",()=>{
  for(const sign of [-1,1]){
    const line=x=>({yl:[x],valid:[1]}), m={}, f=line(3*sign+1);
    coastWidth(m,line(6*sign),null,line(0),sign,.02);
    coastWidth(m,null,f,line(1),sign,.1);
    assert.equal(f.yl[0],6*sign+1);
    const g=line(3*sign);
    coastWidth(m,null,g,line(0),sign,1);
    assert.equal(g.yl[0],3*sign);
  }
});

import {gradeCue} from "../www/assets/fsd-look.mjs";
test("shortened far hill fades as a bend hides 70 m, rejects inconsistent sides",()=>{
  const line=(end,k)=>({x:[0,8,16,24,32,40,48,56,end],z:[0,8,16,24,32,40,48,56,end].map(x=>.02*x-k*Math.max(0,x-50))});
  const cue=(end,k=.05)=>gradeCue({laneLines:[null,line(end,.05),line(end,k)],laneLineProbs:[0,.95,.95]},32,true);
  assert.equal(cue(57),0);
  assert.ok(cue(61)>0 && cue(61)<cue(65));
  assert.equal(cue(64,-.05),0);
  assert.equal(cue(64,0),0);
});

import {sideStreetFade,branchMouth} from "../www/assets/live-road.mjs";
test("branch softens only weak paint facing its opening on the matched level",()=>{
  const g={level:0,events:[{type:"junction",distance:18}]};
  for (const left of [true,false]) {
    const m=[20,6,left,!left], index=left?0:3;
    assert.equal(branchMouth(g,[m]),m);
    assert.equal(branchMouth({...g,level:1},[m]),null);
    assert.equal(branchMouth({...g,unsure:true},[m]),null);
    assert.ok(sideStreetFade(m,index,20,.48)<.6);
    for(const i of [1,2,3-index]) assert.equal(sideStreetFade(m,i,20,.48),1);
    assert.equal(sideStreetFade(m,index,20,.85),1);
    assert.equal(sideStreetFade(m,index,31,.4),1);
  }
});

import {approachingAxis} from "../www/assets/live-road.mjs";
import {laneBodyYaw} from "../www/assets/car-finish.mjs";
test("opposing traffic follows a measured pair while its front stays on radar",()=>{
 const car={xf:8,yl:3.5,oncoming:true,observation:{radar:true}};
 const lane=y=>({xf:[0,20],prob:.95,y});
 const lanes=[lane(5.25),lane(1.75),lane(-1.75)], at=(l,x)=>l.y+.16*(x-8);
 const turn=laneBodyYaw(car,5,lanes,at,0,true);
 assert.ok(turn>.15 && turn<.17);
 for(const yaw of [Math.PI+turn,Math.PI-turn]){
   const rear=approachingAxis(car,5,yaw);
   assert.ok(Math.abs(rear.xf+5*Math.cos(yaw)-8)<1e-6);
   assert.ok(Math.abs(rear.yl+5*Math.sin(yaw)-3.5)<1e-6);
 }
 car.observation.lost=true;
 assert.equal(laneBodyYaw(car,5,lanes,at,0,true),0);
});

import {RoadUsers} from "../www/assets/road-users.mjs";
test("motion of a person relative to a moving car requires repeated yaw-corrected steps",()=>{
 function run(walk,yaw,drop=false){
   const users=new RoadUsers();
   let rows;
   for(let t=0;t<=1600;t+=20){
     if(t%200===0){
       const xf=18-4*t/1000, yl=2+walk*t/1000+(18-2*t/1000)*yaw*t/1000;
       const scale=770/(xf+1.5), b=267+1.4*scale, x=510-yl*scale;
       users.observe([{x:x-8,r:x+8,y:b-1.65*scale,b,score:.96,kind:"person"}],1000,600,t,t,4);
     }
     rows=users.sample(t,4,[],drop?NaN:yaw);
   }
   return rows[0].side;
 }
 assert.equal(run(0,.08),0);
 assert.ok(run(-1.45,.08)<-.8);
 assert.equal(run(-1.45,.08,true),0);
});

import {obscuredRears} from "../www/assets/camera-fusion.mjs";
test("split occlusion blocks a body vote without double counting a single side",()=>{
 const targets=[{id:1,xf:20},{id:2,xf:12},{id:3,xf:14}];
 const box=(id,x,r,b)=>({id,cost:.3,box:{score:.91,x,r,b,y:50}});
 const rear=box(1,110,210,150),left=box(2,80,140,200);
 const masked=third=>obscuredRears([rear,left,third],targets).has(1);
 assert.ok(masked(box(3,180,255,194)));
 assert.equal(masked(box(3,85,143,194)),false);
 assert.equal(masked(box(3,180,255,149)),false);
});

import {busDivider} from "../www/assets/live-road.mjs";
test("blue divider needs a steady, consistent count and a bus designation change",()=>{
 const guide={bus:[true,false,false]}, steady={position:2,count:3}, seen={current_lane:2,total_lanes:3,confidence:.84};
 const show=(i,g=guide,r=seen)=>busDivider(g,steady,r,i);
 assert.equal(show(1),true);
 for(const i of [0,2,3]) assert.equal(show(i),false);
 assert.equal(show(1,{...guide,uncertain:true}),false);
 assert.equal(show(1,guide,{...seen,current_lane:1}),false);
 assert.equal(show(1,guide,{...seen,confidence:.71}),false);
});

import {glassPanels} from "../www/assets/scene-light.mjs";
test("glass wall posts use the existing facade coordinates with distance filtering",()=>{
 const s={vertexShader:"void main() {",fragmentShader:"#include <color_fragment>"};
 glassPanels(s);
 assert.match(s.vertexShader,/vFacade=facade/);
 assert.match(s.fragmentShader,/fwidth\(vFacade.xy\)/);
});

import {nextLiningCut} from "../www/assets/passage-layer.js";
test("portal cuts put the resolution on the occupied bend without exceeding 30 bays",()=>{
 for(let start=-24;start<126;start+=.37){
   let n=0;
   for(let x=start;x<126;){
     const to=nextLiningCut(x,126);
     assert.ok(to>x && to<=126 && ++n<=30);
     if(x>=-12 && x<42) assert.ok(to-x<=3.001);
     x=to;
   }
 }
 assert.equal(nextLiningCut(15.1,15.2),15.2);
});

import {fitContact} from "../www/assets/car-finish.mjs";
test("four tyre patches line up with wheel sites without stretching the shadow bounds",()=>{
 const p=[],uv=[];
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){p.push([x,y]);uv.push([x/3,1-y/3]);}
 const attr=rows=>({setXY(i,x,y){rows[i]=[x,y];}});
 const geo={attributes:{position:attr(p),uv:attr(uv)}};
 const sites=[-1,1].flatMap(s=>[-3.7,-.9].map(z=>({x:s*.78,z})));
 assert.equal(fitContact(geo,sites,4.8,1.86),true);
 assert.deepEqual(p[5],[-.78,3.7-2.4]);
 assert.deepEqual(p[10],[.78,.9-2.4]);
 assert.deepEqual(p[15],[3,3]);
 assert.equal(fitContact(geo,[],4,2),false);
});

import {vehicleSky} from "../www/assets/dusk.mjs";
import {J as Color} from "../www/assets/three-runtime.js";
test("vehicle reflections follow sunset and tunnel cover with no frame-rate dependence",()=>{
 const sky=new Color("#869bcc"), horizon=new Color("#edaf92");
 const sample=(rate,shade)=>{
   const current=sky.clone();
   for(let i=0;i<rate;i++) vehicleSky(current,sky,horizon,shade,.7,1/rate);
   return current;
 };
 const day=sample(30,0), deep=sample(60,1);
 assert.ok(day.r>sky.r && deep.r<day.r && deep.b<day.b);
 assert.ok(Math.abs(sample(120,1).r-deep.r)<1e-6);
 assert.equal(sky.getHexString(),"869bcc");
});

import {leadEnvelope} from "../www/assets/drive-view.mjs";
test("both sides of a turning truck clear the lead label; no reused box for a range",()=>{
 const shape={xf:10,yl:0,bodyWidth:2.4,bodyLength:7,bodyHeight:3,yaw:.45};
 for(const sign of [-1,1]){
   const out=leadEnvelope({}, {...shape,yaw:shape.yaw*sign},(x,y,h)=>500-x*6-h*35);
   assert.ok(out.bottom>440 && out.top<300);
   assert.equal(leadEnvelope(out,{xf:10},()=>0).bottom,null);
 }
});
