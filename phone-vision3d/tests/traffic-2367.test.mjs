import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {metrics,replay} from "../tools/replay_2367.mjs";

const van={type:"van",appearance:[.03,.17,.75,.05],bodyReview:[.02,.09,.89],
  rear:{scores:[.02,.06,.91,.01]}};
const splitVote={type:"car",appearance:[.32,.36,.17,.15],
  rear:{scores:[.08,.87,.04,.01]}};

test("30Hz 재생은 정답이 불확실한 구간, 빈 장면, 차종 공백을 따로 센다",()=>{
  const radar=Array.from({length:80},(_,i)=>[i*50,0,[10,0,0,7,true,.99],null]);
  const clip={radar,frames:[],start:2,end:4};
  for(const lag of [120,390]){
    const result=metrics();
    for(const label of ["unknown","none","suv"])replay({...clip,label},lag,result);
    assert.equal(result.ticks,180);
    assert.equal(result.falseBodies,60);
    assert.equal(result.positive,120);
    assert.equal(result.blank,0);
    assert.deepEqual(result.confusion,{suv:{unconfirmed:60}});
    assert.throws(()=>replay({...clip,label:"suv",radar:radar.slice().reverse()},lag));
  }
});

test("정지한 영상 전용 앞차는 주변 인식과 비어 있는 중심이 반복될 때만 추정 거리로 남긴다",()=>{
  const edge={id:2,x:428,r:526,y:105,b:258,score:.87,type:"car"};
  const centre={id:2,x:234,r:295,y:135,b:199,score:.45,type:null};
  for (const mode of ["empty","no-reference","covered","radar","moving","previous"]) {
    const f=new CameraFusion();
    function update(at,found=false) {
      const radar=mode==="radar",vx=mode==="moving"?2:0;
      const c={id:1,lead:1,opacity:1,xf:14,yl:0,vAbs:vx,observation:{
        at,last:at,xf:14,yl:0,vx,vy:0,vision:true,radar}};
      f.remember([c],at);
      f.apply([c],at);
      const targets=f.targets(at,[c]);
      assert.equal(targets.length,1);
      const boxes=mode==="no-reference"?[]:[edge];
      if (mode==="covered" || (mode==="previous" && at===0) || found)boxes.push(centre);
      f.observe(targets,boxes,526,330,at,at+390);
      const draw={...c,rangeOnly:false,observation:{...c.observation,last:at+390,at:at+390}};
      f.apply([draw],at+390);
      assert.equal(draw.xf,14);
      return !!draw.rangeOnly;
    }
    for(let i=0;i<4;i++)assert.equal(update(500*i),false);
    for(let i=4;i<=8;i++)assert.equal(update(500*i),mode==="empty");
    assert.equal(update(4500,true),false);
  }
});

test("분석을 마친 영상의 중복·역순 시각은 픽셀 복사 전에 버린다",()=>{
  const f=new CameraFusion(),c=sample(1000,"r2",0);
  f.remember([c],1000);
  f.observe(f.targets(1100,[c]),[],526,330,1100,1220);
  for(const at of [1050,1100])assert.deepEqual(f.targets(at,[c]),[]);
  assert.equal(f.targets(1120,[c]).length,1);
});
function frame(f,at,fields,{id=1,xf=7,yl=0,w=2.09,h=2.07,radar=true,lag=120}={}) {
  const c={id,xf,yl,radar},s=526*.77/(xf+1.5),x=526*.51-yl*s,b=330*.445+s*1.40;
  const boxes=fields?[{x:x-s*w/2,r:x+s*w/2,b,y:b-s*h,score:.72,id:2,...fields}]:[];
  f.observe([c],boxes,526,330,at,at+lag);
  f.apply([c],at+lag);
  assert.deepEqual([c.xf,c.yl,c.id],[xf,yl,id]);
  return c.vehicleType;
}
function sample(at,sensorId,yl) {
  return {id:1,xf:7,yl,opacity:1,sensorId,
    observation:{at,last:at,xf:7,yl,vx:0,vy:0,radar:true}};
}

test("레이더 번호와 위치가 함께 바뀌면 처리 중인 영상과 이전 차종을 폐기한다",()=>{
  for (const [id,yl,split] of [["r7",.92,true],["r7",.08,false],["r1",.08,false]]) {
    const f=new CameraFusion(),old=sample(1250,"r1",0);
    for(let i=0;i<6;i++){
      f.remember([sample(i*250,"r1",0)],i*250);
      frame(f,i*250,van);
    }
    const pending=f.targets(1300,[old]);
    const c=sample(1350,id,yl);
    f.remember([c],1350);
    f.apply([c],1350);
    assert.equal(c.vehicleType,split?null:"van");
    const boxes=[{id:2,score:.85,x:218,r:318,y:115,b:214,...van}];
    assert.equal(f.observe(pending,boxes,526,330,1300,1690).length,split?0:1);
  }
});

test("광학 상자 하나가 다른 레이더 차량에 배정돼도 이전 투표를 물려주지 않는다",()=>{
  const f=new CameraFusion();
  for(let i=0;i<5;i++)frame(f,250*i,van);
  const weak={type:null,appearance:[.07,.16,.72,.05]};
  assert.equal(frame(f,1250,weak,{id:2}),null);
  assert.equal(frame(f,1500,weak,{id:2}),null);
  assert.equal(frame(f,1750,weak,{id:2}),"van");
});

test("측정된 높은 후면에서 SUV 근거가 연속되는 경우만 승용차 오표시를 바로잡는다",()=>{
  for(const step of [250,500]) {
    const f=new CameraFusion(),lag=step===500?390:120;
    for(let i=0;i<8;i++) {
      const result=frame(f,i*step,splitVote,{xf:5+i*.6,lag});
      if(i>=3)assert.equal(result,"suv");
    }
    for (const opts of [{w:1.79},{radar:false},{h:1.56},{h:1.24,w:2.75}]) {
      const control=new CameraFusion();
      for(let i=0;i<6;i++)assert.notEqual(frame(control,i*step,splitVote,opts),"suv");
    }
  }
});

test("높은 승합차의 차체 검토가 잠시 빠져도 SUV 단일 라벨로 덮어쓰지 않는다",()=>{
  for(const step of [250,500]) {
    const f=new CameraFusion(),lag=step===500?390:120;
    for(let i=0;i<5;i++)frame(f,step*i,van,{lag});
    for(let i=5;i*step<=4*step+2000;i++)
      assert.equal(frame(f,i*step,{type:"suv"},{lag}),"van");
    for(let i=14;i<=28;i++)frame(f,i*step,{type:"suv"},{lag});
    assert.equal(f.history.value(1,28*step+lag),"suv");
  }
});

test("후면 검토가 빠진 채 같은 차체만 반복되면 SUV 유지를 끝낸다",()=>{
  const f=new CameraFusion(),coarse={type:"car",appearance:splitVote.appearance};
  for(let i=0;i<6;i++)frame(f,i*250,splitVote);
  for(let i=6;i<11;i++)assert.equal(frame(f,i*250,coarse),"suv");
  for(let i=11;i<18;i++)frame(f,i*250,coarse);
  assert.equal(f.history.value(1,4350),"car");
});

test("후미등 반사나 가려진 후면에서는 SUV 근거를 새로 만들지 않는다",()=>{
  for(const rear of [{scores:[.02,.75,.22,.01],lamp:true,lowLight:true},
    {...splitVote.rear,pickup:true},null]){
    const f=new CameraFusion();
    for(let i=0;i<9;i++)assert.notEqual(frame(f,i*250,{...splitVote,rear}),"suv");
  }
});

test("가림, 미측정 거리, 대형 차량이나 차체 폭 변화는 이전 승합차의 근거가 아니다",()=>{
  for(const [fields,opts] of [[null,{}],[{type:"suv"},{radar:false}],
    [{id:5,type:"bus"},{w:2.7,h:3.4}],[{id:7,type:"truck"},{w:2.6,h:3.6}],
    [{type:"suv"},{w:1.75,h:1.6}],[{type:"suv"},{id:2}]]) {
    const f=new CameraFusion();
    for(let i=0;i<5;i++)frame(f,250*i,van);
    for(let i=5;i<=11;i++)frame(f,i*250,fields,opts);
    assert.notEqual(f.history.value(opts.id??1,2850),"van");
  }
});
