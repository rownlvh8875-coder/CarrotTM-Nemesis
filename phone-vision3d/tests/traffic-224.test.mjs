import test from "node:test";
import assert from "node:assert/strict";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
import {CameraFusion,frameTime,matchCamera,cropBudget} from "../www/assets/camera-fusion.mjs";
import {acceptDetection,presenceScore,stablePreview,radarOnly} from "../www/assets/detector-rules.mjs";

const box={id:2,x:228,r:308,y:138,b:204,score:.83,type:"car"};
const lead=(xf,vision=false)=>({id:vision?null:"r1",xf,yl:0,lead:1,radar:!vision,vision:true,
  source:vision?"vision":"fusion",prob:.99,vRel:0,vLead:9});
const tick=(t,at,point)=>{
  t.ingest([point],at,9);
  return t.sample(at);
};
function cruise() {
  const t=new TrafficTracker();
  for (let at=0;at<=1000;at+=50) tick(t,at,lead(30));
  return t;
}
const vehicle=(at,x=8.5)=>({id:"v1",lead:1,xf:x,yl:0,opacity:1,
  observation:{xf:x,yl:0,at,last:at,vx:0,vy:0,radar:true,vision:true}});
const side=(at)=>({id:"v2",xf:11,yl:4,opacity:1,lead:0,
  observation:{xf:11,yl:4,at,last:at,vx:0,vy:0,radar:true,raw:true,vision:false}});

test("an isolated conflicting range stays visible without briefly drawing a displaced body",()=>{
  const t=cruise(), original=t.sample(1000)[0].id;
  for(const at of [1050,1100]){
    const p=tick(t,at,lead(21,true)).find(o=>o.lead===1);
    assert.equal(p.xf,21);
    assert.equal(p.rangeOnly,true);
  }
  const back=tick(t,1150,lead(30));
  assert.equal(back.find(p=>p.lead===1).id,original);
  assert.ok(!back.some(c=>!c.rangeOnly && c.xf<28));
});

test("persistent vision handoff confirms, closer measured lead is immediate",()=>{
  const t=cruise();
  for(let at=1050;at<=1200;at+=50)tick(t,at,lead(19,true));
  assert.equal(t.sample(1200).find(c=>c.lead===1).rangeOnly,false);
  const near=tick(t,1250,lead(7)).find(c=>c.lead===1);
  assert.equal(near.xf,7);
  assert.equal(near.rangeOnly,false);
  t.reset();
  assert.equal(tick(t,10,lead(40,true))[0].rangeOnly,false);
});

test("a fresh motion burst cannot inherit the observation time of a stationary reflector",()=>{
  const t=new TrafficTracker(),point={...lead(24),lead:0,vision:false,source:"radar",yl:3,vLead:0,prob:.03};
  for(let at=0;at<1000;at+=50) tick(t,at,point);
  for(let at=1000;at<1250;at+=50)
    assert.equal(tick(t,at,{...point,vLead:2}).length,0);
  assert.equal(tick(t,1300,{...point,vLead:2}).length,1);
});

test("direction of the body does not flip on one implausible speed",()=>{
  const t=cruise();
  assert.equal(tick(t,1050,{...lead(30),vLead:-6})[0].oncoming,false);
  assert.equal(tick(t,1100,lead(30))[0].oncoming,false);
});

test("camera clock prefers capture time and ignores foreign clocks",()=>{
  assert.equal(frameTime(600,{captureTime:545,receiveTime:580}),545);
  assert.equal(frameTime(600,{captureTime:999999,receiveTime:580}),580);
  assert.equal(frameTime(600,{}),600);
});

test("interpolates only the same radar identity and rejects stale or future input",()=>{
  const f=new CameraFusion(),a=vehicle(100,10),b=vehicle(200,14);
  f.remember([a],100);f.remember([b],200);
  assert.equal(f.targets(150,[b])[0].xf,12);
  assert.equal(f.targets(99,[b]).length,0);
  assert.equal(f.targets(400,[b]).length,0);
  assert.equal(f.targets(150,[{...b,id:"other"}]).length,0);
  f.clear();
  assert.equal(f.targets(200,[b]).length,0);
});

test("weak or untyped boxes only provide presence, one-to-one and never a new car",()=>{
  const cand={...box,score:.36,type:null};
  assert.equal(matchCamera([], [cand],526,330).length,0);
  const radar=[vehicle(0)];
  assert.equal(matchCamera(radar,[cand],526,330)[0].type,null);
  assert.deepEqual(matchCamera([...radar,{...radar[0],id:3}],[cand],526,330),[]);
  const f=new CameraFusion();
  for(const at of [0,300,600,900])f.observe(radar,[cand],526,330,at,at+100);
  assert.equal(f.history.value("v1",1100),null);
});

test("visual misses require a good reference, fresh separate frames and an exposed weak side target",()=>{
  const f=new CameraFusion();
  const pairs=[{id:"v1",xf:8.5,yl:0},{id:"v2",xf:11,yl:4,weak:true}];
  for(let at of [0,300,600])f.observe(pairs,[],526,330,at,at+50);
  assert.equal(f.evidence.get("v2").miss,0);
  f.observe(pairs,[box],526,330,900,1000);
  f.observe(pairs,[box],526,330,900,1200);
  f.observe(pairs,[box],526,330,1000,1800);
  assert.equal(f.evidence.get("v2").miss,1);
  for(let at of [1200,1500])f.observe(pairs,[box],526,330,at,at+50);
  for(let at of [1600,1700,1800])f.apply([side(at)],at);
  const c=side(1900);f.apply([c],1900);
  assert.ok(c.opacity<.3);
  assert.equal(c.xf,11);assert.equal(c.yl,4);
  const primary={...side(2000),lead:1};f.apply([primary],2000);
  assert.equal(primary.opacity,1);
  f.observe(pairs,[box,{...box,x:107,r:169,b:192}],526,330,2100,2160);
  const again=side(2200);f.apply([again],2200);
  assert.equal(again.opacity,1);
});

test("new detector logits map to the right stride and default to baseline on bad input",()=>{
  const p=new Float32Array(3549),w=new Float32Array(33);
  for(let level=0;level<3;level++) w[level*11+10]=(level+1)*2;
  for(const [i,l] of [[0,0],[2703,0],[2704,1],[3379,1],[3380,2],[3548,2]])
    assert.ok(Math.abs(presenceScore(box,526,330,i,p,w)-(l+1)*.8)<1e-5);
  assert.equal(acceptDetection({...box,score:.31},NaN,526,330),false);
  assert.equal(acceptDetection({...box,score:.38},2.1,526,330),true);
  assert.equal(acceptDetection({...box,score:.5},-2,526,330),false);
  assert.equal(acceptDetection({...box,score:.5},NaN,526,330),true);
  assert.equal(acceptDetection({...box,id:3,score:.6},-2,526,330),true);
  const sliver={...box,x:0,r:86,y:80,b:285,score:.6};
  assert.equal(acceptDetection(sliver,3,526,330),true);
  assert.equal(radarOnly(sliver,526),true);
  assert.equal(radarOnly(box,526),false);
});

test("latency cuts classification work and restores it only after sustained recovery",()=>{
  assert.equal(cropBudget(4,750,0),2);
  assert.equal(cropBudget(2,680,0),1);
  assert.equal(cropBudget(1,880,0),1);
  assert.equal(cropBudget(1,310,4),1);
  assert.equal(cropBudget(1,310,5),2);
  assert.equal(cropBudget(2,350,5),4);
});

test("saved video omits a lone weak label and does not synthesize a missing box",()=>{
  const low={...box,score:.57};
  assert.deepEqual(stablePreview([low],[]),[]);
  assert.deepEqual(stablePreview([low],[box]),[low]);
  assert.deepEqual(stablePreview([],[box]),[]);
  assert.deepEqual(stablePreview([box],[]),[box]);
});
