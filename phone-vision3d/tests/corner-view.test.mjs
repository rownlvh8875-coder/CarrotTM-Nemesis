import test from "node:test";
import assert from "node:assert/strict";
import {curvePreview,adaptView} from "../www/assets/drive-view.mjs";

test("long bends have a visible cue, small noise stays still",()=>{
 for(const r of [500,700,-500,-700]){
  const v={range:0,bend:0},b=curvePreview(x=>x/r,20,80);
  for(let j=0;j<120;j++)adaptView(v,1/60,20,b,[],true);
  assert.ok(v.bend*Math.sign(r)>.04);
 }
 const v={range:0,bend:0};
 adaptView(v,.1,20,.009,[],true);
 assert.equal(v.bend,0);
});

test("consistent close turns survive a short horizon, bad samples do not",()=>{
 assert.ok(curvePreview(x=>x/15,5.5,22)>.2);
 assert.ok(curvePreview(x=>-x/12,4,14)<-.2);
 assert.equal(curvePreview(x=>x<15?0:1.1,5,21),0);
 assert.equal(curvePreview(x=>x/12,4,7),0);
 assert.equal(curvePreview(x=>x/12,0,22),0);
});

import {fusedBend} from "../www/assets/drive-view.mjs";
test("only consistent measured rotation carries a missing path",()=>{
 for(const s of [-1,1]){
   assert.ok(s*fusedBend(0,6,s*130,15,2.76,-s*.32)>.18);
   assert.equal(fusedBend(0,6,s*130,15,2.76,s*.32),0);
   assert.equal(fusedBend(0,6,s*130,15,2.76,NaN),0);
   assert.equal(fusedBend(0,6,NaN,15,2.76,s*.32),0);
   assert.equal(fusedBend(s*.12,6,s*130,15,2.76,s*.32),s*.12);
   assert.equal(fusedBend(s*.12,0,s*130,15,2.76,-s*.32),0);
 }
});

import {orbitRoad,previewYaw,pathAim} from "../www/assets/drive-view.mjs";
test("bend orbit preserves pivot and camera distance in both directions",()=>{
 for(const s of [1,-1]){
 const v={},p={px:0,pz:18,tx:0,tz:-7};
 for(let j=0;j<180;j++)previewYaw(v,1/60,22,s*.065,true);
 assert.ok(s*v.arc>.025 && Math.abs(v.arc)<.11);
 orbitRoad(p,2,v.arc);
 assert.ok(s*p.px>0 && s*p.tx<0);
 assert.ok(Math.abs(Math.hypot(p.px,p.pz-2)-16)<1e-8);
 assert.ok(Math.abs(Math.hypot(p.px-p.tx,p.pz-p.tz)-25)<1e-8);
 assert.ok(Math.abs(pathAim(s*15,.1))<2.7);
 assert.equal(pathAim(3,0),3);
 for(let j=0;j<120;j++)previewYaw(v,1/60,0,0,false);
 assert.ok(Math.abs(v.arc)<.001);
 }
});

import {cornerStrength,cornerView,liftEye} from "../www/assets/drive-view.mjs";
test("a slow measured left turn raises the eye without moving its pivot",()=>{
 const v={},p={py:4,pz:15,ty:1,tz:-10},before=Math.hypot(3.28,13);
 for(let j=0;j<120;j++)cornerView(v,1/60,cornerStrength(6,.33,120,-.4),false);
 assert.ok(v.corner>.95 && v.lift>.09);
 liftEye(p,2,v.lift);
 assert.ok(p.py>5 && Math.abs(Math.hypot(p.py-.72,p.pz-2)-before)<1e-6);
 for(const args of [[0,.3,180,-.4],[22,.3,180,-.4],[5,.3,-130,-.4],[5,.3,130,.3],[5,0,120,NaN]])
   assert.equal(cornerStrength(...args),0);
 cornerView(v,.02,1,true);
 assert.equal(v.lift,0);assert.equal(v.corner,0);
});

import {crossingNearRight} from "../www/assets/drive-view.mjs";
test("only a nearby right crossing increases a confirmed right turn",()=>{
 const item={kind:"crossing",center:[9,4]},layer={map:{origin:[0,0]},pose:{x:0,y:0,scale:1,course:0},meshes:new Map([[item,{}]]),placed:{visible:true}};
 assert.ok(crossingNearRight(layer,{level:0}));
 assert.equal(crossingNearRight(layer,{level:1}),false);
 assert.equal(crossingNearRight(layer,{level:0,unsure:true}),false);
 for(const point of [[-9,4],[9,-5],[1,26]]){
  item.center=point;
  assert.equal(crossingNearRight(layer,{level:0}),false);
 }
 const a={},b={};
 for(let j=0;j<150;j++){
   cornerView(a,1/60,-1,false,true);cornerView(b,1/60,-1,false,false);
 }
 assert.ok(a.corner<-.9 && a.lift>b.lift && a.clearance>b.clearance);
 cornerView(a,.05,-1,true,true);
 assert.equal(a.clearance,0);
});

import {arrowBasis} from "../www/assets/road-dressing.mjs";
test("arrow points along the turn and preserves its width even near a sharp bend",()=>{
 for(const slope of [-2,-.5,0,.5,2]){
  const {y,c,s}=arrowBasis(x=>x*slope,7,10);
  assert.equal(y,7*slope);
  assert.ok(Math.abs(s/c-slope)<1e-8);
  assert.ok(Math.abs(Math.hypot(-s*.62,c*.62)-.62)<1e-8);
 }
 assert.equal(arrowBasis(()=>NaN,7,10),null);
 assert.equal(arrowBasis(x=>x,9,10),null);
});

import {laneBodyYaw} from "../www/assets/car-finish.mjs";
test("each body follows its own lane if it spans the vehicle",()=>{
 const lanes=[5.4,1.8,-1.8,-5.4].map((y,i)=>({xf:[0,22],y,slope:i<2?.11:-.03,prob:.98}));
 const at=(l,x)=>l.y+l.slope*(x-10);
 const car={xf:10,yl:3.6};
 assert.ok(Math.abs(laneBodyYaw(car,10,lanes,at,0)-Math.atan(.11))<.001);
 assert.ok(laneBodyYaw({...car,yl:-3.6},4,lanes,at,0)<0);
 assert.equal(laneBodyYaw(car,13,lanes,at,.06),.06);
 assert.equal(laneBodyYaw({...car,handoff:true},5,lanes,at,.06),.06);
 lanes[0].prob=.4;
 assert.equal(laneBodyYaw(car,5,lanes,at,.06),.06);
});

import {suspension} from "../www/assets/drive-view.mjs";
test("steering load rolls only outward with a small bound and settles",()=>{
 const run=(fps,angle)=>{
  const m={steer:0,roll:0};
  for(let i=0;i<fps;i++)suspension(m,1/fps,12,angle,2.76);
  return m;
 };
 const m=run(30,.2);
 assert.ok(m.roll<-.01&&m.roll>-.014&&m.steer>.19);
 assert.ok(Math.abs(m.roll+run(120,-.2).roll)<.0001);
 for(let i=0;i<60;i++)suspension(m,1/60,0,.2,2.76);
 assert.ok(Math.abs(m.roll)<.0001);
});

test("S transition is continuous and releases the old side on reversal",()=>{
 const next=a=>curvePreview(x=>x<10?0:x<27?a:a-.18,19,40);
 assert.ok(next(.03)>0 && next(-.03)<0);
 assert.ok(Math.abs(next(.0251)-next(.0249))<.001);
 const runs=[30,60,120].map(fps=>{
   const v={arc:.102};
   for(let i=0;i<fps*.4;i++){
    const prev=v.arc;
    previewYaw(v,1/fps,13,-.32,true);
    assert.ok(Math.abs(prev-v.arc)<=.361/fps);
   }
   return v.arc;
 });
 assert.ok(runs.every(a=>a<0)&&Math.max(...runs)-Math.min(...runs)<.01);
});

import {demoPace,demoBend,demoBlink,lapLength as L} from "../www/assets/demo-corners.mjs";
test("one tour joins both directions, the S bend and the rotary continuously",()=>{
 for(const lap of [0,L,2*L]){
  for(let i=0;i<L;i+=.5){
   const s=i+lap;
   const derivative=(demoBend(s+.001)-demoBend(s-.001))/.002;
   assert.ok(Math.abs(derivative-demoBend(s,true))<.00001);
   assert.ok(Math.abs(demoPace(s+.5)-demoPace(s))<.12);
  }
  assert.ok(Math.abs(demoBend(lap+L-.01))<1e-7);
 }
 assert.equal(demoBlink(L+220),1);assert.equal(demoBlink(L+327),2);
 assert.equal(demoPace(L+220),7);
 assert.ok(demoBend(L+260)>1.56 && demoBend(L+365)===0);
 assert.ok(demoBend(L+500)>.3 && demoBend(L+595)<-.3);
 assert.ok(demoBend(2*L+320,true)>.03);
});

import {demoTurn} from "../www/assets/demo-corners.mjs";
test("the next fork cannot preempt an unfinished turn in the demo",()=>{
 assert.equal(demoTurn(205),null);
 assert.equal(demoTurn(L+100).text,"좌회전 90 m");
 assert.equal(demoTurn(L+201).text,"좌회전 중");
 assert.equal(demoTurn(L+301).text,"우회전 중");
 assert.equal(demoTurn(L+360),null);
 assert.equal(demoTurn(2*L+267).arrow,"round");
});

import {bendInnovation} from "../www/assets/drive-view.mjs";
test("matched heading changes accelerate both boundaries, not lateral jitter",()=>{
 assert.equal(bendInnovation(.2,.2),1);
 assert.equal(bendInnovation(-.28,-.24),-1);
 for(const pair of [[.2,-.2],[.25,.01],[.025,.018],[NaN,.3],[.18,0]])assert.equal(bendInnovation(...pair),0);
});
