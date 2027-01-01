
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
