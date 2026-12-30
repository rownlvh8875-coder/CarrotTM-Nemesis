import test from "node:test";
import assert from "node:assert/strict";
import {cropOrder} from "../www/assets/detector-rules.mjs";
import {CameraTracks,consensus} from "../www/assets/camera-tracks.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {veto,recheck} from "../www/assets/track-scores.mjs";
import {TrafficTracker} from "../www/assets/traffic-tracker.mjs";
import {vehicleBody} from "../www/assets/vehicle-bodies.mjs";

const van=[.06,.13,.78,.03],suv=[.1,.78,.09,.03];
const box={id:2,x:228,r:308,y:138,b:204,score:.83,type:"van",appearance:van};
const car={id:8,xf:8.5,yl:0};
const tick=(f,t,b={...box},r=[car])=>f.observe(r,[b],526,330,t,t+90);
test("appearance evidence needs separate views, not repeated callbacks",()=>{
  const optical=new CameraTracks();
  for(const t of [0,45,90,250]) {
    const x=optical.update([box],526,330,t);
    assert.equal(consensus(x.get(box),t),null);
  }
  const a=optical.update([box],526,330,500);
  assert.equal(consensus(a.get(box),500),"van");
  assert.equal(optical.update([box],526,330,500).size,0);
  assert.notEqual(optical.update([box],526,330,1500).get(box),a.get(box));
});
test("a camera follows motion but does not merge two overlapping candidates",()=>{
  const optical=new CameraTracks();
  const slide=x=>({...box,x:box.x+x,r:box.r+x});
  const a=optical.update([box],526,330,100).get(box);
  const b=slide(15);
  assert.equal(optical.update([b],526,330,350).get(b),a);
  const c=slide(22),d=slide(24),links=optical.update([c,d],526,330,600);
  assert.notEqual(links.get(c),a);
  assert.notEqual(links.get(d),a);
  assert.notEqual(links.get(c),links.get(d));
  assert.notEqual(optical.update([c],640,360,800).get(c),links.get(c));
});
test("late sensor acquisition needs two matches and does not create a body",()=>{
  const f=new CameraFusion();
  for(const t of [0,250,500])assert.deepEqual(tick(f,t,box,[]),[]);
  const cars=[];
  f.apply(cars,600);
  assert.equal(cars.length,0);
  tick(f,750);
  assert.equal(f.history.value(8,850),null);
  tick(f,1000);
  const target={...car};
  f.apply([target],1100);
  assert.deepEqual(target,{...car,vehicleType:"van"});
  assert.equal(f.history.value(8,2050),null);
  f.clear();
  assert.equal(f.history.value(8,1100),null);
  assert.equal(f.optical.tracks.length,0);
});
test("new visual identity cannot inherit an old type from a reused sensor position",()=>{
  const f=new CameraFusion();
  for(const t of [0,250,500])tick(f,t);
  assert.equal(f.history.value(8,550),"van");
  tick(f,750,{...box,x:340,r:420,type:"suv",appearance:suv},[{...car,yl:-2.76}]);
  assert.equal(f.history.value(8,800),null);
  for(const t of [1000,1250])tick(f,t,{...box,x:340,r:420,type:"suv",appearance:suv},[{...car,yl:-2.76}]);
  assert.equal(f.history.value(8,1300),"suv");
});
test("a single missed projection can bridge an established visual pair only",()=>{
  const edge=[{...car,yl:1.15}];
  const f=new CameraFusion();
  assert.equal(tick(f,0,box,edge).length,0);
  for(const t of [250,500,750])tick(f,t);
  assert.equal(tick(f,1000,box,edge)[0]?.bridge,true);
  assert.equal(tick(f,1250,box,edge).length,0);
  for(const t of [1500,1750,2000])tick(f,t);
  assert.deepEqual(tick(f,2250,box,[...edge,{...edge[0],id:9}]),[]);
});
test("distant time, invalid features and weak boxes do not start type history",()=>{
  const f=new CameraFusion();
  for(const t of [0,250,500,750]) {
    assert.equal(f.observe([car],[box],526,330,t,t+701).length,0);
    tick(f,t,{...box,type:null,appearance:[.1,NaN,.9,0]});
  }
  assert.equal(f.history.value(8,850),null);
});
test("background veto requires weak detection and corroboration",()=>{
  const weak={...box,score:.5}, pp=[0,.25,.2,.12,.25,.16];
  assert.equal(veto(weak,.7,pp,[...suv,-2],[...van,.55]),true);
  assert.equal(veto(box,.7,pp,[...suv,-2],[...van,.55]),false);
  assert.equal(veto(weak,.7,pp,[...suv,-2],null),false);
  assert.equal(veto(weak,NaN,pp,[...suv,-2],[...van,.55]),false);
  assert.equal(veto({...weak,id:3},.7,pp,[...suv,-2],[...van,.55]),false);
});
test("two strong independent van heads can qualify a short bus crop",()=>{
  const pp=[.17,.25,.28,.03,.22,-2];
  function classify(score,second) {
    const candidate={...box,id:5,type:"bus",score};
    recheck(candidate,526,1,69,pp,[...suv,-4],suv,[...van,-4],second);
    return candidate.type;
  }
  assert.equal(classify(.74,van),"van");
  assert.equal(classify(.74,null),"bus");
  assert.equal(classify(.74,suv),"bus");
  assert.equal(classify(.89,van),"bus");
});
test("van and SUV have distinct rear lighting geometry with unchanged anchors",()=>{
  function size(kind) {
    const {parts}=vehicleBody(kind),g=parts.find(p=>p.name==="Taillight").geometry;
    g.computeBoundingBox();
    const {max,min}=g.boundingBox;
    const dims=[max.x-min.x,max.y-min.y,max.z];
    for(const p of parts)p.geometry.dispose();
    return dims;
  }
  const v=size("van"),s=size("suv");
  assert.ok(v[1]>s[1]*2 && v[2]<.1 && s[2]<.1);
});
test("momentary convergence of sensor distances cannot unlatch a visible handoff",()=>{
  const tr=new TrafficTracker();
  const send=(at,x,radar=false)=>{
    tr.ingest([{id:"r",xf:x,yl:0,vRel:0,vision:true,radar,lead:1,vLead:15,prob:.93}],at,15);
    return tr.sample(at).find(c=>c.lead===1);
  };
  for(let i=0;i<20;i++)send(i*50,52);
  assert.equal(send(1000,56.3).handoff,true);
  assert.equal(send(1050,54.9).handoff,true);
  assert.equal(send(1100,36,true).handoff,false);
});

test("four-crop mode reserves a slot for a matching sensor target in dense traffic",()=>{
  const others=[10,18,25,34].map(x=>({...box,x,r:x+65,score:.92}));
  const raw=[...others,box];
  assert.equal(cropOrder(raw,526,330,4,[{...car,primary:true}])[0],box);
  assert.equal(raw.at(-1),box);
  assert.equal(cropOrder(raw,526,330,4,[]),raw);
});
test("a probable MPV needs persistent visual and geometric support, independent of the ID",()=>{
  const rear={...box,carrier:true,x:214,r:322,y:122,b:204,
    appearance:[.15,.42,.39,.04],type:null};
  const run=(b,car)=>{
    const f=new CameraFusion();
    for(const t of [0,250,500])tick(f,t,b,[car]);
    return f.history.value(car.id,550);
  };
  assert.equal(run(rear,car),"van");
  assert.equal(run({...rear,carrier:false},car),null);
  assert.equal(run({...rear,x:232,r:304,y:145},car),null);
  assert.equal(run({...rear,x:0,r:105},{...car,yl:5.3}),null);
});

test("several narrow and short estimates keep a nearby hatchback from getting a van mesh",()=>{
  const f=new CameraFusion();
  const b={...box,carrier:true,x:182,r:355,y:98,b:258};
  for (const t of [0,250,500,750,1000])tick(f,t,b,[{...car,xf:3}]);
  assert.equal(f.history.value(8,1050),null);
});

test("two MPV views cannot briefly start an SUV while waiting for confirmation",()=>{
  const f=new CameraFusion();
  const wide={...box,type:"suv",appearance:suv,x:215,r:324,y:125,b:204};
  for (const [idx,carrier] of [true,true,false,false,true].entries()){
    const t=idx*250;
    tick(f,t,{...wide,carrier});
    assert.equal(f.history.value(8,t+100),idx===4?"van":null);
  }
});
test("a disputed pickup crop retains single-frame results without additional geometry evidence",()=>{
  const b={...box,attrs:[0,0,.1,0,.06,.73,0,0,0]};
  delete b.appearance;
  recheck(b,526,2,64,[.02,.1,.2,.3,.5,-1],[...van,-1],van,[...van,-1],van);
  assert.equal(b.type,"van");
  assert.equal(b.appearance,undefined);
  assert.equal(b.carrier,undefined);
});
