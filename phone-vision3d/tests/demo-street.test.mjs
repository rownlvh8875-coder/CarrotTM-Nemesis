import test from 'node:test';
import assert from 'node:assert/strict';
import {SimulationMap} from '../www/assets/simulation-map.js';
import {lapLength as L,demoBend} from '../www/assets/demo-corners.mjs';
import {armPose,citySection,castCars,streetFrame,bendBuffer} from '../www/assets/demo-street.mjs';

test('an outgoing street stays fixed through a ninety-degree turn and beyond sensor range',()=>{
  const map=new SimulationMap(demoBend,[5.85,-5.85]);
  let last;
  for(let at=125;at<452;at+=.25){
    const pose=map.pose({s:L+at,d:0,vd:0,v:7});
    const p=armPose(map,pose,L+196);
    const range=Math.hypot(p.xf,p.yl);
    if(last!==undefined)assert.ok(Math.abs(last-range)<=.251);
    last=range;
  }
  assert.ok(last>120);
  assert.equal(citySection(196),false);
  assert.equal(citySection(L+196),true);
});

test('the car and the path agree on a bend even when forward distance is not monotonic',()=>{
  const sim={ego:{s:100,v:7},agents:[{s:119,d:1.5,v:7,a:0,demoId:'r1'}],
    leadAgent(){return this.agents[0]},
    toEgo(s,d){const th=(s-100)/17;return {xf:(17-d)*Math.sin(th),yl:17-(17-d)*Math.cos(th),th}}};
  const pos=[-1.5,.02,-19];
  bendBuffer(pos,sim);
  const [car]=castCars(sim);
  assert.equal(car.xf,-pos[2]);assert.equal(car.yl,-pos[0]);
  assert.equal(car.demoYaw,19/17);assert.equal(car.stationGap,19);
  assert.equal(car.lead,1);
});

test('all four arms and guide lines remain finite across chunk boundaries',()=>{
  const map=new SimulationMap(demoBend,[5.85,-5.85]);
  const count=100;
  const strips=n=>({mesh:{},geometry:{setDrawRange(){}},commit(){},hide(){},
    writeVert(i,x,y,z,color,a){assert.ok(i>=0&&i<2*count*n&&Number.isFinite(x+y+z+a))}});
  const road={surface:strips(7),lines:strips(6)},extra=strips(40);
  for(const x of [41,175.9,176,196,243,310,352,451,460,601]){
    const ego={s:L+x,v:7,d:0,vd:0};
    streetFrame(road,{ego,toEgo(at){return {xf:at-ego.s,yl:0,th:0}}},count,extra,map);
    assert.equal(extra.mesh.visible,x<455);
  }
});

import {tourWeight,tourTraffic,tourBend} from '../www/assets/demo-street.mjs';

test('tour transitions join equal sensor IDs without duplicating cars or moving the tracker',()=>{
  const sim={ego:{s:L,v:23},leadAgent(){return this.agents[0]},
    toEgo(s,d){return {xf:s-this.ego.s,yl:d,th:0}},
    agents:[{demoId:'r3',d:0,v:22},{demoId:'r7',d:3.5,v:25}]};
  const tracks=[{sensorId:'r3',id:'v9',xf:12.5,yl:.25,opacity:1,leadBlend:1,bodyBlend:1}];
  for(const base of [0,650]){
    let last;
    for(let j=0;j<=100;j++){
      sim.ego.s=L+base+.4*j;
      sim.agents.forEach((a,i)=>a.s=sim.ego.s+12+5*i);
      const list=tourTraffic(sim,tracks);
      assert.equal(list.filter(c=>c.sensorId==='r3').length,1);
      const car=list.find(c=>c.sensorId==='r3'), opacity=list.find(c=>c.sensorId==='r7')?.opacity??0;
      if(last){
        assert.ok(Math.abs(last.x-car.xf)<.01);
        assert.ok(Math.abs(last.opacity-opacity)<.016);
      }
      last={x:car.xf,opacity};
    }
  }
  assert.equal(tracks[0].xf,12.5);
  assert.equal(tourWeight(220),0);
  assert.equal(tourWeight(L+220),1);
});

test('turn preview is continuous and has the correct sign on both exits',()=>{
  const sim={ego:{s:L},toEgo(s){return {th:demoBend(s)}}};
  let last=0;
  for(let i=140;i<=370;i+=.1){
    sim.ego.s=L+i;
    const yaw=tourBend(sim,7);
    assert.ok(Math.abs(yaw-last)<.005);
    if(i>198&&i<221)assert.ok(yaw>.25);
    if(i>305&&i<328)assert.ok(yaw<-.25);
    last=yaw;
  }
  assert.equal(tourBend(sim,0),0);
});

test('simulated position lock respects missing, range-only and handoff records',()=>{
  const sim={ego:{s:20},agents:[{s:40,d:3.5,demoId:'r1'}],toEgo(s,d){return {xf:s-20,yl:d}}};
  const car={sensorId:'r1',xf:18,yl:3.4};
  const list=[car,{...car,handoff:true},{...car,marker:true},{...car,rangeOnly:true},{...car,sensorId:'missing'}];
  const result=tourTraffic(sim,list);
  assert.equal(result[0].xf,20);
  assert.equal(result[0].yl,3.5);
  assert.deepEqual(result.slice(1),list.slice(1));
  assert.equal(car.xf,18);
  assert.deepEqual(tourTraffic(sim,[]),[]);
});
