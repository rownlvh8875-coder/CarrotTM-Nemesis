import test from "node:test";
import assert from "node:assert/strict";
import {CameraTracks} from "../www/assets/camera-tracks.mjs";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";

const van={type:"van",appearance:[.10,.08,.80,.02],bodyReview:[.08,.07,.85],
  rear:{scores:[.09,.01,.89,.01],lowLight:true}};
const suv={type:"suv",appearance:[.31,.48,.17,.04],bodyReview:[.51,.48,.01],
  rear:{scores:[.42,.53,.04,.01]}};
const target={id:7,xf:4.2,yl:0};
function view(c,w,h,fields) {
  const s=526*.77/(c.xf+1.5),x=526*.51-c.yl*s,b=330*.445+s*1.40;
  return {x:x-s*w/2,r:x+s*w/2,b,y:b-h*s,score:.80,id:2,...fields};
}
function observe(f,c,at,b,lag=120){
  f.observe([c],b?[b]:[],526,330,at,at+lag);
  const copy={...c};
  f.apply([copy],at+lag);
  assert.deepEqual([copy.xf,copy.yl],[c.xf,c.yl]);
  return copy.vehicleType;
}

test("a pedestrian hiding opposite sides of an SUV does not move the optical prediction",()=>{
  const o=new CameraTracks();
  const run=(at,x,r,type=suv)=> {
    const box={id:2,x,r,y:144,b:215,score:.82,...type};
    return o.update([box],526,330,at).get(box);
  };
  let track;
  for(const at of [0,250,500,750])track=run(at,240,330);
  assert.equal(run(1000,272,330),track);
  assert.equal(run(1250,238,300,{type:null,score:.39}),track);
  assert.equal(run(1500,240,330),track);
  assert.equal(track.views.filter(v=>v.at>=1000 && v.at<1500).length,0);
});

test("partial observations cannot join an ambiguous crossing or outlive a full view",()=>{
  const o=new CameraTracks(),b={id:2,x:240,r:330,y:144,b:215,score:.8,...van};
  let track;
  for(const at of [0,250,500,750])track=o.update([b],526,330,at).get(b);
  const half={...b,x:269};
  o.update([half],526,330,1000);
  const a={...b},c={...b,r:331},links=o.update([a,c],526,330,1250);
  assert.notEqual(links.get(a),track);
  assert.notEqual(links.get(c),track);
  assert.notEqual(o.update([b],526,330,2400).get(b),track);
});

test("strong rear evidence survives a few centimetres of range jitter on a close van",()=>{
  for(const step of [250,500]){
    const f=new CameraFusion();
    const result=[2.12,2.08,2.04,1.98,1.96,1.97,2.01,1.99].map((w,i)=>
      observe(f,target,i*step,view(target,w,1.73,van),step===500?390:120));
    assert.ok(result.slice(2).every(v=>v==="van"),result.join(","));
    assert.equal(f.history.value(7,step*7+1600),null);
  }
});

test("three small projections on a receding boxy car veto weak van votes",()=>{
  const f=new CameraFusion(),types=[];
  const weak={type:"van",appearance:[.18,.14,.44,.24],rear:{scores:[.22,.08,.68,.02]}};
  const widths=[1.65,1.69,1.75,1.72,1.98,2.03,1.82,1.8];
  for(const [i,w] of widths.entries()){
    const c={...target,xf:6+i*.65};
    const b=view(c,w,i<4?1.5:1.69,i<2?{type:"car"}:weak);
    types.push(observe(f,c,250*i,b));
  }
  assert.ok(!types.includes("van"),types.join(","));
});

test("a short, broad side view cannot turn a compact car into a tall SUV",()=>{
  const f=new CameraFusion(),c={...target,xf:3.8};
  const low={...suv,rear:{scores:[.58,.36,.05,.01]},appearance:[.24,.58,.18,0]};
  for(let i=0;i<9;i++)assert.notEqual(observe(f,c,i*250,view(c,2.9,1.29,low)),"suv");
});

test("alternating sedan votes cannot immediately undo a tall, consistent SUV rear",()=>{
  for(const step of [250,500]){
    const f=new CameraFusion(),c={...target,xf:7};
    const types=["suv","suv","car","suv","suv","car","suv"].map((type,i)=>
      observe(f,c,step*i,view(c,2.07,1.93,{...suv,type,appearance:[.50,.34,.13,.03]}),step===500?390:120));
    assert.equal(types[4],"suv");
    assert.equal(types[6],"suv");
  }
});

test("box height alone, an unconfirmed lamp or a new sensor id is insufficient",()=>{
  const f=new CameraFusion();
  for(let i=0;i<5;i++)observe(f,target,i*250,view(target,2.05,1.88,van));
  assert.equal(f.history.value(7,1100),"van");
  const other={...target,id:9};
  assert.equal(observe(f,other,1250,view(other,2.05,1.88,van)),null);
  const g=new CameraFusion();
  for(let i=0;i<6;i++){
    const b=view(target,2.15,1.92,{type:null,rear:{scores:[.15,.12,.7,.03],lamp:false}});
    assert.equal(observe(g,target,i*250,b),null);
  }
});

test("an occluded roof carries no new sedan vote and the restored full box stays on track",()=>{
  const o=new CameraTracks(),c={...target,xf:7},full=view(c,2.10,1.94,van);
  let t;
  for(const at of [0,250,500,750]) t=o.update([full],526,330,at).get(full);
  const roof={...full,type:"car",y:full.b-(full.b-full.y)*.50};
  assert.equal(o.update([roof],526,330,1000).get(roof),t);
  assert.equal(t.views.at(-1).at,750);
  assert.equal(o.update([full],526,330,1250).get(full),t);
});

test("a new narrow target cannot inherit the strong close van exemption",()=>{
  const f=new CameraFusion();
  for(let i=0;i<8;i++)observe(f,target,i*250,view(target,1.77,1.66,van));
  assert.notEqual(f.history.value(7,1800),"van");
});

test("repeating tiny low-confidence distant boxes does not force sedan on a tall vehicle",()=>{
  const f=new CameraFusion(),c={...target,xf:24};
  for(let i=0;i<6;i++){
    assert.equal(observe(f,c,250*i,view(c,2.45,1.74,{type:"car",generic:true,score:.57})),null);
  }
  for(let i=6;i<10;i++)observe(f,c,i*250,view(c,1.9,1.45,{type:"car",generic:true}));
  assert.equal(f.history.value(7,2300),"car");
});

test("one masked SUV view at 2 Hz can recover only on the same well-aligned track",()=>{
  const c={...target,xf:8};
  for(const moved of [false,true]){
    const f=new CameraFusion();
    const good={...suv,appearance:[.19,.71,.08,.02],bodyReview:[.22,.74,.04]};
    for(let i=0;i<6;i++)observe(f,c,i*500,view(c,2.16,1.76,good),390);
    observe(f,c,3000,view(c,2,1.74,{type:null,score:.37}),390);
    const next=moved?{...c,id:15}:c;
    const back=observe(f,next,3500,view(next,2.15,1.72,{...suv,appearance:[.58,.28,.11,.03]}),390);
    assert.equal(back,moved?null:"suv");
  }
});

test("at 2 Hz one high-confidence partial roof does not break a continuous van track",()=>{
  const f=new CameraFusion(),c={...target,xf:6};
  const inputs=[1.89,1.92,1.90,1.86,1.22,1.9,1.87];
  const values=inputs.map((h,i)=>observe(f,c,i*500,view(c,2.25,h,van),390));
  assert.ok(values.slice(2).every(t=>t==="van"),values.join(","));
});

test("several high square rear views can outvote weak sedan scores but not carrier evidence",()=>{
  for(const carrier of [false,true]){
    const f=new CameraFusion(),c={...target,xf:7};
    const base={appearance:[.48,.33,.27,-.08],bodyReview:[.58,.39,.03],
      rear:{scores:[.54,.28,.16,.02]},carrier};
    const seq=["suv","car","suv","suv","car","suv","suv"];
    const labels=seq.map((type,i)=>observe(f,c,i*250,view(c,2.09,1.97,{...base,type})));
    if(carrier)assert.ok(!labels.includes("suv"));
    else assert.equal(labels.at(-1),"suv");
  }
});

test("renew a small side profile only with repeated aligned passenger-car evidence",()=>{
  for(const uncertain of [false,true]){
    const f=new CameraFusion(),c={...target,xf:3.8};
    const fields={...suv,rear:{scores:uncertain?[.18,.70,.11,.01]:[.54,.39,.06,.01]}};
    for(let i=0;i<6;i++){
      const label=observe(f,c,i*250,view(c,2.84,1.29,fields));
      if(i<2 || uncertain)assert.equal(label,null);
      else if(i>=4)assert.equal(label,"car");
    }
  }
});

test("shortened night boxes can only renew a recently measured van of the same width",()=>{
  const c={...target,xf:7},f=new CameraFusion();
  for(let i=0;i<6;i++)observe(f,c,i*250,view(c,2.1,1.95,van));
  const clipped={type:"car",appearance:[.42,.15,.36,.07],bodyReview:[.61,.20,.19],
    rear:{scores:[.52,.09,.37,.02],lowLight:true}};
  const first=[];
  for(let i=0;i<5;i++){
    const next={...c,xf:7.3+i*.6};
    first.push(observe(f,next,1500+250*i,view(next,2.14,1.26,clipped)));
  }
  assert.ok(first.every(v=>v==="van"),first.join(","));
  for(let i=0;i<12;i++)observe(f,c,2750+250*i,view(c,2.14,1.26,clipped));
  assert.notEqual(f.history.value(c.id,5600),"van");
  const fresh=new CameraFusion();
  for(let i=0;i<8;i++)
    assert.notEqual(observe(fresh,c,250*i,view(c,2.14,1.26,clipped)),"van");
});

test("a disputed appearance vote cannot flip three successive classified rear views",()=>{
  for(const [type,appearance] of [["suv",[.57,.29,.12,.02]],["car",[.32,.57,.10,.01]]]){
    const f=new CameraFusion(),c={...target,xf:8};
    for(let i=0;i<7;i++){
      const b=view(c,2.15,1.82,{type,appearance});
      const out=observe(f,c,i*250,b);
      if(i>=4)assert.equal(out,type);
    }
  }
});
