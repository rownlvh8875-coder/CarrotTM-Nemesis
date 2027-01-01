import test from "node:test";
import assert from "node:assert/strict";
import {VehicleCamera} from "../www/assets/vehicle-camera.mjs";
import {cameraSchedule} from "../www/assets/camera-schedule.mjs";
import {resizePlanar} from "../www/assets/camera-resize.mjs";
import {needsCrop,associate} from "../www/assets/vehicle-types.mjs";
import {rearScores} from "../www/assets/rear-review.mjs";
import {rearDecision} from "../www/assets/rear-pair.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";

test("bilinear input stays identical for different crops, padding and repeated widths",()=>{
  const buf=Uint8ClampedArray.from({length:43*35*4},(_,i)=>(i*37+(i>>3))%256);
  for (const [x,y,r,b,w,h,rgb] of [[0,0,43,35,25,18,false],[10,3,21,35,25,31,true],
      [41,33,43,35,25,24,true],[0,0,43,35,25,18,false],[6,4,19,27,22,26,true]]) {
    const n=rgb ? w*h : w*w;
    const actual=new Float32Array(n*3).fill(114);
    const expected=actual.slice();
    const sx=(r-x)/w,sy=(b-y)/h;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
      const px=Math.max(0,(i+.5)*sx-.5),py=Math.max(0,(j+.5)*sy-.5);
      const u=px%1,v=py%1,ix=x+Math.floor(px),iy=y+Math.floor(py);
      for(let c=0;c<3;c++) {
        const at=(a,b0)=>buf[4*(Math.min(iy+b0,b-1)*43+Math.min(ix+a,r-1))+c];
        const row=k=>at(0,k)*(1-u)+at(1,k)*u;
        const value=Math.round(row(0)*(1-v)+row(1)*v);
        expected[(rgb?c:2-c)*n+j*w+i]=rgb ?
          (value/255-[.485,.456,.406][c])/[.229,.224,.225][c] : value;
      }
    }
    resizePlanar(buf,43,x,y,r,b,w,h,actual,rgb);
    assert.deepEqual(actual,expected);
  }
});

test("live scheduling skips only bodies outside the widest possible association",()=>{
  const car={id:7,xf:11,yl:0};
  const box={x:230,y:135,r:304,b:193,id:2,score:.9};
  assert.equal(needsCrop(box,undefined,526,330),true);
  assert.equal(needsCrop(box,[],526,330),false);
  assert.equal(needsCrop(box,[{...car,yl:7}],526,330),false);
  assert.equal(needsCrop(box,[car,{...car,id:8}],526,330),true);
  let wide=0;
  for(const type of ["truck","bus","car","suv","van",null]) {
    for(let x=60;x<430;x+=13) for(let w=24;w<186;w+=11) {
      const b={...box,x,r:x+w,type};
      const [m]=associate([car],[b],526,330,true,1.85);
      if (!m) continue;
      assert.equal(needsCrop(b,[car],526,330),true);
      if (m.cost>1.28) wide++;
    }
  }
  assert.ok(wide>0);
});

test("heavy work leaves rest time and thermal reduction never raises a crop limit",()=>{
  assert.deepEqual(cameraSchedule(4,false,100),{budget:4,interval:250,rest:20});
  assert.deepEqual(cameraSchedule(4,true,200),{budget:2,interval:500,rest:130});
  assert.deepEqual(cameraSchedule(4,true,400),{budget:1,interval:500,rest:260});
  assert.equal(cameraSchedule(1,true,20).budget,1);
  assert.equal(cameraSchedule(2,false,NaN).rest,0);
});

test("no live target skips canvas readback, then a new one gets the next frame",()=>{
  const previous=globalThis.document;
  globalThis.document={hidden:false};
  try {
    const calls=[];
    let resets=0;
    const cam={enabled:true,ready:true,host:"a",nextFrame:0,cropLimit:4,workerMs:350,
      video:{readyState:2,currentTime:1,videoWidth:526,videoHeight:330},
      lastFrame:performance.now(),lastTime:-1,surface:{width:526,height:330},
      setStatus(){},reset(){resets++;this.video=null},
      ctx:{drawImage(){calls.push("draw")},getImageData(){return {data:new Uint8ClampedArray(4)}}},
      worker:{postMessage(job){calls.push(job)}},
      fusion:{remember(){},apply(){},targets(at,cars){return cars}}};
    const update=(cars,heat)=>VehicleCamera.prototype.update.call(cam,cars,"a",heat,true);
    update([],"high");
    assert.equal(cam.lastTime,1);
    assert.deepEqual(calls,[]);
    cam.video.currentTime=2;
    cam.lastAccepted=performance.now()-20;
    cam.frameStamp=cam.lastAccepted;
    update([{id:"slot",xf:10,yl:0,lead:1}],"medium");
    assert.deepEqual(calls,[],"a repeated capture needs no readback or inference");
    cam.frameStamp=performance.now();
    update([{id:"slot",xf:10,yl:0,lead:1}],"medium");
    assert.equal(calls[1].cropLimit,1);
    assert.deepEqual(calls[1].targets,[{id:0,xf:10,yl:0,primary:true}]);
    assert.equal(calls.length,2);
    update([],"low");
    assert.equal(resets,1);
  } finally {
    if (previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  }
});

test("mixed-light scores stay continuous and both endpoints remain usable",()=>{
  const values=Array.from({length:30},(_,i)=>(i%4)/5);
  const day=rearScores(values);
  const night=rearScores(values,21);
  assert.notDeepEqual(night,day);
  assert.deepEqual(rearScores(values,60),day);
  assert.deepEqual(rearScores(values,45),night);
  const mixed=rearScores(values,52.5);
  const expected=day.map((p,i)=>Math.sqrt(p*night[i]));
  const sum=expected.reduce((x,y)=>x+y,0);
  assert.ok(mixed.every((v,i)=>Math.abs(v-expected[i]/sum)<1e-10));
  assert.equal(rearScores(values.slice(1),20),null);
});

const car={id:10,xf:9,yl:0};
function rear(w,h,extra={}) {
  const scale=.77*526/(car.xf+1.5);
  const x=526*.51, bottom=330*.445+1.40*scale;
  return {id:2,x:x-scale*w/2,r:x+scale*w/2,y:bottom-scale*h,b:bottom,
    score:.81,appearance:[.30,.52,.15,.03],bodyReview:[.20,.73,.07],
    rear:{scores:[.12,.82,.04,.02]},...extra};
}
function decisions(views) {
  const entry={streak:0};
  return views.map((box,i)=>{
    const result=rearDecision(entry,car,box?{box,cost:.10}:null,526,i*500);
    entry.streak=box?entry.streak+1:0;
    return result;
  });
}

test("intermittent roof loss requires sustained SUV evidence and a taller recent view",()=>{
  const short=rear(2,1.50), tall=rear(2,1.83);
  assert.deepEqual(decisions([short,tall,short]),[null,null,"suv"]);
  for (const mid of [short,null,rear(2,1.83,{carrier:true}),
      rear(2,1.83,{appearance:[.7,.2,.06,.04]})])
    assert.equal(decisions([short,mid,short]).at(-1),null);
});

test("an oblique rear can use one lower crop when both van classifiers agree",()=>{
  const van={type:"van",appearance:[.1,.21,.63,.06],bodyReview:[.05,.15,.80],
    rear:{scores:[.08,.09,.81,.02]}};
  const first=rear(2.34,1.45,van),second=rear(2.25,1.69,van);
  assert.deepEqual(decisions([first,second]),[null,"van"]);
  assert.equal(decisions([first,first]).at(-1),null);
  assert.equal(decisions([first,{...second,x:0}]).at(-1),null);
  assert.equal(decisions([first,{...second,type:"suv"}]).at(-1),null);
});

test("edge and bridge views cannot independently acquire a close carrier",()=>{
  const near={xf:4,yl:0},entry={streak:0};
  const frame={...rear(2.1,1.8),x:363,r:525,y:145,b:250,
    rear:{scores:[.04,.1,.83,.03]}};
  for(let j=0;j<4;j++) {
    assert.equal(rearDecision(entry,near,{box:frame,cost:.2},526,j*500),null);
    entry.streak++;
  }
  const broad={...frame,x:350,r:512};
  for(const [i,b] of [broad,broad,frame].entries()){
    const v=rearDecision(entry,near,{box:b,cost:.2},526,2000+i*500);
    assert.equal(v,i?"van":null);
  }
  assert.equal(rearDecision(entry,near,{box:broad,cost:.2,bridge:true},526,3500),null);
  assert.equal(entry.rears.length,0);
});

test("a short radar / optical disagreement never moves the existing car to the camera range",()=>{
  const tr=new TrafficTracker();
  const radar={id:"r1",lead:1,xf:12,yl:-.45,radar:true,vision:true,source:"radar",vLead:8,vRel:0};
  const image={id:null,lead:1,xf:9,yl:.65,radar:false,vision:true,prob:.95,source:"vision",vLead:8,vRel:0};
  function draw(t,...cars) {
    tr.ingest(cars,t,8,()=>0);
    return tr.sample(t,()=>0);
  }
  let primary;
  for(let t=0;t<=1300;t+=50) primary=draw(t,radar)[0];
  for(let t=1350;t<=1450;t+=50) {
    const cars=draw(t,{...radar,lead:0},image);
    const range=cars.find(c=>c.lead===1);
    assert.equal(range.xf,9);
    assert.ok(range.rangeOnly);
    assert.ok(cars.some(c=>c.id===primary.id && c.xf===12 && c.opacity>.5));
  }
  assert.equal(draw(1500,radar).find(c=>c.lead===1).id,primary.id);
  const actual={...image,id:"r2",radar:true,source:"radar"};
  const lead=draw(1550,{...radar,lead:0},actual).find(c=>c.lead===1);
  assert.equal(lead.xf,9);
  assert.ok(!lead.rangeOnly);
});

test("relabelled large-vehicle crops cannot refresh a van forever",()=>{
  const f=new CameraFusion();
  const strong=rear(2.2,1.88,{type:"van",shape:true,appearance:[.08,.12,.78,.02],
    bodyReview:[.08,.09,.83],rear:{scores:[.04,.11,.83,.02]}});
  const weak=rear(2.2,1.88,{id:7,type:"suv",appearance:undefined,bodyReview:undefined,rear:undefined});
  function view(ms,box){
    f.observe([car],[box],526,330,ms,ms+100);
    return f.history.value(car.id,ms+100);
  }
  view(0,strong);
  assert.equal(view(500,strong),"van");
  assert.equal(view(1000,strong),"van");
  assert.equal(view(1500,strong),"van");
  for(let t=2000;t<=4500;t+=500)assert.equal(view(t,weak),"van");
  let final;
  for(let t=5000;t<=7500;t+=500)final=view(t,weak);
  assert.equal(final,"suv");
});
