import test from "node:test";
import assert from "node:assert/strict";
import {calibratedScores,calibrationFeatures,reviewBody} from "../www/assets/body-review.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {TypeHistory} from "../www/assets/vehicle-types.mjs";

const attrs=[0,.05,.73,0,.12,0,0,0,0];
const pp=[.01,.08,.21,.05,.65,-1];
const track=[.04,.17,.73,.06,-1];
const aux=[.07,.14,.75,.04];
const target={id:17,xf:9,yl:0};
const box={x:226,y:136,r:310,b:201,id:2,score:.82,attrs,
  appearance:[.14,.43,.39,.04],type:"suv"};
const tick=(f,t,b,c=target)=>f.observe([c],[{...b}],526,330,t,t+300);

test("a calibrated crop adds evidence without changing its position or single-frame class",()=>{
  const x=calibrationFeatures(attrs,pp,track,aux,track,track);
  assert.equal(x.length,18);
  const scores=calibratedScores(x);
  assert.ok(scores[2]>.91);
  assert.ok(Math.abs(scores.reduce((a,b)=>a+b)-1)<1e-8);
  const c={...box};
  reviewBody(c,526,60,pp,track,aux,track,track);
  const {bodyReview,...original}=c;
  assert.deepEqual(original,box);
  assert.deepEqual(bodyReview,scores);
});

test("no calibration on clipped, very dark, cargo, malformed or single-model crops",()=>{
  for(const change of [{id:7},{type:"bus"},{x:0},{r:526},{score:.47},
      {attrs:[...attrs.slice(0,5),.83,0,0,0]},{appearance:null},{attrs:[NaN]}]) {
    const c={...box,...change};
    reviewBody(c,526,60,pp,track,aux,track,track);
    assert.equal(c.bodyReview,undefined);
  }
  for(const [light,dual] of [[11,track],[20,null],[20,[0,0,0,NaN,0]]]) {
    const c={...box};
    reviewBody(c,526,light,pp,track,aux,track,dual);
    assert.equal(c.bodyReview,undefined);
  }
});

test("two distinct calibrated views at 2 Hz need radar scale agreement",()=>{
  for(const [type,scores] of [["van",[.06,.18,.76]],["suv",[.12,.81,.07]]]) {
    const f=new CameraFusion(), b={...box,bodyReview:scores};
    tick(f,0,b);
    tick(f,0,b);
    assert.equal(f.history.value(target.id,300),null);
    tick(f,500,b);
    assert.equal(f.history.value(target.id,800),type);
    f.clear();
    tick(f,0,b);tick(f,500,{...b,x:236,r:300,y:150});
    assert.equal(f.history.value(target.id,800),null);
    f.clear();
    tick(f,0,b);f.observe([target],[],526,330,250,400);tick(f,500,b);
    assert.equal(f.history.value(target.id,800),null);
    f.clear();
    tick(f,0,b);tick(f,500,b,{...target,id:18});
    assert.equal(f.history.value(18,800),null);
  }
});

test("a broad oblique carrier needs two consistent views with an unbroken match",()=>{
  const a={...box,x:181,r:355,y:140,b:260,bodyReview:[.08,.16,.76]};
  const f=new CameraFusion(), c={...target,xf:3.5};
  tick(f,0,a,c);tick(f,500,a,c);
  assert.equal(f.history.value(c.id,800),"van");
  f.clear();tick(f,0,a,c);tick(f,500,{...a,bodyReview:[.4,.1,.5]},c);
  assert.equal(f.history.value(c.id,800),null);
});

test("a narrow close vehicle cannot become a van on repeated bare labels",()=>{
  for (const [width,expected] of [[126,null],[151,"van"]]) {
    const f=new CameraFusion();
    const a={...box,x:268-width/2,r:268+width/2,y:121,b:240,type:"van",appearance:null};
    for (let t=0;t<=2500;t+=500) tick(f,t,a,{...target,xf:4.5});
    assert.equal(f.history.value(target.id,2800),expected);
  }
});

test("single-view votes preceding a corroborated decision do not leak into the next decision",()=>{
  const h=new TypeHistory();
  const vote=t=>h.observe([{id:4,type:"suv"}],t,t+100);
  for(const t of [0,250,500])vote(t);
  h.confirmBody(4,"van",500);
  vote(750);
  assert.equal(h.value(4,800),"van");
  for (const t of [1000,1250,1500])vote(t);
  assert.equal(h.value(4,1600),"suv");
});
