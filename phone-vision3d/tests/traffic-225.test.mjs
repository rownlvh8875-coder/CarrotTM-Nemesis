import {test} from "node:test";
import assert from "node:assert/strict";
import {backgroundCrop,combineScores,cropScores,reviewType} from "../www/assets/crop-review.mjs";
import {acceptDetection,radarOnly,cropOrder} from "../www/assets/detector-rules.mjs";
import {classify,TypeHistory} from "../www/assets/vehicle-types.mjs";

const box={id:2,x:191,y:110,r:295,b:205,score:.62};
const suv=[.01,.04,.85,.04,.06,-3], van=[0,.08,.02,.05,.85,-4];

test("project crop context in row-major order and preserve the independent background logit",()=>{
  const priors=new Float32Array(72);
  priors[6*9+4]=2;
  priors[6*10+5]=3;
  const r=cropScores({...box,id:5},526,suv,priors);
  assert.ok(Math.abs(r[4]-(.06+2*.62))<1e-6);
  assert.equal(r[5],0);
  assert.equal(suv[5],-3);
  assert.equal(cropScores(box,526,suv,[1]),null);
  assert.equal(cropScores(box,526,[0,0,0,0,0,NaN],priors),null);
});

test("weak confirmations cannot create types or tracks",()=>{
  const b={...box,score:.31};
  assert.equal(acceptDetection(b,.5,526,330,2.1),true);
  assert.equal(acceptDetection(b,.5,526,330,1),false);
  assert.equal(acceptDetection({...b,x:0},2.5,526,330,3),false);
  assert.equal(radarOnly(b,526),true);
  assert.equal(classify(b,526,330),null);
  assert.equal(acceptDetection(b,2,640,360,3),false);
  assert.equal(acceptDetection({...b,score:.295},3,526,330,3),false);
});

test("light reflections and implausible road contact need stronger support",()=>{
  assert.equal(acceptDetection({...box,x:220,r:254,y:108,b:141,score:.35},1.95,526,330),false);
  assert.equal(acceptDetection({...box,x:220,r:254,y:137,b:171,score:.35},1.95,526,330),true);
  assert.equal(acceptDetection({...box,score:.50},NaN,526,330),true);
});

test("background verifier leaves strong detections and motorcycles alone",()=>{
  const bg=[.2,.1,.1,.1,.1,3];
  assert.equal(backgroundCrop(box,0,bg),true);
  assert.equal(backgroundCrop({...box,id:3},0,bg),false);
  assert.equal(backgroundCrop({...box,score:.77},0,bg),false);
  assert.equal(backgroundCrop(box,NaN,bg),false);
  assert.equal(backgroundCrop(box,1,null),false);
});

test("daylight reference shares one embedding and is ignored when unavailable or dark",()=>{
  const curr=[0,1,0,0,0],ref=[0,0,1,0,0];
  assert.deepEqual(combineScores(curr,ref,37),curr);
  assert.deepEqual(combineScores(curr,[NaN],65),curr);
  assert.equal(combineScores(null,ref,65),null);
  assert.equal(combineScores(curr,ref,38)[2],.77);
});

test("unclear crops fall back, specific predictions require evidence",()=>{
  assert.equal(reviewType(box,"car",suv,null,65),"suv");
  assert.equal(reviewType(box,null,van,null,80),"van");
  assert.equal(reviewType(box,"car",suv,null,8),"car");
  assert.equal(reviewType(box,"car",null,null,50),"car");
  assert.equal(reviewType(box,"car",[0,0,0,0,0,1.8],null,60),null);
  assert.equal(reviewType({...box,id:3},"bike",suv,null,90),"bike");
  assert.equal(reviewType({...box,id:5},"bus",suv,null,90),"bus");
  assert.equal(reviewType({...box,id:7},"heavy",suv,null,90),"heavy");
});

test("a new visual class still requires repeated observations on the same identity",()=>{
  const h=new TypeHistory();
  for(let at=100;at<=300;at+=100)h.observe([{id:"a",type:"van"}],at,at);
  assert.equal(h.value("a",300),null);
  h.observe([{id:"a",type:"van"}],400,410);
  assert.equal(h.value("a",410),"van");
  assert.equal(h.value("b",410),null);
  assert.equal(h.value("a",1401),null);
});

test("limited crops put a radar-correlated lead ahead of high-scoring peripheral detections",()=>{
  const side={id:2,x:362,y:130,r:526,b:286,score:.93};
  const front={id:2,x:155,y:138,r:306,b:271,score:.87};
  const raw=[side,front];
  const targets=[{id:1,xf:3.08,yl:.45,primary:true},{id:2,xf:2.6,yl:-1.8,primary:false}];
  for(const k of [1,2])assert.deepEqual(cropOrder(raw,526,330,k,targets),[front,side]);
  assert.deepEqual(raw,[side,front]);
  assert.equal(cropOrder(raw,526,330,4,targets),raw);
  assert.equal(cropOrder(raw,526,330,1,[]),raw);
});

test("ambiguous associations and radar-only boxes cannot claim a limited crop",()=>{
  const side={id:2,x:362,y:130,r:526,b:286,score:.93};
  const front={id:2,x:155,y:138,r:306,b:271,score:.87};
  const targets=[{id:0,xf:3.08,yl:.45,primary:true},{id:1,xf:3.08,yl:.42}];
  assert.deepEqual(cropOrder([side,front],526,330,1,targets),[side,front]);
  const weak={...front,score:.36};
  assert.deepEqual(cropOrder([side,weak],526,330,1,targets.slice(0,1)),[side,weak]);
});
