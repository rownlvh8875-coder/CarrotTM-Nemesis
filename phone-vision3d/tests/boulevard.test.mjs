import test from "node:test";
import assert from "node:assert/strict";
import {cityShift,cityYaw,lapLength as L} from "../www/assets/demo-corners.mjs";
import {fork,cityGuide,boulevardCars,tangent} from "../www/assets/demo-boulevard.mjs";

test("left only, through and shared through/right lanes diverge on the same approach",()=>{
  const p={xf:0,yl:0,th:0};
  assert.deepEqual(cityGuide(180),{position:1,arrows:[["left"],["through"],["through","right"]]});
  assert.equal(cityGuide(290).position,3);
  assert.equal(cityGuide(465),null);
  assert.equal(fork(p,45,1,true).th,0);
  assert.equal(fork(p,45,2,false).yl,-7);
  assert.equal(fork(p,45,2,true).th,-Math.PI/2);
  let prev=fork(p,0,2,true);
  for(let d=.05;d<70;d+=.05){
    const a=fork(p,d,2,true);
    assert.ok(Math.abs(Math.hypot(a.xf-prev.xf,a.yl-prev.yl)-.05)<1e-6);
    prev=a;
  }
});
test("the car shifts two lanes between turns, keeping the road still",()=>{
  let y=0;
  for(let i=0;i<3900;i++){
    const s=244+.01*(i+.5);
    const a=cityYaw(L+s);
    y+=Math.sin(a)*.01;
    assert.ok(Math.abs(y+cityShift(s+.005)+3.5)<.00001);
    assert.ok(Math.abs(cityYaw(L+s,true))<.032);
  }
  assert.ok(Math.abs(y+7)<1e-6);
  assert.equal(cityYaw(260),0);
  assert.equal(cityYaw(2*L+260),0);
});
test("two-way street includes front-facing cars, red-phase queues and independent exits",()=>{
  const at=(xf,yl=0,th=0)=>({xf,yl,th});
  const frame=(s,elapsed=0)=>boulevardCars({ego:{s,v:7},crossing:{elapsed},
    agents:[{id:1,d:-3.5,s:244,v:8},{id:2,d:3.5,s:244,v:8},{id:3,d:3.5,s:228,v:7}]},0,(x,d,a)=>at(x-s,d,a),[]);
  const first=frame(159);
  assert.ok(first.some(c=>c.oncoming&&c.vAbs<0&&Math.cos(c.streetYaw)<-.99));
  assert.ok(first.some(c=>c.oncoming&&c.vAbs===0));
  assert.deepEqual(first.filter(c=>c.id.startsWith("in")).map(c=>c.streetYaw),[0,0,-Math.PI/2]);
  const before=frame(283), after=frame(283,8);
  const get=(cars,id)=>cars.find(c=>c.id===id);
  assert.ok(get(before,"across0").xf>get(after,"across0").xf);
  assert.equal(get(after,"straight0").vAbs,0);
  assert.equal(get(frame(323,10),"straight0").streetYaw,0);
  const p=tangent({xf:0,yl:0,th:Math.PI/2},4,1,Math.PI);
  assert.ok(Math.abs(p.xf+1)<1e-6 && p.yl===4);
});
