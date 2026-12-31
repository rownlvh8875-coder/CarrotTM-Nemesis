import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";

const rates=[{step:250,lag:120},{step:500,lag:390}];
// 실제 기록에서 비식별로 옮긴 대표 점수. 순서는 승용, SUV, 승합, 그 밖.
const hatch={id:2,score:.89,appearance:[.33,.52,.15,0],bodyReview:[.25,.74,.01],rear:{scores:[.5,.46,.03,.01]}};
const suv={id:2,score:.82,type:"suv",appearance:[.26,.58,.14,.02],bodyReview:[.13,.73,.14],rear:{scores:[.33,.60,.05,.02]}};
const nightVan={id:2,score:.75,type:"car",appearance:[.25,.14,.54,.07],bodyReview:[.40,.29,.31],rear:{scores:[.51,.08,.41,0]}};
const nightTruck={id:2,score:.62,type:"car",appearance:[.40,.25,-.05,.40],rear:{scores:[.88,.07,0,.05]}};
const cargo={id:7,score:.5,type:null};

function play(scene,{step,lag},{count=24,xf=3.9,w=1.88,h=1.75}={}) {
  const f=new CameraFusion(),shown=[];
  for (let i=0;i<count;i++) {
    const at=i*step,box=scene(i),c={id:1,xf,yl:0,radar:true};
    const s=526*.77/(xf+1.5),x=526*.51,b=330*.445+1.4*s;
    f.observe([c],box?[{x:x-s*w/2,r:x+s*w/2,b,y:b-s*h,...structuredClone(box)}]:[],526,330,at,at+lag,24);
    f.apply([c],at+lag);
    shown.push(c.vehicleType??null);
  }
  return shown;
}

test("승용으로 계속 판정한 해치백은 SUV 한 표에 바뀌지 않는다",()=>{
  for (const rate of rates) {
    const shown=play(i=>({...hatch,type:i%7===5?"suv":"car"}),rate,{count:40});
    assert.ok(!shown.includes("suv"));
    assert.ok(shown.slice(8).filter(t=>t==="car").length>=28);
  }
});

test("직접 판정도 SUV인 차량은 그대로 SUV로 표시한다",()=>{
  for (const rate of rates) {
    const shown=play(()=>suv,rate,{xf:12,w:2.12,h:1.82});
    assert.ok(shown.slice(8).every(t=>t==="suv"));
  }
});

test("외형이 승합으로 뚜렷한 야간 차량을 승용으로 확정하지 않는다",()=>{
  const faint={...nightVan,score:.62,appearance:[.39,.24,.20,.17],bodyReview:undefined};
  for (const rate of rates)
    assert.ok(!play(i=>i%3===2?faint:nightVan,rate,{xf:14.5,w:2.25,h:1.75}).includes("car"));
});

test("승용 계열이 아닌 외형이 반복되면 승용·SUV·승합 표시를 보류한다",()=>{
  for (const rate of rates) {
    const size={xf:3.4,w:2.05,h:1.5,count:32};
    const only=play(()=>nightTruck,rate,size);
    assert.ok(only.every(t=>t===null));
    assert.ok(!play(i=>i%5===2?cargo:nightTruck,rate,size).some(t=>["car","suv","van"].includes(t)));
    // 검출기가 화물로 확정한 차량은 그대로 표시한다.
    assert.equal(play(()=>({...cargo,type:"truck",score:.85}),rate,{...size,h:1.96}).at(-1),"truck");
    // 점수가 빠진 프레임이 승용 표를 던져도 막는다.
    const gaps=play(i=>i%2?{...nightTruck,appearance:undefined}:nightTruck,rate,size);
    assert.ok(!gaps.includes("car"));
  }
});

test("그 밖 점수가 가끔만 높은 야간 세단은 계속 승용이다",()=>{
  // 2.36.11 초기 규칙이 승용 표시를 지웠던 세단의 연속 점수.
  const other=[.29,.23,.22,.30,.37,.27,.28,.23,.23,.30,.32,.27];
  for (const rate of rates) {
    const shown=play(i=>({id:2,score:.65,type:"car",appearance:[.42,.24,.04,other[i%12]],rear:{scores:[.88,.07,.02,.03]}}),
      rate,{xf:12,w:1.9,h:1.45,count:36});
    assert.ok(shown.slice(8).every(t=>t==="car"),shown.join());
  }
});

test("승합 외형이 남아 있는 소형 승합차는 멀어져도 승합 표시를 유지한다",()=>{
  const near={id:2,score:.80,type:"van",appearance:[.21,.13,.56,.10],bodyReview:[.03,.08,.89],rear:{scores:[.04,.02,.93,.01]}};
  const far=[[.28,.09,.30,.33],[.32,.04,.32,.31]];
  for (const rate of rates) {
    const shown=play(i=>i<14?near:{id:2,score:.65,type:"van",appearance:far[i%2]},rate,{xf:9,w:2.05,h:2.05,count:28});
    assert.equal(shown[13],"van");
    assert.ok(shown.slice(14).every(t=>t==="van"),shown.join());
  }
});

test("한 번 튄 외형이나 화물 검출만으로 승용차 표시를 바꾸지 않는다",()=>{
  for (const rate of rates) {
    const sedan={id:2,score:.88,type:"car",appearance:[.75,.15,.08,.02],bodyReview:[.8,.18,.02],rear:{scores:[.9,.08,.01,.01]}};
    const shown=play(i=>i===12?{...sedan,appearance:[.4,.2,0,.4]}:i===18?cargo:sedan,rate,{w:1.85,h:1.45,count:30});
    assert.ok(shown.slice(6).every(t=>t==="car"),shown.join());
  }
});
