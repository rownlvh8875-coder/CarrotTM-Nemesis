import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";

// 실제 기록의 프레임별 판정 순서를 비식별로 옮겼다.
// T 화물, 7 화물 의심, 5 버스 의심, B 버스, c 승용, s SUV, v 승합, - 미상, . 상자 없음
const views={T:{id:7,type:"truck",score:.7},7:{id:7,type:null,score:.5},5:{id:5,type:null,score:.45},
  B:{id:5,type:"bus",score:.7},c:{id:2,type:"car",score:.7},s:{id:7,type:"suv",score:.7},
  v:{id:7,type:"van",score:.7},"-":{id:2,type:null,score:.5}};
const boxAt=(view,xf,w,h)=>{
  const s=526*.77/(xf+1.5),x=526*.51,b=330*.445+1.4*s;
  return view ? [{x:x-s*w/2,r:x+s*w/2,b,y:b-s*h,...view}] : [];
};
function play(text,{step=250,lag=120,xf=14,w=2.1,h=1.95,sensor=()=>"r1",at0=0,f=new CameraFusion()}={}) {
  const shown=[];
  [...text].forEach((k,i)=>{
    const at=at0+i*step,x=typeof xf==="function"?xf(i):xf;
    const c={id:1,xf:x,yl:0,opacity:1,sensorId:sensor(i),observation:{at,last:at,xf:x,yl:0,vx:0,vy:0,radar:true}};
    f.remember([c],at);
    f.observe([{id:1,xf:x,yl:0,radar:true}],boxAt(views[k],x,w,h),526,330,at,at+lag);
    const drawn={...c,vehicleType:undefined};
    f.apply([drawn],at+lag);
    shown.push(drawn.vehicleType??null);
  });
  return shown;
}

test("드물게 잡히는 야간 화물차도 화물 표만 쌓이면 화물로 유지한다",()=>{
  for (const text of ["-...-T---c---...T--7....T--.--T.---.T....-","7..7..7....777TTT777T---.....-..T-.....-","TT.5-T--T-T.-5T---..T..T"]) {
    const shown=play(text);
    const first=shown.indexOf("truck");
    assert.ok(first>0 && first<=30,text+" "+first);
    assert.ok(shown.every(t=>t===null || t==="truck"),text);
  }
});

test("2Hz에서도 띄엄띄엄 들어온 화물 표를 이어서 쓴다",()=>{
  const shown=play("-T.7-T.-T..T-.T",{step:500,lag:390});
  assert.ok(shown.slice(6).every(t=>t==="truck"),shown.join());
});

test("화물 표가 섞인 SUV·승합·승용차는 화물로 바꾸지 않는다",()=>{
  for (const text of ["77ssTTsssTTTsssTssTTTssTTsssssTTTssssssss","7vv7vvvvv7vvvvvvv7TT7vvvvvvvvvv","-ccc777ccT-cc-cTccc","cccccccccTccccccc7ccc"])
    assert.ok(!play(text,{h:1.8}).includes("truck"),text);
});

test("근거가 6초 넘게 끊기거나 다른 차량으로 바뀌면 화물 표시를 이어 가지 않는다",()=>{
  const gone=play("TT7TT7TT"+".".repeat(40));
  assert.equal(gone[7],"truck");
  assert.ok(gone.slice(37).every(t=>t===null),gone.join());
  // 레이더 번호와 위치가 함께 바뀌면 이전 차량의 표를 버린다.
  const swapped=play("TT7TT7TT"+"-".repeat(12),{xf:i=>i<8?14:22,sensor:i=>i<8?"r1":"r2"});
  assert.ok(swapped.slice(12).every(t=>t===null),swapped.join());
});

test("화물로 본 뒤 승용 표가 이어지면 화물 표시를 거둔다",()=>{
  const shown=play("TT7TT7"+"c".repeat(16),{w:1.85,h:1.45,xf:9});
  assert.equal(shown[5],"truck");
  assert.ok(!shown.slice(12).includes("truck"),shown.join());
});

test("높이가 2.5m보다 낮은 차량은 버스로 표시하지 않는다",()=>{
  const shown=play("5555BBBBB75TTTTTT7TTT",{w:2.1,h:2.03,xf:9});
  assert.ok(!shown.includes("bus"));
  assert.ok(shown.slice(-6).every(t=>t==="truck"),shown.join());
});

test("멀리서 기본값으로 붙은 승용 표는 화물 판단을 막지 않는다",()=>{
  views.g={id:2,type:"car",score:.65,generic:true};
  const shown=play("gg-ggg--..--5.5---T-T.5TT",{h:2.02});
  assert.equal(shown.at(-1),"truck");
});

test("버스 표가 더 많으면 화물 대신 버스로 유지한다",()=>{
  const shown=play("TBB5B..BB...B..",{w:2.6,h:3});
  assert.ok(shown.slice(5).every(t=>t==="bus"),shown.join());
});

test("가까이에서 SUV로 뚜렷했던 차량은 멀어져 화물처럼 보여도 화물로 바꾸지 않는다",()=>{
  views.S={id:2,type:"suv",score:.75,appearance:[.15,.66,.22,-.03],bodyReview:[.08,.84,.08],rear:{scores:[.03,.96,.01,0]}};
  const shown=play("SSSSSSSS--...777T777T2...-".replace("2","7"),{step:500,lag:390,h:2.05,xf:i=>i<9?13:13+(i-8)*.55});
  assert.ok(shown.includes("suv"));
  assert.ok(!shown.includes("truck"),shown.join());
  // 뚜렷한 외형이 한두 번뿐이면 실제 화물차 판단을 막지 않는다.
  const lorry=play("-S-T7..T7.TT-T.T",{h:2.05});
  assert.equal(lorry.at(-1),"truck");
});

test("화물 표가 함께 나오는 대형 화물차를 버스로 정하지 않는다",()=>{
  const shown=play("BTTBB--TB-.-..T.",{step:500,lag:390,w:2.7,h:3.85,xf:i=>10+i*.6});
  assert.ok(!shown.slice(3).includes("bus"),shown.join());
  assert.ok(shown.includes("truck"),shown.join());
});
