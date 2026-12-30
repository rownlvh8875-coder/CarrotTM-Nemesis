import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion,cropBudget} from "../www/assets/camera-fusion.mjs";
import {refineSparse,rejectSparse} from "../www/assets/sparse-body.mjs";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
import {VehicleCamera} from "../www/assets/vehicle-camera.mjs";

const car={id:15,xf:9,yl:0};
const roof={id:2,score:.75,x:217,r:319,y:124,b:202,type:"suv",shape:true,
  appearance:[.08,.5,.39,.03]};
const tick=(f,at,b=roof,c=car)=>f.observe([c],[{...b}],526,330,at,at+300);

test("two corroborated views at 2 Hz resolve a disputed large body",()=>{
  const f=new CameraFusion();
  tick(f,0);
  assert.equal(f.history.value(15,300),null);
  tick(f,500);
  assert.equal(f.history.value(15,800),"van");
  f.clear();
  tick(f,0); tick(f,500,{...roof,shape:false});
  assert.equal(f.history.value(15,800),null);
});
test("a short, narrow vehicle and an edge crop cannot be promoted by the wide-body check",()=>{
  for(const b of [{...roof,x:234,r:302,y:148},{...roof,x:0,r:98}]){
    const f=new CameraFusion();
    const c=b.x>0?car:{...car,yl:5.64};
    for(const t of [0,500,1000,1500])tick(f,t,b,c);
    assert.notEqual(f.history.value(15,1800),"van");
  }
});
test("no duplicate, unmatched, stale or cross-identity sparse confirmation",()=>{
  for(const [t,c] of [[0,car],[90,car],[500,{...car,id:7}],[1100,car]]){
    const f=new CameraFusion();
    tick(f,0);
    tick(f,t,roof,c);
    assert.equal(f.history.value(c.id,t+300),null);
  }
  const f=new CameraFusion();
  tick(f,0);
  f.observe([car],[roof],526,330,500,1201);
  assert.equal(f.history.value(15,1201),null);
});
test("a missed camera match breaks a two-view promotion",()=>{
  const f=new CameraFusion();
  tick(f,0);
  f.observe([car],[],526,330,250,550);
  tick(f,500);
  assert.notEqual(f.history.value(15,800),"van");
  tick(f,1000);
  assert.equal(f.history.value(15,1300),"van");
});
test("two silhouettes alone cannot qualify a promotion without independent visual support",()=>{
  const main=[.04,.26,.61,.09,-2], other=[.04,.5,.35,.11];
  const frame=(aux,overrides={})=>{
    const b={...roof,shape:undefined,attrs:[.04,0,.55,0,0],...overrides};
    refineSparse(b,526,78,1,[.05,.05,.5,.01,.3,-2],main,aux,null,null);
    return b;
  };
  assert.equal(frame(other).shape,true);
  assert.equal(frame(null).shape,undefined);
  assert.equal(frame(other,{score:.46}).shape,undefined);
  assert.equal(frame(other,{x:0}).shape,undefined);
  assert.equal(frame(other,{id:7}).shape,undefined);
  assert.equal(frame(other,{attrs:[]}).shape,undefined);
});
test("new readouts require agreement and cannot change a single-frame label",()=>{
  const body=[.08,.58,.30,.04],v=[.03,.07,.88,.02,-4];
  for(const [a,b,change] of [[v,v,true],[v,null,false],[[NaN,1,0,0],v,false],[v,[...body,-4],false]]){
    const box={...roof,shape:undefined,appearance:body};
    refineSparse(box,526,63,1,[],[...body,-1],body,a,b);
    assert.equal(box.appearance[2]>body[2],change);
    assert.equal(box.type,"suv");
  }
});
test("the closest radar return is immediate, a still-visible pair needs a stable farther accent",()=>{
  const tr=new TrafficTracker();
  function update(t,far){
    tr.ingest([8,16].map((xf,i)=>({xf,id:'live'+i,lead:i===Number(far)?1:2,
       yl:-.45*i,radar:true,vision:i===1 || !far,vRel:0,vLead:12,prob:.94})),t,12,()=>0);
    const cars=tr.sample(t,()=>0);
    return cars.find(c=>c.lead===1);
  }
  for(let t=0;t<=1800;t+=50)update(t,true);
  const near=update(1850,false);
  assert.equal(near.xf,8);
  assert.equal(near.handoff,false);
  for(let t=1900;t<=2250;t+=50){
    const a=update(t,true);
    assert.equal(a.xf,16);
    assert.equal(a.handoff,true);
  }
  assert.equal(update(2300,false).handoff,false);
  for(let t=2350;t<=2800;t+=50)update(t,true);
  assert.equal(update(2850,true).handoff,false);
});
test("a late stream backs off in place without voting or rebuilding the connection",()=>{
  assert.equal(cropBudget(4,530,0),2);
  const statuses=[];
  let cleared=0,observed=0;
  const host={stale:0,fastFrames:0,cropLimit:4,nextFrame:0,
    fusion:{clear(){cleared++},observe(){observed++;return[]}},
    setStatus(v){statuses.push(v)}};
  for(const delay of [900,930,960,980]){
    host.pending={at:performance.now()-delay,cars:[],width:526,height:330};
    VehicleCamera.prototype.receive.call(host,{boxes:[],elapsed:delay});
  }
  assert.equal(host.baseOnly,true);
  assert.equal(host.cropLimit,1);
  assert.ok(cleared>=1 && host.nextFrame>performance.now());
  assert.equal(observed,0);
  for(let j=0;j<3;j++) {
    host.pending={at:performance.now()-310,cars:[],width:526,height:330};
    VehicleCamera.prototype.receive.call(host,{boxes:[],elapsed:310});
  }
  assert.equal(observed,3);
  assert.equal(host.baseOnly,false);
  assert.ok(statuses.at(-1).includes("영상 수신"));
});

test("independent rejections are only valid for weak vehicle proposals",()=>{
  const car={score:.51,id:2};
  const v=[0,0,0,0,.64];
  assert.equal(rejectSparse(car,.4,v,v),true);
  assert.equal(rejectSparse({...car,score:.8},.4,v,v),false);
  assert.equal(rejectSparse(car,.4,v,null),false);
  assert.equal(rejectSparse(car,.4,v,[0,0,0,0,-.5]),false);
  assert.equal(rejectSparse(car,4,v,v),false);
  assert.equal(rejectSparse({...car,id:3},.4,v,v),false);
});
