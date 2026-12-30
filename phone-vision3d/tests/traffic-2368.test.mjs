import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {passengerHint,passengerSequence} from "../www/assets/passenger-support.mjs";
import {replay} from "../tools/replay_2367.mjs";

const small={id:7,type:null,passengerHint:"box"};
const suv={id:2,type:"suv",appearance:[.23,.59,.15,.03],bodyReview:[.12,.86,.02],
  rear:{scores:[.05,.91,.02,.02]}};
const van={id:2,type:"van",appearance:[.08,.21,.67,.04],bodyReview:[.09,.16,.75],
  rear:{scores:[.02,.18,.78,.02]}};
const mixed={id:7,type:"truck",passengerHint:"suv"};
const distant={id:2,type:"car",generic:true};

test("재생 도구는 원거리 표시 시점과 실제 촬영 시점의 연결 실패를 분리한다",()=>{
  const radar=Array.from({length:80},(_,i)=>[i*50,0,[20,0,0,7,true,.99],null]);
  const frames=Array.from({length:16},(_,i)=>({index:i*5,at:i*250,boxes:[]}));
  for(const lag of [120,390]){
    const count=lag===120?8:4;
    const run=(label,boxes=[])=>replay({label,radar,start:2,end:4,
      frames:frames.map(f=>({...f,boxes}))},lag);
    const suv=run("suv");
    assert.deepEqual(suv.distant,{suv:{unconfirmed:60}});
    assert.equal(suv.camera.positive,count);
    assert.equal(suv.camera.unmatched,count);
    assert.deepEqual(run("unknown").distant,{});
    assert.equal(run("sensor").camera.positive,0);
    const detected=run("none",[{x:248,r:288,y:136,b:173,score:.85,id:2,type:"car"}]);
    assert.equal(detected.camera.empty,count);
    assert.equal(detected.camera.falseMatches,count);
    assert.deepEqual(detected.distant,{});
  }
});

function frame(f,i,fields,{step=250,id=1,xf=5,yl=0,w=2.06,h=1.94,radar=true,weak=false}={}) {
  const at=i*step,lag=step===250?120:390;
  const c={id,xf,yl,radar,weak};
  const s=526*.77/(xf+1.5),x=526*.51-yl*s,b=330*.445+s*1.40;
  const boxes=fields?[{x:x-s*w/2,r:x+s*w/2,b,y:b-s*h,score:.81,...fields}]:[];
  f.observe([c],boxes,526,330,at,at+lag);
  f.apply([c],at+lag);
  assert.deepEqual([c.id,c.xf,c.yl],[id,xf,yl]);
  return c.vehicleType;
}

test("폭이 좁은 박스형 경차는 레이더와 완전한 후면 네 장이 있어야 승용으로 확정한다",()=>{
  for(const step of [250,500]){
    const f=new CameraFusion();
    for(let i=0;i<7;i++){
      const type=frame(f,i,small,{w:1.83,h:2.08,step});
      assert.equal(type,i<3?null:"car");
    }
    f.apply([],4000);
    assert.equal(f.history.value(1,5000),null);
  }
});
test("좁은 상자 하나, 차로 교체, 가림, 약한 레이더와 큰 승합차에는 경차 판정을 이어가지 않는다",()=>{
  for(const opts of [{id:9},{w:2.07},{h:2.48},{weak:true},{radar:false},{xf:16},{yl:1}]){
    const f=new CameraFusion();
    for(let i=0;i<3;i++)frame(f,i,small,{w:1.83,h:2.08});
    assert.notEqual(frame(f,3,small,{w:1.83,h:2.08,...opts}),"car");
  }
  const f=new CameraFusion();
  for(let i=0;i<7;i++)assert.equal(frame(f,i,i===3?null:small,{w:1.83,h:2.08}),null);
});
test("신뢰도 높은 SUV 후면과 같은 크기의 화물차 상자가 번갈아도 차종이 흔들리지 않는다",()=>{
  for(const step of [250,500]){
    const f=new CameraFusion();
    for(let i=0;i<5;i++)frame(f,i,suv,{step});
    for(let i=5;i<19;i++){
      const result=frame(f,i,i%4===0?suv:mixed,{step});
      assert.equal(result,"suv");
    }
    for(let i=19;i<35;i++)frame(f,i,mixed,{step});
    assert.equal(f.history.value(1,34*step+120),"truck");
  }
});
test("차종 보완은 다른 물체, 센서 미확인, 실제 화물차와 버스에 적용하지 않는다",()=>{
  for(const [box,opts] of [[mixed,{id:2}],[mixed,{radar:false}],[mixed,{weak:true}],
    [{id:7,type:"truck"},{}],[{id:5,type:"bus"},{}],[mixed,{w:2.6,h:3.4}]]){
    const f=new CameraFusion();
    for(let i=0;i<5;i++)frame(f,i,suv);
    for(let i=5;i<12;i++)frame(f,i,box,opts);
    assert.notEqual(f.history.value(opts.id??1,2870),"suv");
  }
});
test("멀어져 지붕이 짧아지면 동일 차량의 최근 완전한 후면만 한시적으로 사용한다",()=>{
  for(const info of [{...suv,appearance:[.35,.37,.24,.04]},van]){
    const f=new CameraFusion();
    for(let i=0;i<6;i++)frame(f,i,info,{xf:16+i*.75});
    for(let i=6;i<13;i++)
      assert.equal(frame(f,i,distant,{xf:20+i-6,h:1.47}),info.type);
    for(let i=13;i<33;i++)frame(f,i,distant,{xf:27,h:1.47});
    assert.notEqual(f.history.value(1,8150),info.type);
  }
});

test("워커의 힌트는 화물·어두운 장면·불완전한 분류 결과를 배제하고 단독으로 차종을 바꾸지 않는다",()=>{
  const box={id:7,type:null,score:.84,attrs:[0,0,.93,0,0,.01,0,0,0]};
  const pp=[.1,.1,.1,.1,.5,-1],mpv=[.1,.14,.68,.08,-1],high=[.2,.61,.1,.09,-1];
  const hint=(b=box,light=80,track=mpv,aux=mpv,focus=mpv,dual=mpv)=>
    passengerHint(b,light,pp,track,aux,focus,dual);
  assert.equal(hint(),"box");
  assert.equal(box.type,null);
  assert.equal(hint({...box,type:"truck"}),"van");
  assert.equal(hint({...box,type:"truck"},80,high,high,high,high),"suv");
  for(const b of [{...box,id:5},{...box,id:2},{...box,type:"bus"},
    {...box,attrs:[0,0,.92,0,0,0,.40,0,0]},{...box,attrs:[]}]){
    assert.equal(hint(b),undefined);
  }
  assert.equal(hint(box,12),undefined);
  assert.equal(hint(box,80,mpv,mpv,mpv,null),undefined);
  assert.equal(hint(box,80,[.1,.1,.1,.7,-1]),undefined);
});

test("레이더 번호가 바뀌면 처리 중이던 영상과 이전 번호의 경차 근거를 섞지 않는다",()=>{
  const f=new CameraFusion();
  const remember=(at,sensorId)=>f.remember([{id:1,sensorId,
    observation:{at,last:at,xf:5,yl:0,vx:0,vy:0,radar:true}}],at);
  for(let i=0;i<3;i++){
    remember(i*250,11);
    frame(f,i,small,{w:1.83,h:2.08});
  }
  remember(800,12);
  assert.equal(frame(f,3,small,{w:1.83,h:2.08}),null);
  for(let i=4;i<8;i++){
    remember(i*250,12);
    assert.equal(frame(f,i,small,{w:1.83,h:2.08}),i===7?"car":null);
  }
});

test("확정된 경차의 차폭 흔들림은 잠시만 허용하고 약한 근거로 만료 시각을 연장하지 않는다",()=>{
  const e={streak:1},c={radar:true,xf:5,yl:0};
  const vote=(at,w,weak=false)=>passengerSequence(e,c,{cost:.1,box:{
    ...small,passengerHint:weak?undefined:"box",score:.81,x:100,r:100+w*77,y:50,b:210
  }},650,330,at,at>=1000?"car":null);
  for(let i=0;i<=3;i++)assert.equal(vote(i*250,1.84),i===3?"car":null);
  assert.equal(vote(1000,1.89),"car");
  assert.equal(vote(1250,1.89,true),"car");
  assert.equal(vote(1500,1.89,true),"car");
  assert.equal(vote(1750,1.89,true),null);
});

test("잘린 후면, 강한 반사광, 시각적 연결 보조, 역순 시각은 연속 근거를 끊는다",()=>{
  for(const patch of [{x:1},{y:1},{rear:{lamp:true}},{rear:{pickup:true}},{bridge:true},{at:500}]){
    const e={streak:1},c={radar:true,xf:5,yl:0};
    const vote=(at,p={})=>passengerSequence(e,c,{cost:.1,bridge:p.bridge,
      box:{...small,score:.81,x:100,r:240,y:50,b:210,...p}},650,330,p.at??at,null);
    for(let i=0;i<3;i++)vote(i*250);
    assert.equal(vote(750,patch),null);
    assert.equal(vote(1000),null);
  }
});
