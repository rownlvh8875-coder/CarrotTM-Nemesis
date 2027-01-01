import test from "node:test";
import assert from "node:assert/strict";
import {riderHints} from "../www/assets/rider-hint.mjs";
import {detectionLevels} from "../www/assets/detector-layout.mjs";
import {TypeMemory} from "../www/assets/type-memory.mjs";

const W=526,H=330,rows=416;
/** Raw detector answers that are empty but for one box for `kind` standing at (xf, yl). */
function raw(xf,yl,kind,score,wide=.8) {
  const levels=detectionLevels(rows), last=levels.at(-1);
  const out=new Float32Array((last.offset+last.columns*last.lines)*85);
  const s=W*.77/(xf+1.5), {step,columns,offset}=levels[0], size=step*W/416;
  const x=W*.51-yl*s, foot=H*.445+1.55*s, tall=1.6*s, y=foot-tall/2;
  const gx=Math.floor(x/size), gy=Math.floor(y/size), i=(offset+gy*columns+gx)*85;
  out.set([x/size-gx,y/size-gy,Math.log(wide*s/size),Math.log(tall/size),1],i);
  out[i+5+kind]=score;
  return out;
}
const at=(xf,yl=0,id=1)=>({id,xf,yl});

test("a faint motorcycle where the radar holds a target is reported", () => {
  const [hint]=riderHints(raw(6,0,3,.2),W,H,rows,[at(6)]);
  assert.equal(hint.id,1);
  assert.ok(Math.abs(hint.cycle-.2)<1e-6);
  assert.equal(hint.person,0);
});

test("a person on foot is kept apart from a two-wheeler", () => {
  const [hint]=riderHints(raw(6,0,0,.7),W,H,rows,[at(6)]);
  assert.ok(hint.person>.69);
  assert.equal(hint.cycle,0);
});

test("a motorcycle in the next lane or much further away is not this target", () => {
  assert.equal(riderHints(raw(6,2.5,3,.6),W,H,rows,[at(6)])[0].cycle,0);
  assert.equal(riderHints(raw(15,0,3,.6),W,H,rows,[at(5)])[0].cycle,0);
});

test("in the dark only a clear motorcycle counts", () => {
  assert.equal(riderHints(raw(6,0,3,.2),W,H,rows,[at(6)],30)[0].cycle,0);
  assert.ok(riderHints(raw(6,0,3,.6),W,H,rows,[at(6)],30)[0].cycle>.3);
});

test("no targets, weak targets and far targets give nothing", () => {
  const r=raw(6,0,3,.6);
  for (const t of [undefined,[],[at(30)],[{...at(6),weak:true}]]) assert.deepEqual(riderHints(r,W,H,rows,t),[]);
});

test("the track is called a rider after a few views and stops when the signal does", () => {
  const m=new TypeMemory();
  m.rider(1,.2,0);
  assert.equal(m.riding(1,0),false);
  for (let t=250;t<=1500;t+=250) m.rider(1,.2,t);
  assert.equal(m.riding(1,1500),true);
  assert.equal(m.riding(1,6000),false); // no fresh picture
  for (let t=1750;t<16000;t+=250) m.rider(1,.001,t);
  assert.equal(m.riding(1,15750),false);
});

test("one bright flash on a car does not make it a motorcycle", () => {
  const m=new TypeMemory();
  for (let t=0;t<5000;t+=250) m.rider(1,t===3000 ? .5 : .003,t);
  assert.equal(m.riding(1,4750),false);
  m.rider(2,NaN,0); m.rider(2,undefined,250);
  assert.equal(m.riding(2,250),false);
  for (let t=0;t<2000;t+=250) m.rider(3,.3,t);
  m.forget(3);
  assert.equal(m.riding(3,1750),false);
});

test("faint signs on a clear car-sized box do not make a rider", async () => {
  const {CameraFusion}=await import("../www/assets/camera-fusion.mjs");
  const run=(box,cycle)=>{
    const f=new CameraFusion(), car={id:1,xf:5,yl:0,lead:1,vAbs:0,opacity:1}, boxes=box ? [box] : [];
    for (let t=250;t<=3000;t+=250) f.observe([{...car}],boxes.map(b=>({...b})),W,H,t,t+100,[{id:1,person:0,cycle}]);
    return f.memory.riding(1,3000);
  };
  const s=W*.77/6.5, box=w=>({id:2,type:"car",score:.85,x:W*.51-w*s/2,r:W*.51+w*s/2,y:H*.445-.1*s,b:H*.445+1.5*s});
  assert.equal(run(box(1.9),.08),false);
  assert.equal(run(null,.12),true);
});

test("one initial flash is insufficient",()=>{
  const m=new TypeMemory();
  [0.4,0,0].forEach((v,i)=>m.rider("v2",v,i*250));
  assert.equal(m.riding("v2",500),false);
});
test("worker hints follow the actual track across changing target order",async()=>{
  const {trackHints}=await import("../www/assets/rider-hint.mjs");
  const {CameraFusion}=await import("../www/assets/camera-fusion.mjs");
  const f=new CameraFusion(), bike={...at(6,0,"v17"),radar:true}, car={...at(6,3,"v7"),radar:true};
  for(let t=250;t<=1500;t+=250){
    const cars=t%500?[bike,car]:[car,bike];
    const hints=riderHints(raw(6,0,3,.2),W,H,rows,cars.map(({xf,yl},id)=>({id,xf,yl})));
    f.observe(cars,[],W,H,t,t+100,trackHints(cars,hints));
  }
  f.apply([bike,car],1600);
  assert.equal(bike.vehicleType,"bike");
  assert.notEqual(car.vehicleType,"bike");
});
