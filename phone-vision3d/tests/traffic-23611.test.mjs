import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {replay} from "../tools/replay_2367.mjs";

const side=score=>({id:2,x:20,r:120,y:110,b:215,score,type:"car"});
const real={id:2,x:234,r:295,y:135,b:199,score:.45,type:null};

// 정차 중 레이더 없이 영상 추정만 있는 앞차. scene(i)는 i번째 분석의 상자와 밝기를 준다.
function run(scene,{step=250,lag=120,count=24,xf=14,yl=0,radar=()=>false,vx=0}={}) {
  const f=new CameraFusion(),hidden=[];
  for (let i=0;i<count;i++) {
    const at=i*step;
    const make=t=>({id:1,lead:1,opacity:1,xf,yl,vAbs:vx,rangeOnly:false,observation:{
      at:t,last:t,xf,yl,vx,vy:0,vision:true,radar:radar(i)}});
    const c=make(at);
    f.remember([c],at);
    f.apply([c],at);
    const {boxes,light}=scene(i);
    f.observe(f.targets(at,[c]),boxes,526,330,at,at+lag,light);
    const drawn=make(at+lag);
    f.apply([drawn],at+lag);
    assert.deepEqual([drawn.xf,drawn.yl],[xf,yl]);
    hidden.push(!!drawn.rangeOnly);
  }
  return {hidden,first:hidden.indexOf(true)*step};
}
const rates=[{step:250,lag:120},{step:500,lag:390}];

test("밝은 화면에서 계속 빈 영상 추정 앞차는 비교할 차량이 없어도 거리만 남긴다",()=>{
  for (const rate of rates) {
    const {first,hidden}=run(()=>({boxes:[],light:96}),rate);
    assert.equal(first,2000);
    assert.ok(hidden.slice(2000/rate.step).every(Boolean));
  }
});

test("어두운 화면에서는 빈 상자만으로 차체를 숨기지 않는다",()=>{
  for (const rate of rates) for (const light of [16,27,59,undefined,NaN])
    assert.equal(run(()=>({boxes:[],light}),rate).hidden.some(Boolean),false);
});

test("어두운 주차장의 약한 기준 차량은 더 오래 확인하고 한 번의 누락에 처음부터 세지 않는다",()=>{
  for (const rate of rates) {
    const steady=run(()=>({boxes:[side(.70)],light:24}),rate);
    assert.equal(steady.first,2500);
    const flicker=run(i=>({boxes:i%3===2?[]:[side(i%2?.79:.81)],light:24}),rate);
    assert.ok(flicker.first>=2500 && flicker.first<=3500,String(flicker.first));
  }
  // 기준 차량이 1.2초 넘게 사라지면 누적을 이어 가지 않는다.
  const broken=run(i=>({boxes:i%10<4?[side(.70)]:[],light:24}));
  assert.equal(broken.hidden.some(Boolean),false);
});

test("한 번이라도 확인된 실제 앞차와 움직이는 앞차는 숨기지 않는다",()=>{
  for (const rate of rates) {
    const bright=boxes=>({boxes,light:96});
    assert.equal(run(i=>bright(i===1?[real]:[]),rate).hidden.some(Boolean),false);
    assert.equal(run(()=>bright([]),{...rate,radar:i=>i===0}).hidden.some(Boolean),false);
    assert.equal(run(()=>bright([]),{...rate,vx:1.2}).hidden.some(Boolean),false);
    // 검출 한계보다 가깝거나 화면 가장자리에 걸린 대상은 판단하지 않는다.
    assert.equal(run(()=>bright([]),{...rate,xf:4}).hidden.some(Boolean),false);
  }
});

test("숨긴 자리에서 차량이 보이면 다음 분석 결과에서 바로 되돌린다",()=>{
  for (const rate of rates) {
    const {hidden}=run(i=>({boxes:i>=12?[real]:[],light:96}),rate);
    assert.equal(hidden[11],true);
    assert.equal(hidden.slice(12).some(Boolean),false);
  }
});

test("숨긴 뒤 화면을 판단할 근거가 사라지면 차체 표시로 돌아간다",()=>{
  const {hidden}=run(i=>({boxes:i<14?[side(.85)]:[],light:24}));
  assert.equal(hidden[13],true);
  assert.equal(hidden.slice(19).some(Boolean),false);
});

test("재생 도구는 기록한 화면 밝기를 같은 판단에 쓴다",()=>{
  const radar=Array.from({length:160},(_,i)=>[i*50,0,[14,0,0,-1,false,.97],null]);
  const frames=Array.from({length:32},(_,i)=>({index:i*5,at:i*250,boxes:[]}));
  for (const lag of [120,390]) {
    const clip={label:"none",radar,start:4,end:7};
    const dark=replay({...clip,frames},lag);
    const day=replay({...clip,frames:frames.map(f=>({...f,light:90}))},lag);
    assert.equal(dark.falseBodies,dark.empty);
    assert.equal(day.falseBodies,0);
  }
});
