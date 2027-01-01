
import test from "node:test";
import assert from "node:assert/strict";
import {lateralAt} from "../www/assets/lateral-motion.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
test("curves follow acceleration without going beyond measured endpoints",()=>{
  for(const dir of [1,-1]) for(const v of [-4,0,1,3,9]) {
    let last=0;
    for(let i=0;i<=100;i++){
      const y=dir*lateralAt(0,dir*.1,dir*v,dir*(2-v),.1,i/100);
      assert.ok(y>=last && y<=.1);
      last=y;
    }
    assert.equal(last,.1);
  }
  assert.equal(lateralAt(0,.1,1,1,.1,.5),.05);
  assert.equal(lateralAt(0,.1,0,2,.35,.5),.05);
});
test("camera uses the capture instant, never a future render position",()=>{
  const f=new CameraFusion(), car={id:"v9",opacity:1,lead:1};
  for(const at of [100,200]) f.remember([{...car,observation:{at,last:at,xf:10,yl:(at-100)/1000,vx:0,vy:at===100?0:2,radar:true}}],at);
  const [target]=f.targets(150,[car]);
  assert.equal(target.xf,10);
  assert.equal(target.yl,lateralAt(0,.1,0,2,.1,.5));
  assert.ok(target.yl<.05);
  assert.deepEqual(f.targets(400,[car]),[]);
});

import {passingRange} from "../www/assets/lateral-motion.mjs";
test("passing range respects radar endpoints, acceleration, reversals and missing packets",()=>{
  for(const sign of [-1,1]) {
    const a={x:1,vx:sign*3,t:0}, b={x:1+sign*.4,vx:sign*5,t:100};
    let prev=a.x;
    for(let j=0;j<=100;j++){
      const x=passingRange(a,b,j/100);
      assert.ok(sign*(x-prev)>=0 && sign*(b.x-x)>=0);
      prev=x;
    }
    assert.equal(prev,b.x);
    assert.ok(Math.abs(passingRange(a,b,.5)-(1+sign*.175))<1e-8);
    assert.equal(passingRange(a,{...b,t:300},.5),1+sign*.2);
    assert.equal(passingRange(a,{...b,vx:-sign},.5),1+sign*.2);
  }
});
