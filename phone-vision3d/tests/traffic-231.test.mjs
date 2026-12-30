import assert from "node:assert/strict";
import test from "node:test";
import { TrafficTracker } from "../www/assets/traffic-tracker.mjs";
import { CameraFusion } from "../www/assets/camera-fusion.mjs";
import { recheck } from "../www/assets/track-scores.mjs";

function step(tr, ms, ...cars) {
  tr.ingest(cars, ms, 0, () => 0);
  return tr.sample(ms, () => 0);
}
const post = {id:"slot", xf:40, yl:0, vRel:0, vLead:0, radar:true, source:"radar", lead:0};
function marker(xf=40) {
  const tr = new TrafficTracker();
  for (let t=0; t<=1000; t+=50) step(tr, t, {...post,xf});
  return tr;
}

test("one radar packet cannot turn an established distant post into a full car", () => {
  const tr = marker();
  const primary = {...post,lead:1};
  for (const t of [1050,1200]) {
    const [car] = step(tr,t,primary);
    assert.equal(car.xf,40);
    assert.equal(car.lead,1);
    assert.equal(car.rangeOnly,true);
    assert.equal(car.bodyBlend,0);
    assert.ok(car.leadBlend>0);
    assert.ok(step(tr,t+50,post).every(c=>c.marker));
  }
  assert.ok(step(tr,1300,primary)[0].rangeOnly);
  assert.ok(step(tr,1350,primary)[0].rangeOnly);
  assert.equal(step(tr,1400,primary)[0].rangeOnly,false);
});

test("close, moving, vision-backed and new returns retain immediate priority", () => {
  for (const x of [{xf:12},{vision:true},{vLead:3},{prob:.85}]) {
    const [v] = step(marker(x.xf),1050,{...post,...x,lead:1});
    assert.equal(v.rangeOnly,false);
  }
  assert.equal(step(new TrafficTracker(),0,{...post,lead:1})[0].rangeOnly,false);
  const tr = marker();
  step(tr,1050,{...post,lead:1});
  assert.equal(step(tr,1100,{...post,lead:1,vision:true})[0].rangeOnly,false);
});

test("a confirmed handoff ramps the highlight independently from the live distance", () => {
  const tr = new TrafficTracker();
  const a = {...post,lead:1,vision:true,xf:21,vLead:9};
  const b = {...a,id:"other",xf:44,lead:0};
  for(let t=0;t<=1300;t+=50) step(tr,t,a,b);
  let last;
  for(let t=1350;t<=2200;t+=50) {
    const car = step(tr,t,{...a,lead:0},{...b,lead:1}).find(c=>c.lead===1);
    assert.equal(car.xf,44);
    if (car.handoff) assert.equal(car.bodyBlend,0);
    if (last?.handoff && !car.handoff) {
      assert.ok(car.leadBlend>.95);
      assert.equal(car.bodyBlend,.3);
    }
    last=car;
  }
  assert.equal(last.bodyBlend,1);
});

test("a dark disputed crop can withhold a car label without dropping the box", () => {
  function label(light, prior, aux) {
    const b={x:120,r:202,y:135,b:195,id:2,score:.62,type:"car",attrs:[prior,0,0,0,0,.92,0,0,0]};
    recheck(b,526,2,light,[0,.60,.29,0,.11,0],[.4,.3,.2,.1,0],aux,[.25,.44,.2,.11,0],aux);
    assert.deepEqual([b.x,b.r,b.y,b.b,b.score],[120,202,135,195,.62]);
    return b.type;
  }
  const disputed=[.22,.46,.2,.12];
  assert.equal(label(20,.04,disputed),null);
  assert.equal(label(50,.04,disputed),"car");
  assert.equal(label(20,.65,disputed),"car");
  assert.equal(label(20,.04,[.6,.23,.1,.07]),"car");
  assert.equal(label(20,.04,null),"car");
});

test("renew a live van only across one unclassified but continuously matched view", () => {
  const car={id:10,xf:9,yl:0};
  const strong={x:226,y:136,r:310,b:201,id:2,score:.82,
    appearance:[.14,.43,.39,.04],type:"suv",bodyReview:[.06,.16,.78]};
  const weak={...strong,bodyReview:[.10,.34,.56]};
  const bare={...strong,bodyReview:null,appearance:null,score:.47};
  const run=(middle,tail=weak,target=car)=>{
    const f=new CameraFusion();
    for(const [t,b] of [[0,strong],[500,strong],[1000,weak],[1500,middle],[2000,tail]]) {
      f.observe([t===2000 ? target : car],b?[{...b}]:[],526,330,t,t+300);
      if (t===500) assert.equal(f.history.value(car.id,t+300),"van");
    }
    return f.history.value(target.id,2300);
  };
  assert.equal(run(bare),"van");
  assert.notEqual(run(null),"van");
  assert.notEqual(run(bare,weak,{...car,id:11}),"van");
  assert.notEqual(run(bare,{...weak,bodyReview:[.14,.75,.11]}),"van");
  assert.notEqual(run(bare,{...weak,x:243,r:293}),"van");
});
