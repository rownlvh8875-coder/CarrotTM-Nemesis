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
  const road={surface:strips(7),lines:strips(6)},extra=strips(20);
  for(const x of [41,175.9,176,196,243,310,352,451,460,601]){
    const ego={s:L+x,v:7,d:0,vd:0};
    streetFrame(road,{ego,toEgo(at){return {xf:at-ego.s,yl:0,th:0}}},count,extra,map);
    assert.equal(extra.mesh.visible,x<455);
  }
});
