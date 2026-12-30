import test from "node:test";
import assert from "node:assert/strict";
import {rearFeatures,reviewFeatures} from "../www/assets/rear-features.mjs";
import {rearReview,rearScores} from "../www/assets/rear-review.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";

const target={id:"paired",xf:10,yl:0};
function crop(w,h,car=target) {
  const scale=526*.77/(car.xf+1.5);
  const x=526*.51-car.yl*scale, b=330*.445+1.4*scale;
  return {x:x-w*scale/2,r:x+w*scale/2,y:b-h*scale,b,id:2,score:.78,type:null};
}
const lamps={scores:[.15,.41,.42,.02],pickup:true,lamp:true};
const dark={...crop(2,1.28),rear:lamps};

function sequence(views,car=target,interval=500) {
  const f=new CameraFusion();
  return views.map((b,i)=>{
    const at=i*interval;
    f.observe([car],b?[{...b}]:[],526,330,at,at+300);
    const shown={...car};
    f.apply([shown],at+300);
    assert.equal(shown.xf,car.xf);
    assert.equal(shown.yl,car.yl);
    return shown.vehicleType;
  });
}

test("rear lamp geometry is read from both sides of the actual crop",()=>{
  const buf=new Uint8ClampedArray(64*36*4);
  const box={x:11,r:43,y:8,b:32};
  const set=(x,y)=>{buf[4*((8+y)*64+x+11)]=210};
  for(let x=3;x<29;x++) set(x,9);
  for(let y=10;y<=12;y++) set(4,y);
  assert.deepEqual(rearFeatures(buf,64,box).slice(4),[1,9/24,0]);
  for(let y=10;y<=12;y++) set(27,y);
  assert.deepEqual(rearFeatures(buf,64,box).slice(4),[1,9/24,.5]);
  assert.equal(rearFeatures(buf,64,{...box,x:-1}),null);
  assert.equal(rearFeatures(buf,64,{...box,b:25}),null);
});

test("rear classifier handles missing optional networks and keeps box labels intact",()=>{
  const a=new Array(5).fill(.1), pp=new Array(6).fill(.1), aux=a.slice(1);
  const b={...crop(2,1.9),attrs:new Array(9).fill(.1)};
  const visual=[.95,.4,.1,-.1,0,0,0];
  const features=reviewFeatures(b,pp,a,aux,a,a,visual);
  assert.equal(features.length,30);
  const scores=rearScores(features);
  assert.ok(scores.every(x=>x>=0 && x<=1));
  assert.ok(Math.abs(scores.reduce((x,y)=>x+y)-1)<1e-9);
  assert.equal(rearScores([NaN,...features.slice(1)]),null);
  assert.equal(rearScores(features.slice(1)),null);
  assert.equal(reviewFeatures(b,pp,a,null,a,a,visual),null);
  for(const options of [{id:5},{id:7},{type:"truck"},{score:.41}]){
    const box={...b,...options};
    rearReview(box,32,pp,a,aux,a,a,visual);
    assert.deepEqual(box,{...b,...options});
  }
});

test("a low-light pickup conflict needs three fresh independent lamp views",()=>{
  assert.deepEqual(sequence([dark,dark,dark]),[null,null,"van"]);
  for (const dubious of [null,{...dark,rear:undefined},{...dark,score:.42},
      {...dark,rear:{...lamps,lamp:false}},{...crop(1.65,1.2),rear:lamps},
      {...dark,rear:{...lamps,scores:[.12,.12,.6,.16]}}]) {
    assert.equal(sequence([dark,dubious,dark]).at(-1),null);
  }
  for(const dt of [60,850]) assert.equal(sequence([dark,dark,dark],target,dt).at(-1),null);
  assert.equal(sequence([dark,dark,dark],{...target,id:"test",xf:15}).at(-1),null);
});

test("the new SUV score alone cannot promote a sedan or a side profile",()=>{
  const tall={...crop(2.1,1.78),rear:{scores:[.09,.85,.04,.02]}};
  const supported={...tall,bodyReview:[.2,.7,.1]};
  assert.deepEqual(sequence([supported,supported,supported]),[null,null,"suv"]);
  for(const b of [tall,{...tall,bodyReview:[.67,.23,.1]},
      {...supported,...crop(2.1,1.45)},{...supported,...crop(3.1,1.74)},
      {...supported,carrier:true}]) assert.equal(sequence([b,b,b]).at(-1),null);
});

test("a close oblique van needs two high-confidence views clear of the frame edge",()=>{
  const c={...target,xf:4};
  const b={...crop(2.16,1.44,c),score:.9,rear:{scores:[.07,.12,.80,.01]}};
  assert.deepEqual(sequence([b,b],c),[null,"van"]);
  assert.equal(sequence([b,{...b,score:.68}],c).at(-1),null);
  const edge={...c,yl:2.55};
  const partial={...b,...crop(2.16,1.44,edge)};
  assert.ok(partial.x<1);
  assert.equal(sequence([partial,partial],edge).at(-1),null);
});

test("a small generic car detection preserves presence without naming a tall body",()=>{
  const far={...target,xf:23};
  const b={...crop(2,1.92,far),generic:true,type:"car"};
  assert.equal(sequence([b,b,b],far).at(-1),null);
  const low={...crop(2,1.44,far),generic:true,type:"car"};
  assert.equal(sequence([low,low,low],far).at(-1),"car");
  assert.equal(new CameraFusion().observe([far],[b],526,330,0,300).length,1);
});

test("a split invalidates pending camera work without discarding predicted motion",()=>{
  const f=new CameraFusion();
  const observation=(at,xf,yl=0)=>({id:target.id,observation:{xf,yl,at,last:at,vx:10,vy:0}});
  f.remember([observation(0,10)],0);
  f.observe([target],[dark],526,330,0,0);
  f.history.confirmBody(target.id,"suv",0);
  f.remember([observation(400,14)],400);
  assert.equal(f.history.value(target.id,400),"suv");
  f.remember([observation(450,25)],450);
  assert.equal(f.history.value(target.id,450),null);
  assert.equal(f.evidence.has(target.id),false);
  assert.deepEqual(f.observe([target],[dark],526,330,250,450),[]);
  assert.equal(f.samples.get(target.id).length,1);
  f.remember([observation(500,25.5,3.2)],500);
  assert.equal(f.samples.get(target.id).length,1);
});

test("a stopped side pulse cannot become a body while waiting for confirmation",()=>{
  const tr=new TrafficTracker();
  const step=(t,vLead,extra={})=>{
    tr.ingest([{id:1,lead:0,xf:18,yl:3.2,vLead,vRel:0,radar:true,source:"radar",...extra}],t,0,()=>0);
    return tr.sample(t,()=>0).filter(c=>!c.marker && !c.rangeOnly);
  };
  for(let t=0;t<=900;t+=50) assert.equal(step(t,t<200?5:0).length,0);
  assert.equal(step(950,0,{lead:1}).length,1);
});
