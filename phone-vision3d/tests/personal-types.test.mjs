import test from "node:test";
import assert from "node:assert/strict";
import {canReview, cropContext, reassess} from "../www/assets/personal-types.mjs";

const box = {x:245, y:119, r:335, b:217, id:2, score:.74};
const eligible = (type,light,patch={}) => canReview({...box,...patch},type,640,360,light);

test("Personal model only reviews clear, in-frame car and unlabelled candidates", () => {
  assert.equal(eligible("car",38),true);
  assert.equal(eligible(null,80,{id:7}),true);
  assert.equal(eligible(null,37.99),false);
  for (const patch of [{id:3},{x:-1},{x:313},{b:360},{b:123},{score:.419}])
    assert.equal(eligible(null,90,patch),false);
});

test("Existing specific vehicle labels survive conflicting review scores", () => {
  for (const type of ["suv","bus","truck","heavy","van","bike"]) {
    assert.equal(eligible(type,90),false);
    assert.equal(reassess(type,[0,.92,.12,.05,0]),type);
  }
});

test("Review distinguishes uncertain conflicts from confident classifications", () => {
  assert.equal(reassess("car",[0,.22,.31,.01,0]),null);
  assert.equal(reassess("car",[0,.25,.27,.01,0]),"car");
  assert.equal(reassess("car",[0,.21,.43,.01,0]),"suv");
  assert.equal(reassess(null,[0,.21,.43,.01,0]),null);
  assert.equal(reassess(null,[0,.13,.43,.01,0]),"suv");
  assert.equal(reassess(null,[.31,0,.02,.01,0]),null);
});

test("Output order matches the five model classes and invalid results keep the baseline", () => {
  ["bus","car","suv","truck","van"].forEach((type,i)=>{
    const scores=new Float32Array(5); scores[i]=.85;
    assert.equal(reassess(null,scores),type);
  });
  for (const bad of [null,[1,0,0,0],[NaN,0,.99,0,0],[0,0,0,Infinity,0]])
    assert.equal(reassess("car",bad),"car");
});

test("Bounding box features follow ONNX input order, including clipping and COCO ids", () => {
  const f=cropContext({x:0, y:32, r:160, b:192, id:5, score:.5},640);
  assert.ok(f instanceof Float32Array);
  assert.deepEqual([...f],[0,0,0,1,0,.75,.5625,.25,.25,.5,1,0]);
  assert.deepEqual([...cropContext({...box,id:7},640)].slice(-2),[0,1]);
});
