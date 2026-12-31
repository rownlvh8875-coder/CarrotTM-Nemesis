import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {SettledBody} from "../www/assets/settled-body.mjs";

// 실제 기록의 직접 판정 순서와 대표 외형 점수. 둘은 자주 어긋난다.
const looks={
  c:{type:"car",appearance:[.65,.24,.10,.01],bodyReview:[.62,.35,.03],rear:{scores:[.7,.22,.06,.02]}},
  s:{type:"suv",appearance:[.30,.42,.20,.08],bodyReview:[.27,.52,.21],rear:{scores:[.25,.6,.13,.02]}},
  S:{type:"suv",appearance:[.33,.52,.15,0],bodyReview:[.25,.74,.01],rear:{scores:[.5,.46,.03,.01]}},
  h:{type:"car",appearance:[.33,.52,.15,0],bodyReview:[.25,.74,.01],rear:{scores:[.6,.36,.03,.01]}},
  v:{type:"car",appearance:[.30,.16,.46,.08],bodyReview:[.42,.30,.28],rear:{scores:[.55,.08,.37,0]}},
  "-":{type:null,appearance:[.42,.38,.13,.07],bodyReview:[.5,.42,.08],rear:{scores:[.6,.3,.07,.03]}},
};
function play(text,{step=250,lag=120,xf=11.5,w=2.04,h=1.85,sensor=()=>"r1",dist}={}) {
  const f=new CameraFusion();
  return [...text].map((k,i)=>{
    const at=i*step,x=dist?dist(i):xf;
    const c={id:1,xf:x,yl:0,opacity:1,sensorId:sensor(i),observation:{at,last:at,xf:x,yl:0,vx:0,vy:0,radar:true}};
    f.remember([c],at);
    const s=526*.77/(x+1.5),cx=526*.51,b=330*.445+1.4*s;
    f.observe([{id:1,xf:x,yl:0,radar:true}],[{id:2,score:.78,x:cx-s*w/2,r:cx+s*w/2,b,y:b-s*h,...structuredClone(looks[k])}],526,330,at,at+lag);
    const d={...c};f.apply([d],at+lag);
    return d.vehicleType??null;
  });
}
const rates=[{step:250,lag:120},{step:500,lag:390}];

test("SUV 표가 이어진 차량은 승용 몇 표에 승용으로 바뀌지 않는다",()=>{
  for (const rate of rates) {
    const shown=play("ssssssssssssssssccssssscsssssccsssssss",rate);
    assert.ok(!shown.slice(12).includes("car"),shown.join());
    assert.ok(shown.slice(12).filter(t=>t==="suv").length>=20);
  }
});

test("승용 표가 이어진 해치백은 SUV 몇 표에 SUV로 바뀌지 않는다",()=>{
  for (const rate of rates) {
    const shown=play("hhhhhhhhhhhhhhhhSShhhhhSSShhhhhhhhhh",{...rate,xf:3.9,w:1.88,h:1.75});
    assert.ok(!shown.slice(12).includes("suv"),shown.join());
  }
});

test("표가 실제로 넘어가면 새 차종을 따라간다",()=>{
  for (const rate of rates) {
    const shown=play("c".repeat(12)+"s".repeat(36),rate);
    assert.equal(shown.at(-1),"suv");
  }
});

test("승합 외형이 섞인 야간 차량에는 승용 표를 굳히지 않는다",()=>{
  for (const rate of rates) {
    const shape={...rate,xf:13,w:2.25,h:1.85};
    const shown=play("cccvcccccvccvcccvccvcccccvccvccc".replaceAll("c","-"),shape);
    assert.ok(!shown.includes("car"),shown.join());
    const memory=new SettledBody();
    let last;
    [..."cccvcccccvccvcccvccvcccc"].forEach((k,i)=>{last=memory.observe(1,structuredClone(looks[k]),i*rate.step);});
    assert.equal(last,null);
  }
});

test("팽팽한 표는 고정하지 않고 차량이 바뀌면 이전 표를 버린다",()=>{
  const shown=play("s".repeat(16)+"c".repeat(16),{dist:i=>i<16?11.5:20,sensor:i=>i<16?"r1":"r2"});
  assert.equal(shown.at(-1),"car");
  assert.ok(!shown.slice(17).includes("suv"),shown.join());
});
