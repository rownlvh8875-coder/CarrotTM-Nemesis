import {targetsAtFrame} from '../www/assets/vehicle-types.mjs';
import {CameraFusion} from '../www/assets/camera-fusion.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
const eye=(x,prob=.85,options={})=>({id:null,lead:1,xf:x,yl:0,vRel:0,vLead:0,radar:false,vision:prob>=.5,prob,source:"vision",...options});
function show(tr,t,cars,ego=0){
  tr.ingest(cars,t,ego,()=>0);
  return tr.sample(t,()=>0);
}
function warm(x=8) {
 const tr=new TrafficTracker();
 for(let ms=0;ms<=1000;ms+=50) show(tr,ms,[eye(x)]);
 return tr;
}

test("a retiring optical body yields to its already visible replacement during a range handoff",()=>{
  const tr=warm(12);
  let t=1000, frame;
  for(const x of [17.5,17.6,17.7,15.8,14.3,13.8,15.1,12.9,16,17.6,19.4]){
    frame=show(tr,t+=50,[eye(x)]);
    assert.equal(frame.filter(c=>c.lead===1).length,1);
  }
  const lead=frame.find(c=>c.lead===1);
  assert.ok(lead.handoff && !lead.rangeOnly && lead.opacity>.5);
  assert.ok(lead.xf>16 && lead.xf<18);
  assert.equal(frame.filter(c=>!c.rangeOnly && c.opacity>.25).length,1);
});

function dip(opts={},ego=0) {
  const tr=warm();
  show(tr,1250,[eye(8.1,.56)],ego);
  const [car]=show(tr,1350,[eye(8.2,.58,opts)],ego);
  return {tr,car};
}

test("a confirmed stopped lead fades on a brief confidence dip, without confirming a new camera target",()=>{
  const {tr,car}=dip();
  assert.equal(car.rangeOnly,false);
  assert.ok(car.handoff && car.opacity>.35 && car.opacity<1);
  assert.equal(car.bodyBlend,0);
  assert.equal(car.rangeOpacity,1);
  assert.deepEqual(targetsAtFrame([car]),[]);
  const fusion=new CameraFusion();
  fusion.remember([car],1350);
  assert.deepEqual(fusion.targets(1350,[car]),[]);
  const [later]=tr.sample(1410);
  assert.ok(later.opacity<car.opacity);
  assert.equal(tr.sample(1490)[0].rangeOnly,true);
});

test("a stationary fade ends on a new high-confidence observation without changing the track",()=>{
  const {tr,car}=dip();
  const [back]=show(tr,1400,[eye(8.2)]);
  assert.equal(back.id,car.id);
  assert.ok(!back.handoff && !back.rangeOnly && back.opacity>.9);
  assert.equal(targetsAtFrame([back]).length,1);
});

test("a moving car, a different range or a weak non-vehicle signal cannot borrow the stopped body",()=>{
  for (const [opts,speed] of [[{},2],[{vLead:2},0],[{xf:11},0],[{yl:1.1},0],
      [{prob:.14,vision:false},0]]) {
    assert.equal(dip(opts,speed).car.rangeOnly,true);
  }
  const tr=warm();
  const [near]=show(tr,1350,[eye(4,.93,{id:'r2',radar:true,source:'fusion'})]);
  assert.ok(!near.handoff && !near.rangeOnly);
  assert.equal(near.xf,4);
});

test("a late camera frame from an unconfirmed fade cannot label the returning vehicle",()=>{
  const {tr,car}=dip();
  const fusion=new CameraFusion();
  fusion.remember([car],1350);
  const back=show(tr,1400,[eye(8.2)]);
  fusion.remember(back,1400);
  assert.deepEqual(fusion.targets(1350,back),[]);
  assert.equal(fusion.targets(1400,back).length,1);
});

function passingSide(t,overrides={}) {
  return eye(6.2-9.45*t/1000,0,{id:'r14',radar:true,lead:0,yl:-4.6,source:'radar',
    vLead:1.55,vRel:-9.45,...overrides});
}
test("a barely moving side return cannot finish appearing after measurements have stopped",()=>{
  const tr=new TrafficTracker();
  const visible=[];
  for(let t=0;t<=1100;t+=50) {
    const frame=show(tr,t,t<=400 ? [passingSide(t)] : [],11);
    if (frame.some(c=>!c.marker && c.opacity>.25)) visible.push(t);
  }
  assert.deepEqual(visible,[]);
});
test("supported side vehicles can pass and a newly closer radar range is immediate",()=>{
  for(const overrides of [{},{vision:true,prob:.91},{vLead:8,vRel:-3}]) {
    const tr=new TrafficTracker();
    let shown=false;
    for(let t=0;t<=750;t+=50) {
      const frame=show(tr,t,[passingSide(t,overrides)],11);
      if (frame.some(c=>!c.marker && c.opacity>.5)) shown=true;
    }
    assert.ok(shown);
  }
  const tr=new TrafficTracker();
  for(let t=0;t<=400;t+=50) show(tr,t,[passingSide(t)],11);
  const c=show(tr,450,[passingSide(450,{lead:1})],11).find(c=>c.lead===1);
  assert.ok(c && !c.rangeOnly && c.xf<4);
});

test("when a radar slot returns to an established lead, a nearby retired copy cannot linger",()=>{
  const tr=new TrafficTracker();
  const closer=eye(37,1,{id:'r35',yl:-1.48,lead:0,radar:true,source:'fusion',vLead:10});
  const optical=eye(40.5,.9,{vLead:10});
  for(let t=0;t<800;t+=50)show(tr,t,[closer],10);
  for(let t=800;t<=1000;t+=50)show(tr,t,[closer,optical],10);
  show(tr,1050,[{...optical,id:'r35',radar:true,source:'fusion'}],10);
  const frame=show(tr,1100,[{...closer,lead:1}],10);
  assert.equal(frame.find(c=>c.lead===1).xf,37);
  assert.equal(frame.filter(c=>c.sensorId==='r35' && !c.rangeOnly && c.opacity>=.25).length,1);
});

test("a past range-only proposal is not a valid match for a delayed camera frame",()=>{
  const fusion=new CameraFusion();
  const tr=new TrafficTracker();
  show(tr,0,[]);
  const first=show(tr,50,[eye(25)]);
  assert.equal(first[0].rangeOnly,true);
  fusion.remember(first,50);
  const confirmed=show(tr,100,[eye(25)]);
  assert.equal(confirmed[0].rangeOnly,false);
  fusion.remember(confirmed,100);
  assert.deepEqual(fusion.targets(50,confirmed),[]);
  assert.equal(fusion.targets(100,confirmed).length,1);
});

test("a reused radar slot far from its old car cannot erase it across lanes",()=>{
  const tr=new TrafficTracker();
  const side=eye(37,1,{id:"r35",yl:-3.6,lead:0,radar:true,source:"fusion",vLead:10});
  const other=eye(40.5,.9,{vLead:10});
  for(let t=0;t<=1000;t+=50)show(tr,t,[side,other],10);
  show(tr,1050,[{...other,id:'r35',radar:true,source:'fusion'}],10);
  const frame=show(tr,1100,[{...side,lead:1}],10);
  assert.equal(frame.filter(c=>!c.rangeOnly && c.opacity>=.25).length,2);
});

test("an older coasting side echo cannot mask a still measured radar vehicle",()=>{
  const tr=new TrafficTracker();
  const side=(id,y,at,created)=>({
    id,sensorId:id,created,lead:0,px:33,py:y,vx:1,opacity:1,bodyLimit:1,
    overlapUntil:0,everShown:true,measuredRadar:true,lastRx:at
  });
  const coasting=side("r5",4,770,0);
  const fresh=side("r6",2.7,990,200);
  const neighbour=side("r7",6.4,990,400);
  tr.suppressOverlaps([coasting,fresh,neighbour],1000);
  assert.ok(!fresh.noisy && fresh.bodyLimit===1);
  assert.equal(coasting.bodyLimit,0);
  assert.ok(!neighbour.noisy && neighbour.bodyLimit===1);
});
