
import test from "node:test";
import assert from "node:assert/strict";
import {tourStops,startTour,courtMix,courtyard,demoSite} from "../www/assets/demo-tour.mjs";
import {demoPace,lapLength} from "../www/assets/demo-corners.mjs";
test("jump uses the shared course and moves the traffic with the ego",()=>{
  for(let i=1;i<tourStops.length;i++){
    const sim={crossing:{},ego:{},agents:[{s:25,v:26}],egoLaneChange:()=>({d:0}),events(t,skip){assert.equal(skip,true);this.at=t;}};
    startTour(sim,i);
    assert.equal(sim.at,tourStops[i][2]);
    assert.equal(sim.ego.s,tourStops[i][1]);
    assert.equal(sim.agents[0].s-sim.ego.s,25);
    assert.equal(sim.ego.v,demoPace(sim.ego.s));
  }
});
test("parking cars occupy only marked spaces and never lead",()=>{
  const base=2*lapLength,objects=[],cars=[{xf:5,lead:1}];
  demoSite(objects,(x,y)=>[base+x,y],(kind,closed,[path])=>({kind,path}));
  const stalls=objects.filter(o=>o.kind==="stall");
  assert.equal(stalls.length,28);
  const s=base+490;
  courtyard({ego:{s,v:4},toEgo:(x,y)=>({xf:x-s,yl:y,th:0})},cars);
  assert.ok(cars.length>=18 && cars.length<28);
  for(const c of cars){
    assert.ok(c.parkedDemo && !c.lead && c.vAbs===0);
    assert.ok(stalls.some(({path:p})=>p[0][0]<s+c.xf && p[1][0]>s+c.xf && Math.sign(c.yl)===Math.sign(p[0][1])));
  }
});
test("driveway taper only on the third lap, with a gradual return",()=>{
  for(let i=0;i<3*lapLength;i++){
    if(i<2*lapLength)assert.equal(courtMix(i),0);
    assert.ok(Math.abs(courtMix(i)-courtMix(i+1))<.04);
  }
  assert.equal(courtMix(2610),1);
  assert.ok(demoPace(2610)<6);
});
