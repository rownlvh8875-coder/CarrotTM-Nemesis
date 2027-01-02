
import test from "node:test";
import assert from "node:assert/strict";
import {SteadyPose} from "../www/assets/steady-pose.mjs";
test("a single remote fix cannot drag the street and a stable relocation is accepted",()=>{
 const pose=(x,y=0)=>({source:"gps",x,y,scale:1,course:0,lat:0,lon:0});
 const s=new SteadyPose();
 s.update([pose(0)],10,0);
 assert.equal(s.update([pose(45)],10,50),null);
 assert.equal(s.update([pose(0,1)],10,100).x,0);
 assert.equal(s.update([pose(48)],10,120),null);
 assert.equal(s.update([pose(92)],10,300),null);
 assert.equal(s.update([pose(92,2)],10,500),null);
 assert.equal(s.update([pose(92,4)],10,680).x,92);
});
test("a missing fix during a relocation does not resurrect old map geometry",()=>{
 const s=new SteadyPose(),p={source:"gps",x:0,y:0,scale:1,course:0,lat:0,lon:0};
 s.update([p],15,0);
 s.update([{...p,x:80}],15,50);
 assert.equal(s.update([],15,130),null);
 assert.equal(s.update([],0,260),null);
 s.reset();
 assert.equal(s.update([p],0,300),p);
});

import {lineOpacity} from "../www/assets/live-depth.mjs";
test("held markings fade on the existing deadline and ease back independently",()=>{
 const a=[];
 assert.equal(lineOpacity(a,1,400,5,.02),1);
 assert.equal(lineOpacity(a,1,400,235,.02),.5);
 assert.equal(lineOpacity(a,2,Infinity,235,.02),1);
 assert.equal(lineOpacity(a,1,400,400,.02),0);
 assert.equal(lineOpacity(a,1,Infinity,401,.02),.12);
 assert.equal(lineOpacity(a,1,Infinity,900,.5),1);
});

import {skewMouth} from "../www/assets/live-depth.mjs";
import {sampleOpenings} from "../www/assets/live-road.mjs";
test("skew crossing shifts the kerbs independently and a fifth arm broadens only its side",()=>{
 const m=skewMouth([20,4,true,true],[[-.8,.6],[.8,-.6]],4,0,1);
 const grid=[16,17,23,24],rows=[new Float32Array(4),new Float32Array(4)];
 sampleOpenings(grid,rows,[m]);
 assert.deepEqual(rows.map(a=>Array.from(a)),[[0,0,1,1],[1,1,0,0]]);
 skewMouth(m,[[1,0]],4,0,1);
 assert.deepEqual(m[5],[13,24]);assert.equal(m[0],20);
 assert.equal(skewMouth([20,4,true,true],[[.8,.6]],NaN,0,1).length,4);
});

import {CameraFusion} from "../www/assets/camera-fusion.mjs";
test("a continuous slot swap preserves the class but a speed discontinuity drops old evidence",()=>{
 const f=new CameraFusion();
 const sample=(at,slot,vx)=>f.remember([{id:4,sensorId:slot,
   observation:{radar:true,at,last:at,xf:22,yl:3.4,vx,vy:0}}],at);
 sample(0,10,1);f.evidence.set(4,{confirmed:"truck"});
 sample(50,11,1.1);assert.ok(f.evidence.has(4));
 sample(100,12,-9);assert.ok(!f.evidence.has(4));
 assert.equal(f.samples.get(4).splitAt,100);
});
test("after occlusion require disagreement in speed and position",async()=>{
 const {splitReturn}=await import("../www/assets/live-depth.mjs");
 const a={radar:true,vx:2},b={radar:true,vx:-6};
 assert.equal(splitReturn(a,b,false,true,.2,.2,.1),false);
 assert.equal(splitReturn(a,b,false,true,.2,.2,.6),true);
 assert.equal(splitReturn(a,b,false,false,.2,.2,.6),false);
});

import {gradeSlices} from "../www/assets/live-depth.mjs";
import {roadLift} from "../www/assets/fsd-look.mjs";
test("long light pools and heavy vehicle footprints follow a crest",()=>{
 for(const length of [6.4,11.5,17.38]){
   const step=length/gradeSlices(length);
   for(let x=1;x<88;x+=.5)for(const far of [-1,1]){
     const mid=roadLift(x+step/2,1,far);
     const flat=(roadLift(x,1,far)+roadLift(x+step,1,far))/2;
     assert.ok(Math.abs(mid-flat)<.004);
   }
 }
 assert.equal(gradeSlices(100),12);
});

import {addWindows} from "../www/assets/scene-light.mjs";
test("facade depth uses the existing detail fade and no extra textures",()=>{
 const m={},s={uniforms:{},vertexShader:"void main() {",fragmentShader:"void main() {\n#include <color_fragment>\n}"};
 addWindows(m,{value:0});m.onBeforeCompile(s);
 assert.match(s.fragmentShader,/recessBay/);
 assert.match(s.fragmentShader,/officeSpandrel/);
 assert.doesNotMatch(s.fragmentShader,/texture2D|undefined/);
});

import {RoadUsers} from "../www/assets/road-users.mjs";
import {RoadUserFigures} from "../www/assets/road-user-figures.mjs";
test("motorcycle silhouette requires repeated camera classifications",()=>{
 const u=new RoadUsers(),box={kind:"bike",score:.9,x:250,r:280,y:140,b:185};
 const frame=(i,motor)=>{u.observe([{...box,motor}],526,330,i*250,i*250+100,0);return u.sample(i*250+100,0,[])[0]};
 frame(1,false); frame(2,true);frame(3,true);
 assert.ok(!frame(4,false).motor);
 frame(5,true);frame(6,true);assert.equal(frame(7,true).motor,true);
 assert.ok(frame(8,false).motor);assert.ok(!frame(9,false).motor);
 const f={geometry:{},shape:RoadUserFigures.prototype.shape};
 assert.ok(f.shape("motor",null).attributes.position.count>f.shape("bike",null).attributes.position.count);
});

import {supportOutside} from "../www/assets/road-dressing.mjs";
import {boothShape as booth475} from "../www/assets/facilities.mjs";
test("sign supports clear both the driver and the mapped carriageway",()=>{
 assert.equal(supportOutside(8,1,1,12),true);
 assert.equal(supportOutside(8,3,1,12),false);
 assert.equal(supportOutside(-8,-1,-1,18),false);
 assert.equal(supportOutside(-8,-1,-1,10),true);
 assert.equal(supportOutside(-8,-1,-1,NaN),false);
 const canopy=[];
 booth475((...q)=>canopy.push(q.slice(0,4)),{angle:0,span:12},1);
 assert.ok(canopy.filter(q=>q.every(([x,y])=>y>=4.7&&y<5.01&&Math.abs(x)<6)).length>=4);
});

import {shadowDiffusion} from "../www/assets/scene-light.mjs";
test("bridge and building shadows soften with haze but keep contact",()=>{
 let v=1;
 for(let i=0;i<60;i++)v=shadowDiffusion(v,1,1,1,true,.05);
 assert.ok(v>.59 && v<.65);
 assert.equal(shadowDiffusion(1,0,0,0,false,.1),1);
 assert.equal(shadowDiffusion(undefined,NaN,NaN,NaN,false,NaN),1);
 const step=shadowDiffusion(v,0,0,0,false,.5);
 assert.ok(step>v && step<v+.1);
});

import {remainingBuild, pressuredUntil} from "../www/assets/live-detail.mjs";
test("map scans consume geometry time but cannot starve the next mesh",()=>{
 assert.equal(remainingBuild(2.5,3,true),0);
 assert.equal(remainingBuild(2.5,1,true),1.5);
 assert.equal(remainingBuild(1.4,3,false),1.4);
 assert.equal(remainingBuild(1.4,NaN,true),1.4);
});
test("worker and display pressure must coincide, recovery ignores clock resets",()=>{
 assert.equal(pressuredUntil(0,20,.017,440),0);
 assert.equal(pressuredUntil(0,20,.03,120),0);
 const stop=pressuredUntil(0,20,.03,320);
 assert.ok(stop>20);
 assert.equal(pressuredUntil(stop,510,.017,120),stop);
 assert.equal(pressuredUntil(stop,stop,.017,120),0);
 assert.equal(pressuredUntil(stop,0,.017,120),0);
});

import {rearSwatch as paint478} from "../www/assets/rear-features.mjs";
test("both halves of the rear panel must agree, with bright lamps and clipped highlights excluded",()=>{
 const sample=(left,right=left,cut=60)=>{
  const p=new Uint8ClampedArray(120*120*4);
  for(let i=0;i<p.length;i+=4)p.set((i/4)%120<cut?left:right,i);
  return paint478(p,120,{id:2,score:.9,x:10,y:10,r:110,b:100},100);
 };
 const blue=[40,65,130],gray=[120,119,127],white=[210,210,210];
 assert.equal(sample(blue).paint,0x42678f);
 assert.equal(sample(blue,gray,73).paint,null);
 assert.equal(sample(white).paint,0xe3e5e4);
 assert.equal(sample([255,255,255]).paint,null);
 assert.equal(sample([6,6,6]).paint,null);
 const brake=sample([248,50,25]);
 assert.equal(brake.paint,null);assert.ok(brake.pair>=6);
 assert.equal(sample([45,110,70]).paint,0x457260);
 assert.equal(sample([22,38,76]).paint,0x324768);
 assert.equal(sample([222,158,50]).paint,null);
});

import {corridors,stripeProbe,stripeRun} from "../www/assets/stripe-study.mjs";
import {DriveCheck as PaintDrive,driveLines as paintLines} from "../www/assets/drive-check.mjs";
test("the camera checks model boundaries without inferring a missing lane",()=>{
 const edge=y=>({xf:[0,30],yl:[y,y],prob:.95});
 assert.equal(corridors([null,edge(1),edge(-1)]),null);
 const lanes=[null,edge(1.8),edge(-1.8)];
 const m=corridors(lanes),w=640,h=400,p=new Uint8ClampedArray(w*h*4).fill(80);
 assert.deepEqual(stripeProbe(p,w,h,m,[],100),[null,null]);
 for(let i=0;i<41;i++){
  const f=.77*w/(7.5+i*.5),y=Math.round(.445*h+1.4*f);
  for(const dir of [-1,1]){
   if(dir===1 && i>=10 && i<24)continue;
   const x=Math.round(.51*w+dir*f*1.8);
   p.fill(204,4*(y*w+x-1),4*(y*w+x+2));
  }
 }
 assert.deepEqual(stripeProbe(p,w,h,m,[],100),["solid","broken"]);
 assert.deepEqual(stripeProbe(p,w,h,m,[{x:0,r:320,y:0,b:400}],100),[null,"broken"]);
 assert.equal(stripeProbe(p,w,h,m,[],24),null);
 lanes[2].prob=.3;assert.equal(corridors(lanes),null);
});
test("a report stores only totals, ignores duplicate samples and resets at a gap",()=>{
 let s=null;
 for(let i=0;i<4;i++)s=stripeRun(s,["solid","broken"],i*250);
 assert.ok(s.solid && s.broken);
 assert.ok(!stripeRun(s,s.pair,1600).broken);
 assert.ok(!stripeRun(s,s.pair,750).broken);
 const d=new PaintDrive({getItem(){},setItem(){}});
 for(let t=0;t<3500;t+=100)d.sample({connected:true,speed:6,camera:true,marks:{...s,at:t-t%300}},t,1e12+t);
 assert.equal(d.drive.markFrames,12);
 assert.equal(d.drive.markSolid,12);
 assert.match(paintLines(d.drive).join("|"),/점선/);
 assert.equal(d.drive.pair,undefined);
});

import {candidate as signals480,signShapes as sign480} from "../www/assets/signal-study.mjs";
import {review as review480} from "../www/assets/signal-review.mjs";
import {rearTrend as pulse480} from "../www/assets/rear-features.mjs";
test("review separates pairs that occupy different positions despite identical hue",async()=>{
 const lamp=offset=>{
  const p=new Uint8ClampedArray(320*100*4), geometry={};
  for(const x of [126,166])for(let i=0;i<4;i++)for(let j=0;j<4;j++)
    p.set([200,52,42,255],4*(320*(30+j)+x+i+offset));
  return {colour:signals480(p,320,100,geometry),geometry};
 };
 const trial=async offsets=>{
  const rows=offsets.map((shift,i)=>JSON.stringify({t:i*.5,service:"signalPicture",decoded:{mapped:true,junction:40-i,shift}}));
  return review480(new Blob([rows.join("\n")]),row=>lamp(row.shift));
 };
 assert.equal((await trial([0,1,2])).runs.red,1);
 assert.equal((await trial([0,1,30])).runs,undefined);
});
test("a featureless direction board does not qualify for character review",()=>{
 const p=new Uint8ClampedArray(320*100*4),d={};
 for(let y=20;y<60;y++)for(let x=80;x<200;x++) p.set([18,110,70,255],4*(y*320+x));
 for(const x of [90,113,136,159])for(let i=0;i<6;i++)for(let j=0;j<15;j++)
   p.set([227,221,226,255],4*((30+j)*320+x+i));
 assert.equal(sign480(p,320,100,d).board,true);assert.ok(d.strokes);
});
test("brief flicker and irregular amber pulses cannot count as a turn candidate",()=>{
 const flash=times=>times.reduce((p,t,i)=>pulse480(p,{pair:0,flash:i%2===0?-1:0},t,"a"),null).blinkCandidate;
 assert.equal(flash([0,250,500,750,1000]),-1);
 assert.equal(flash([0,90,180,270,360]),0);
 assert.equal(flash([0,200,400,890,1380]),0);
});
