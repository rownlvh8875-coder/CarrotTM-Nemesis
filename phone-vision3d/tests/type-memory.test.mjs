import test from "node:test";
import assert from "node:assert/strict";
import {TypeMemory,sizeScores} from "../www/assets/type-memory.mjs";
import {trimReflections} from "../www/assets/wet-road.mjs";
import {lookScores} from "../www/assets/crop-review.mjs";

const W=526,H=330;
/** A box for a vehicle at xf metres whose roof stands `roof` metres above the horizon line. */
function seen(xf,roof,wide=1.95,below=1.55) {
  const s=W*.77/(xf+1.5), mid=W*.51;
  return {id:2,score:.8,x:Math.round(mid-wide*s/2),r:Math.round(mid+wide*s/2),
    y:Math.round(H*.445-roof*s),b:Math.round(H*.445+below*s)};
}
const flat=[.2,.2,.2,.2,.2], order=["bus","car","suv","truck","van"];
const best=s=>order[s.indexOf(Math.max(...s))];

test("the roof height tells a saloon, an SUV, a van and a bus apart", () => {
  for (const xf of [4,7,11]) {
    assert.equal(best(sizeScores(seen(xf,.1),xf,W,H)),"car");
    assert.equal(best(sizeScores(seen(xf,.35),xf,W,H)),"suv");
    assert.equal(best(sizeScores(seen(xf,.66),xf,W,H)),"van");
  }
  assert.equal(best(sizeScores(seen(9,2.9,2.8),9,W,H)),"bus");
});

test("a narrow box-shaped city car is not an SUV", () => {
  assert.equal(best(sizeScores(seen(4,.44,1.76),4,W,H)),"car");
});

test("no size without a usable distance or a whole box", () => {
  assert.equal(sizeScores(seen(7,.1),undefined,W,H),null);
  assert.equal(sizeScores(seen(7,.1),30,W,H),null);
  assert.equal(sizeScores({...seen(7,.1),y:0},7,W,H),null);
});

test("a name needs several views, then lasts while the track does", () => {
  const m=new TypeMemory(), box={...seen(6,.35),look:[0,.3,.6,0,.1]};
  m.add(1,box,W,0);
  assert.equal(m.value(1,0),null);
  for (let t=250;t<=1000;t+=250) m.add(1,box,W,t);
  assert.equal(m.value(1,1000),"suv");
  assert.equal(m.value(1,9000),"suv");
  assert.equal(m.value(1,14000),null);
  m.forget(1);
  assert.equal(m.value(1,1000),null);
});

test("one odd view does not change the name, steady new evidence does", () => {
  const m=new TypeMemory(), suv={...seen(6,.35),look:[0,.2,.8,0,0]}, car={...seen(6,.1),look:[0,.9,.1,0,0]};
  let t=0;
  for (;t<2000;t+=250) m.add(1,suv,W,t);
  m.add(1,car,W,t);
  assert.equal(m.value(1,t),"suv");
  for (t+=250;t<12000;t+=250) m.add(1,car,W,t);
  assert.equal(m.value(1,t-250),"car");
});

test("a target the camera mostly cannot find gets no name", () => {
  const m=new TypeMemory(), box={...seen(6,.66),look:[0,0,.1,0,.9]};
  for (let i=0;i<20;i++) i%4===0 ? m.add(1,box,W,i*250) : m.miss(1,i*250);
  assert.equal(m.value(1,4750),null);
});

test("views cut off by the picture edge, or without scores, do not count", () => {
  const m=new TypeMemory();
  for (let t=0;t<3000;t+=250) {
    m.add(1,{...seen(6,.35),x:2,look:flat},W,t);
    m.add(2,{...seen(6,.35)},W,t);
    m.add(3,{...seen(6,.35),look:[NaN,0,0,0,0]},W,t);
  }
  for (const id of [1,2,3]) assert.equal(m.value(id,3000),null);
});

test("a reflection on a wet road is cut off at the tyres", () => {
  const car={id:1,xf:4.9,yl:0}, wet=seen(4.9,.15,1.9,2.1), dry=seen(4.9,.15);
  trimReflections([wet],[car],W,H);
  assert.ok(Math.abs(wet.b-dry.b)<=1);
});

test("dry boxes, other places, wrong widths and motorcycles stay as they are", () => {
  const car={id:1,xf:6,yl:0};
  const aside=seen(6,.15,1.9,2.2); aside.x+=150; aside.r+=150;
  for (const box of [seen(6,.15),seen(6,.15,1.95,1.68),aside,seen(6,.15,4,2.2),{...seen(6,.15,1.9,2.2),id:3}]) {
    const before={...box};
    trimReflections([box],[car],W,H);
    assert.deepEqual(box,before);
  }
  const box=seen(6,.15,1.9,2.2), before={...box};
  trimReflections([box],undefined,W,H);
  trimReflections([box],[{...car,weak:true}],W,H);
  trimReflections([box],[car,{id:2,xf:6.2,yl:.1}],W,H); // two targets, no telling which
  assert.deepEqual(box,before);
});

test("picture scores reject broken model output", () => {
  const box=seen(6,.3);
  assert.equal(lookScores(box,W,H,undefined,undefined),null);
  assert.equal(lookScores(box,W,H,[1,2,3,4,NaN],new Array(35).fill(0)),null);
  assert.deepEqual(lookScores(box,W,H,[1,2,3,4,5],new Array(35).fill(0)),[1,2,3,4,5]);
});
