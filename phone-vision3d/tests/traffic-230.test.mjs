import test from "node:test";
import assert from "node:assert/strict";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
import {projectCar,planTrails} from "../www/assets/traffic-plan.mjs";

const lane = () => 0;
const car = (id,xf,yl,lead,radar=true) => ({
  id,xf,yl,lead,radar,vRel:0,vLead:9,vision:lead===1,prob:lead===1 ? .91 : 0,
  source:radar ? lead===1 ? "fusion" : "radar" : "vision"
});
function step(tr,t,items,path=lane) {
  tr.ingest(items,t,9,path);
  return tr.sample(t,path);
}
const pair = near => [car("r34",21,.3,near?0:1),car("r35",11,2,near?1:0)];
function warm(vehicles=pair(false)) {
  const tr=new TrafficTracker();
  for(let i=0;i<=1400;i+=50) step(tr,i,vehicles);
  return tr;
}
const lead = cars => cars.find(c=>c.lead===1);

test("a lateral rank reversal preserves both bodies and the new range without flashing the accent",()=>{
  const tr=warm();
  const first=step(tr,1450,pair(false));
  for(let i=0; i<8; i++) {
    const near=i%2===0;
    const frame=step(tr,1500+50*i,pair(near));
    assert.deepEqual(frame.map(c=>c.id),first.map(c=>c.id));
    assert.ok(frame.every(c=>!c.rangeOnly && c.opacity>.9));
    assert.equal(lead(frame).xf,near?11:21);
    assert.equal(lead(frame).handoff,near);
  }
  assert.equal(lead(step(tr,1900,pair(true))).handoff,true);
  step(tr,1950,pair(true));
  assert.equal(lead(step(tr,2000,pair(true))).handoff,false);
});

test("a closer lead gains the accent immediately on the path, without a path or after the old measurement stops",()=>{
  const tr=warm();
  assert.equal(lead(step(tr,1450,pair(true))).handoff,true);
  assert.equal(lead(step(tr,1500,[pair(true)[1]])).handoff,false);
  for(const path of [()=>1.9,()=>null,null]) {
    const current=lead(step(warm(),1450,pair(true),path));
    assert.equal(current.handoff,false);
    assert.equal(current.rangeOnly,false);
    assert.equal(current.xf,11);
  }
});

test("successive far vision candidates cannot inherit each other's elapsed confirmation time",()=>{
  const tr=warm([car("r8",44,.4,1)]);
  const send=(t,x)=>lead(step(tr,t,[car("r8",44,.4,0),car(null,x,.7,1,false)]));
  for(let t=1450;t<=1850;t+=50)assert.equal(send(t,64).handoff,true);
  for(let t=1900;t<=2150;t+=50) {
    const c=send(t,77);
    assert.equal(c.handoff,true);
    assert.equal(c.xf,77);
  }
  assert.equal(send(2200,77).handoff,false);
});

test("an uncertain distance alone never donates opacity to a side body",()=>{
  const tr=new TrafficTracker();
  const range={...car(null,25,1.2,1,false),vision:false,prob:.4};
  for(let t=0;t<=950;t+=50)assert.equal(lead(step(tr,t,[range])).rangeOnly,true);
  const side=car("r5",25,1.2,0);
  for(let t=1000;t<1400;t+=50)assert.equal(step(tr,t,[side]).length,0);
  for(let t=1400;t<=1750;t+=50)step(tr,t,[side]);
  assert.equal(step(tr,1800,[side]).length,1);
});

test("a range without a body cannot make a real side vehicle disappear",()=>{
  const side=car("r1",18,1,0);
  const tr=warm([side]);
  const other={...car(null,21.9,.2,1,false),vision:false,prob:.33,vRel:6};
  for(let t=1450;t<=1750;t+=50) {
    const a=step(tr,t,[side,other]);
    assert.ok(a.some(c=>c.sensorId==="r1" && c.opacity>.9));
    assert.equal(lead(a).rangeOnly,true);
  }
});

test("plan trails expire with lost tracks, unconfirmed ranges, changed IDs, jumps or clock gaps",()=>{
  const point=(x,opts={})=>projectCar({id:"v1",xf:x,yl:.5,opacity:1,...opts},60);
  let h=new Map();
  for(let i=0;i<=15;i++)h=planTrails(h,[point(40-i)],i*125);
  assert.equal(h.get("v1").length,13);
  assert.equal(h.get("v1")[0].t,375);
  for(const p of [point(10),point(24,{yl:3})])
    assert.equal(planTrails(h,[p],2000).get("v1").length,1);
  for(const p of [point(24,{rangeOnly:true}),point(24,{handoff:true}),point(24,{observation:{lost:true}})])
    assert.equal(planTrails(h,[p],2000).size,0);
  assert.equal(planTrails(h,[],2000).size,0);
  assert.equal(planTrails(h,[point(24,{id:"v2"})],2000).get("v2").length,1);
  for (const t of [1500,1875,2250])
    assert.equal(planTrails(h,[point(24)],t).get("v1").length,1);
});
