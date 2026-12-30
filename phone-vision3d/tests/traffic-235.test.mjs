import test from "node:test";
import assert from "node:assert/strict";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";

import {detectorHeight,detectionLevels} from "../www/assets/detector-layout.mjs";
import {presenceScore} from "../www/assets/detector-rules.mjs";
import {cameraSchedule,thermalWindow} from "../www/assets/camera-schedule.mjs";
import {uncertainNightCar} from "../www/assets/vehicle-types.mjs";
import {departingVan} from "../www/assets/carrier-continuity.mjs";
import {rearDecision} from "../www/assets/rear-pair.mjs";

const optical={id:null,lead:1,xf:22,yl:0,radar:false,vision:true,source:"vision",vLead:8,vRel:0,prob:.90};
function draw(tr,t,...cars) {
  tr.ingest(cars,t,8,()=>0);
  return tr.sample(t,()=>0).find(c=>c.lead===1);
}

test("a single distant camera return carries a range but never confirms from the display clock",()=>{
  const tr=new TrafficTracker();
  draw(tr,-50);
  const c=draw(tr,0,optical);
  assert.equal(c.xf,22);
  assert.equal(c.rangeOnly,true);
  assert.equal(draw(tr,0,optical).rangeOnly,true);
  assert.equal(draw(tr,100).rangeOnly,true);
  assert.equal(draw(tr,150).rangeOnly,true);
});

test("persistent camera proposals settle at sensor times and a gap starts again",()=>{
  const tr=new TrafficTracker();
  draw(tr,-50);
  const point={...optical,xf:75};
  assert.equal(draw(tr,0,point).rangeOnly,true);
  assert.equal(draw(tr,50,point).rangeOnly,true);
  assert.equal(draw(tr,100,point).rangeOnly,false);
  assert.equal(draw(tr,900,point).rangeOnly,true);
  const next=new TrafficTracker();
  draw(next,-50);
  assert.equal(draw(next,0,optical).rangeOnly,true);
  assert.equal(draw(next,50,optical).rangeOnly,false);
});

test("a new measured radar lead and close optical ranges are not delayed",()=>{
  const tr=new TrafficTracker();
  const radar={...optical,id:"r3",radar:true,source:"fusion"};
  draw(tr,-50);
  assert.equal(draw(tr,0,radar).rangeOnly,false);
  const close=new TrafficTracker();
  draw(close,-50);
  assert.equal(draw(close,0,{...optical,xf:9}).rangeOnly,false);
  const pair=new TrafficTracker();
  draw(pair,-50);
  assert.equal(draw(pair,0,optical).rangeOnly,true);
  assert.equal(draw(pair,30,radar).rangeOnly,false);
});

test("narrower padding needs daylight and every projected vehicle outside close range",()=>{
  const far=[{xf:20}];
  assert.equal(detectorHeight(526,330,78,far),320);
  assert.equal(detectorHeight(640,360,60,far),320);
  for (const args of [[526,330,59,far],[526,330,99,[...far,{xf:4.99}]],
      [526,330,99,[]],[526,330,99],[480,400,95,far],[526,330,95,[{}]]]) {
    assert.equal(detectorHeight(...args),416);
  }
});

test("all detector strides use their own offsets on both tensor heights",()=>{
  const box={id:2,x:190,r:256,y:120,b:206};
  const weights=new Float32Array(33);
  for(let i=0;i<3;i++) weights[11*i+10]=i+1;
  for(const [rows,total] of [[320,2730],[416,3549]]) {
    const features=new Float32Array(total).fill(2);
    let next=0;
    for(const [i,{offset,columns,lines}] of detectionLevels(rows).entries()) {
      assert.equal(offset,next);
      next+=columns*lines;
      for(const anchor of [offset,next-1]) {
        const actual=presenceScore(box,526,330,anchor,features,weights,rows);
        assert.ok(Math.abs(actual-(2+.33*(i+1)))<1e-6);
      }
    }
    assert.equal(next,total);
    assert.ok(Number.isNaN(presenceScore(box,526,330,0,features,weights,rows===320?416:320)));
  }
  assert.throws(()=>detectionLevels(330),RangeError);
});

test("sustained warmth lowers duty cycle and brief cool reports do not cause bursts",()=>{
  let window=thermalWindow(null,true,1000);
  window=thermalWindow(window,true,6100);
  assert.equal(window.since,1000);
  assert.deepEqual(cameraSchedule(4,true,250,true),{budget:2,interval:600,rest:213});
  assert.deepEqual(cameraSchedule(4,true,360,true),{budget:1,interval:600,rest:306});
  assert.equal(cameraSchedule(4,true,600,true).rest,390);
  assert.equal(thermalWindow(window,false,14099),window);
  assert.equal(thermalWindow(window,false,14100),null);
  assert.equal(thermalWindow(window,false,10),null);
  assert.equal(thermalWindow(window,true,15000).since,15000);
  assert.equal(cameraSchedule(4,false,250,true).interval,250);
});

function body(xf,w,h,extra) {
  const s=.77*526/(xf+1.5), bottom=330*.445+1.40*s;
  return {id:2,x:263-w*s/2,r:263+w*s/2,y:bottom-h*s,b:bottom,score:.86,...extra};
}

const van={appearance:[.08,.08,.82,.02],bodyReview:[.04,.06,.90],
  rear:{scores:[.03,.12,.83,.02]}};
function leave(e,at,xf,props,live=true) {
  const box=body(xf,2.13,1.9,props);
  return departingVan(e,{xf},{box,cost:.2},526,at,live);
}

test("two strong close views can renew only the same live departing van",()=>{
  const e={streak:4};
  assert.equal(leave(e,0,3,van),false);
  assert.equal(leave(e,500,3.1,van),false);
  assert.equal(leave(e,1000,3.2,{id:7}),false);
  assert.equal(leave(e,1500,4.1,{id:7}),true);
  assert.equal(leave(e,2000,5,{id:5},false),false);
  assert.equal(leave(e,2500,6,{id:7}),false);
});

test("gaps, bridges, an approaching car and strong SUV evidence clear departure history",()=>{
  for(const stop of [
    e=>leave(e,1500,5,{id:7}),
    e=>leave(e,1000,2.5,{id:7}),
    e=>leave(e,1000,12,{id:7}),
    e=>departingVan(e,{xf:6},{bridge:true,box:body(6,2.1,1.9,van)},526,1000,true),
    e=>leave(e,1000,5,{bodyReview:[.04,.93,.03],rear:{scores:[.03,.93,.02,.02]}}),
  ]) {
    const e={streak:4};
    leave(e,0,3,van);leave(e,500,3.2,van);
    assert.equal(stop(e),false);
    assert.equal(e.departure,null);
  }
});

test("steady retreat cannot keep an old type alive without new strong evidence",()=>{
  const e={streak:4};
  leave(e,0,3,van);leave(e,500,3,van);
  for(let i=1;i<=16;i++) assert.equal(leave(e,500+i*500,3+i*.65,{id:7}),true);
  assert.equal(leave(e,9000,14,{id:7}),false);
  assert.equal(e.departure,null);
});

test("three aligned light bars need two stronger views, not just bright pixels",()=>{
  const target={xf:12};
  const strong={lamp:true,wrap:true,pickup:true,scores:[.24,.20,.54,.02]};
  const weak={...strong,scores:[.43,.32,.23,.02]};
  function run(...views) {
    const e={streak:3};
    return views.map((rear,i)=>rearDecision(e,target,
      {cost:.2,box:body(12,2.03,1.2,{rear})},526,i*500));
  }
  assert.deepEqual(run(strong,weak,strong),[null,null,"van"]);
  assert.deepEqual(run(weak,weak,strong),[null,null,null]);
  assert.deepEqual(run(strong,{...weak,wrap:false},strong),[null,null,null]);
});

test("an uncertain dark sliver cannot force a passenger car label",()=>{
  const b={type:"car",id:2,score:.57,generic:true,x:0,y:0,r:24,b:48};
  assert.equal(uncertainNightCar(b,20),true);
  assert.equal(uncertainNightCar({...b,r:48},20),false);
  assert.equal(uncertainNightCar(b,80),false);
  assert.equal(uncertainNightCar({...b,id:3},22),false);
  assert.equal(uncertainNightCar({...b,generic:false,rear:{lamp:true,scores:[.3,.2,.5,0]}},22),true);
});

test("an SUV can survive a partial roof only while its width and optical pairing agree",()=>{
  function sequence(finish) {
    const e={confirmed:"suv",streak:5};
    const full={appearance:[.2,.68,.1,.02],bodyReview:[.2,.78,.02],
      rear:{scores:[.11,.84,.02,.03]}};
    const partial={appearance:[.40,.47,.1,.03],bodyReview:[.48,.5,.02],
      rear:{scores:[.50,.42,.05,.03]}};
    const check=(box,at)=>rearDecision(e,{xf:7},{box,cost:.1},526,at);
    check(body(7,2,1.8,full),0);
    check(body(7,2,1.8,full),500);
    return finish(check,partial);
  }
  assert.equal(sequence((check,p)=>check(body(7,2,1.45,p),1000)),"suv");
  assert.equal(sequence((check,p)=>check(body(7,2.3,1.45,p),1000)),null);
  assert.equal(sequence((check,p)=>check(body(7,2,1.45,p),1800)),null);
});
