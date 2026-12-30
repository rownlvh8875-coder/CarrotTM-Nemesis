import test from "node:test";
import assert from "node:assert/strict";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
import {TypeHistory} from "../www/assets/vehicle-types.mjs";
import {bodyScores,sceneBackground,refineBody,uncertainScene,disputedTruck} from "../www/assets/crop-review.mjs";

const box={id:2,x:152,y:105,r:273,b:228,score:.82};
const pp=[0,.25,.08,.07,.6,-4],van=[0,.2,.07,.08,.65];
const main=[.1,.14,.76,0,-5],second=[.10,.15,.73,.02];

test("project the two new output layouts without changing an ONNX tensor",()=>{
  for(const n of [4,5]){
    const weights=new Float32Array(12*n);
    weights[9*n+1]=.5;
    weights[10*n+2]=.25;
    const image=new Float32Array(n);
    const z=bodyScores({...box,id:5},526,image,weights,n);
    assert.ok(Math.abs(z[1]-.41)<1e-6);
    assert.equal(z[2],.25);
    assert.equal(image[2],0);
    assert.equal(bodyScores(box,526,image,new Float32Array(7),n),null);
    image[0]=NaN;
    assert.equal(bodyScores(box,526,image,weights,n),null);
  }
});

test("protect fallback, motorcycles, cargo, low light and weak radar-only evidence",()=>{
  for (const [b,name,z,light] of [
    [{...box,id:3},"bike",main,82], [{...box,id:7},"truck",main,63],
    [box,"car",null,60], [box,"car",main,9], [{...box,score:.34},null,main,76],
    [box,"heavy",main,84],[box,"car",[1,0,1,0,Infinity],84],
  ]) assert.equal(refineBody(b,name,pp,z,second,light,van),name);
});

test("two views can recover a van without relabelling a confident SUV",()=>{
  assert.equal(refineBody(box,"car",pp,main,second,80,van),"van");
  const suv=[0,.1,.79,.05,.06];
  assert.equal(refineBody(box,"suv",pp,main,second,80,suv),"suv");
  assert.equal(refineBody(box,null,[...suv,-3],[.1,.8,.07,.03,-6],[.08,.75,.12,.05],72,suv),"suv");
  assert.equal(refineBody(box,"car",pp,main,null,72,null),"van");
  assert.equal(refineBody(box,"car",[0,.41,-.1,.24,.34,-4],[.23,.17,.32,.28,-4],
    [.2,.17,.35,.28],61,[0,.29,.2,.19,.32]),"van");
});

test("a very confident bus or an uncorroborated detection stays a bus",()=>{
  const candidate={...box,id:5,score:.73};
  assert.equal(refineBody(candidate,"bus",pp,main,second,75,van),"van");
  assert.equal(refineBody({...candidate,score:.93},"bus",pp,main,second,75,van),"bus");
  assert.equal(refineBody(candidate,"bus",pp,main,null,75,null),"bus");
});

test("a single weak background vote withholds only a label",()=>{
  const weak={...box,score:.48},bg=[0,0,0,1,.8];
  assert.equal(uncertainScene(weak,.52,bg,72),true);
  assert.equal(sceneBackground(weak,.52,pp,bg),false);
  assert.equal(sceneBackground(weak,.52,[0,0,0,0,0,.6],bg),true);
  assert.equal(sceneBackground(box,.52,[0,0,0,0,0,.6],bg),false);
  assert.equal(uncertainScene({...weak,id:3},.52,bg,74),false);
  assert.equal(uncertainScene(weak,NaN,bg,74),false);
});

test("a tall sign or conflicting large truck crop cannot force a cargo label",()=>{
  const candidate={id:7,x:40,r:240,y:32,b:184,score:.50,attrs:[0,0,0,0,0,0,.93,0,0]};
  assert.equal(disputedTruck(candidate,526,330,pp,.7),true);
  const big={...candidate,score:.85,y:48,b:242};
  assert.equal(disputedTruck(big,526,330,[.51,0,.02,.45,.02,-.4],1.6),true);
  assert.equal(disputedTruck(big,526,330,[.1,0,.02,.84,.04,-3],1.6),false);
  assert.equal(disputedTruck({...big,id:3},526,330,pp,.3),false);
});

test("four of five SUV/van frames require a fresh matching pair on the same track",()=>{
  const h=new TypeHistory();
  const vote=(id,type,when)=>h.observe([{id,type},{id,type}],when,when+20);
  for(const [i,t]of ["van","van","suv","van","van"].entries()){
    vote("a",t,i*260);
    assert.equal(h.value("a",i*260),i===4?"van":null);
  }
  vote("a","suv",1300);
  assert.equal(h.value("a",1340),"van");
  assert.equal(h.value("b",1340),null);
  h.clear();
  for(const [i,t]of ["van","van","suv","van","van"].entries())vote("b",t,i*560);
  assert.equal(h.value("b",2250),null);
  assert.equal(h.value("a",2260),null);
});

function tick(tracker,t,far=false){
  const list=[{id:"a",lead:far?2:1,xf:75,yl:0,vRel:0,vLead:12,vision:true,radar:false,source:"vision",prob:.97},
    {id:"b",lead:far?1:2,xf:84,yl:0,vRel:0,vLead:12,vision:true,radar:true,source:"fusion",prob:.9}];
  tracker.ingest(list,t,12,()=>0);
  return tracker.sample(t,()=>0);
}
function warm(){
  const tracker=new TrafficTracker();
  for(let t=0;t<=1500;t+=50)tick(tracker,t);
  return tracker;
}
test("repeated 75/84 m reversals keep both established bodies neutral during a switch",()=>{
  const tracker=warm();
  const ids=tick(tracker,1550).map(t=>t.id);
  assert.equal(ids.length,2);
  for(let i=0;i<10;i++){
    const far=i%2===0;
    const cars=tick(tracker,1600+i*50,far);
    assert.deepEqual(cars.map(t=>t.id),ids);
    const lead=cars.find(c=>c.lead===1);
    assert.equal(lead.xf,far?84:75);
    assert.equal(lead.handoff,far);
    assert.ok(cars.every(c=>!c.rangeOnly && c.opacity>.5));
  }
});
test("an established new leader is accented after sustained agreement, with a closer radar exception",()=>{
  const tracker=warm();
  for(const t of [1550,1600,1650])assert.equal(tick(tracker,t,true).find(c=>c.lead===1).handoff,true);
  assert.equal(tick(tracker,1700,true).find(c=>c.lead===1).handoff,false);
  tracker.ingest([{id:"c",xf:33,yl:0,vRel:0,vLead:12,radar:true,lead:1,source:"radar"}],1750,12);
  const lead=tracker.sample(1750).find(c=>c.lead===1);
  assert.equal(lead.xf,33);
  assert.equal(lead.handoff,false);
  assert.equal(lead.rangeOnly,false);
});

test("raw radar cannot reuse stationary history for a brief high speed burst",()=>{
  const tracker=new TrafficTracker();
  const tick=(at,vLead)=>{
    tracker.ingest([{id:"a",lead:0,xf:36,yl:3.5,radar:true,vRel:0,vLead,rawAgeMs:0,source:"front"}],at,7);
    return tracker.sample(at).filter(t=>!t.marker);
  };
  for(let t=0;t<1100;t+=50)tick(t,0);
  for(let t=1100;t<1500;t+=50)assert.equal(tick(t,5).length,0);
  assert.equal(tick(1500,5).length,1);
});
