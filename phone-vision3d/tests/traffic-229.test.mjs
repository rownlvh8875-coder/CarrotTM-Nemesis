import { sceneVehicles, projectCar, TrafficPlan } from "../www/assets/traffic-plan.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";

const car=(id,xf,yl,more={})=>({id,xf,yl,source:"radar",radar:true,vRel:0,vLead:12,lead:0,...more});
const path=()=>0;
function step(tr,ms,cars,edge=null){
  tr.ingest(cars,ms,12,path);
  return tr.sample(ms,path,edge);
}
function warm(tr,cars,edge=null){
  let seen;
  for(let i=0;i<=1200;i+=50)seen=step(tr,i,cars,edge);
  return seen;
}
test("a camera-only lead cannot flash over a continuously measured closer radar car",()=>{
  const tr=new TrafficTracker();
  const pair=far=>[car("r37",22,-1.55,{vision:!far,lead:far?0:1}),
    car(null,41,-.15,{vision:true,prob:.94,lead:far?1:0,radar:false,source:"vision"})];
  warm(tr,pair(false));
  for(let ms=1250;ms<=1600;ms+=50){
    const lead=step(tr,ms,pair(true)).find(c=>c.lead===1);
    assert.equal(lead.xf,41);
    assert.equal(lead.handoff,true);
  }
  const close=step(tr,1650,pair(false)).find(c=>c.lead===1);
  assert.equal(close.handoff,false);
  assert.equal(close.xf,22);
  for(let t=1700;t<=2150;t+=50)step(tr,t,pair(true));
  assert.equal(step(tr,2200,pair(true)).find(c=>c.lead===1).handoff,false);
});
test("a real change clears the hold if the nearer sensor has gone",()=>{
  const tr=new TrafficTracker();
  warm(tr,[car("r37",22,0,{vision:true,lead:1})]);
  const far=car(null,41,0,{vision:true,prob:.9,lead:1,radar:false,source:"vision"});
  for(let ms=1250;ms<=1400;ms+=50)step(tr,ms,[far]);
  assert.equal(step(tr,1450,[far]).find(c=>c.lead===1).handoff,false);
});
test("an established moving return has a small edge allowance, unlike a raw or static echo",()=>{
  const edges=()=>({left:2.7,right:-2.7});
  for(const side of [-1,1]){
    for(const [extra,n,visible] of [[{},3.95,true],[{},4.2,false],
      [{vLead:0},3.95,false],[{rawAgeMs:0,source:"front"},3.95,false]]){
      const tr=new TrafficTracker(),c=car("r38",25,side*n,extra);
      assert.equal(warm(tr,[c],edges).length,Number(visible));
    }
  }
});
test("confirmed neighbours keep separate positions and never share a rendered slot",()=>{
  const tr=new TrafficTracker();
  const a=car("r31",21,0,{lead:1}),b=car("r32",21,3.5);
  assert.equal(warm(tr,[a,b]).length,2);
  const shown=step(tr,1250,[{...b,xf:20.98},a]);
  assert.equal(shown.length,2);
  assert.equal(shown.find(c=>c.lead===1).yl,0);
});
test("a fading neighbour does not draw through a newly confirmed primary",()=>{
  const tr=new TrafficTracker();
  const side=car("r31",20,0);
  warm(tr,[side]);
  const lead=car("r55",21,0,{lead:1,vRel:-9,vLead:3,vision:true});
  const seen=step(tr,1250,[lead]);
  assert.equal(seen.filter(c=>!c.marker&&!c.rangeOnly).length,1);
  assert.equal(seen[0].xf,21);
  assert.equal(seen[0].lead,1);
});

test("a previously displayed return needs fresh motion after it becomes a post",()=>{
  const tr=new TrafficTracker();
  const motion=vLead=>car("r48",10,3.6,{vLead});
  warm(tr,[motion(1.9)]);
  for(let ms=1250;ms<=1800;ms+=50)step(tr,ms,[motion(1.3)]);
  assert.equal(step(tr,1850,[motion(1.7)]).length,0);
  assert.equal(step(tr,1900,[motion(1.4)]).length,0);
  for(let t=1950;t<=2350;t+=50)step(tr,t,[motion(1.9)]);
  assert.equal(step(tr,2400,[motion(1.9)]).length,1);
});

test("a crawling car stays visible through a brief threshold crossing on its own slot",()=>{
  const tr=new TrafficTracker();
  const lane=(v,id="r41")=>car(id,14,-3.5,{vLead:v,vRel:v-1.6});
  const first=warm(tr,[lane(1.8)])[0];
  for(let t=1250;t<=1600;t+=50){
    const seen=step(tr,t,[lane(1.39)]);
    assert.equal(seen[0].id,first.id);
    assert.equal(seen[0].marker,false);
  }
  const changed=step(tr,1650,[lane(1.39,"r42")]);
  assert.ok(changed.every(c=>c.marker));
  assert.equal(step(tr,1700,[lane(0,"r42")]).filter(c=>!c.marker).length,0);
});

test("the plan and 3D view keep the same primary under a reduced drawing budget",()=>{
  const a=[car("v3",58,0,{lead:1}),car("v2",7,4),car("v1",6,-3),car("v4",1,0,{marker:true})];
  const visible=sceneVehicles(a,2,170);
  assert.deepEqual(visible.map(x=>x.id),["v3","v1"]);
  assert.equal(a.length,4);
  assert.ok(projectCar(a[1],60).x<195);
  assert.ok(projectCar(a[2],60).x>195);
  assert.equal(projectCar(a[0],30),null);
  assert.equal(projectCar({...a[0],rangeOnly:true},60).state,"estimate");
  assert.equal(projectCar({...a[0],handoff:true},60).state,"estimate");
  assert.equal(projectCar({...a[0],yl:NaN},60),null);
});
test("a live motion block clears even a frozen plan before the render throttle",()=>{
  const plan=Object.create(TrafficPlan.prototype);
  Object.defineProperty(plan,"active",{value:true});
  let cleared=false;
  Object.assign(plan,{
    next:500,frozen:true,mode:{},count:{},ctx:{clearRect(){cleared=true}},
    button:{setAttribute(){}}
  });
  plan.update(0,"live",false,[]);
  assert.equal(plan.frozen,false);
  assert.equal(plan.button.disabled,true);
  assert.ok(cleared);
  assert.match(plan.count.textContent,/정차/);
});
