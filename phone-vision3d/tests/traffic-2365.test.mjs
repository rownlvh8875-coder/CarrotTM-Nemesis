import test from "node:test";
import assert from "node:assert/strict";
import {CameraFusion} from "../www/assets/camera-fusion.mjs";
import {resizePlanar} from "../www/assets/camera-resize.mjs";
import {roadWidth} from "../www/assets/surface-roads.mjs";
import {overpassFeatures} from "../www/assets/map-network.js";
import {parseSceneryMap} from "../www/assets/map-scenery.js";

const suv={type:"suv",appearance:[.20,.65,.12,.03],bodyReview:[.16,.79,.05],
  rear:{scores:[.15,.76,.07,.02]}};
const van={type:"van",appearance:[.10,.08,.80,.02],bodyReview:[.08,.07,.85],
  rear:{scores:[.09,.01,.89,.01],lowLight:true}};
const distant={type:"car",generic:true,score:.70};
test("alternating detector planes overwrite stale pixels and restore just the padding",()=>{
  const data=new Uint8Array(526*330*4).fill(93);
  const shared=new Float32Array(3*416*416).fill(-1);
  for(const rows of [320,416,320]){
    const size=416*rows, n=416*Math.floor(330*416/526);
    const dst=shared.subarray(0,size*3);
    resizePlanar(data,526,0,0,526,330,416,n/416,dst,false);
    for(let i=0;i<3;i++){
      assert.ok(dst.subarray(i*size,i*size+n).every(x=>x===93));
      assert.ok(dst.subarray(i*size+n,(i+1)*size).every(x=>x===114));
    }
  }
});

function frame(f,at,xf,fields,{id=1,w=2.09,h=1.86,radar=true,lag=120,yl=0}={}) {
  const c={id,xf,yl,radar};
  const s=526*.77/(xf+1.5),x=526*.51-yl*s,b=330*.445+s*1.40;
  const boxes=fields?[{x:x-s*w/2,r:x+s*w/2,b,y:b-s*h,score:.80,id:2,...fields}]:[];
  f.observe([c],boxes,526,330,at,at+lag);
  f.apply([c],at+lag);
  assert.deepEqual([c.xf,c.yl,c.id],[xf,yl,id]);
  return c.vehicleType;
}

test("a shrinking COCO box is not a fresh sedan vote against a measured SUV or van",()=>{
  for(const fields of [suv,van]) for(const step of [250,500]){
    const f=new CameraFusion(),lag=step===250?120:390;
    for(let i=0;i<6;i++)frame(f,i*step,15+i*.72,fields,{lag});
    assert.equal(f.history.value(1,5*step+lag),fields.type);
    for(let i=1;i<=2000/step;i++){
      const type=frame(f,(5+i)*step,18.6+i*step*.003,distant,{h:1.75,lag});
      assert.equal(type,fields.type);
    }
    for(let i=1;i<=15;i++)frame(f,(5+i)*step+2000,24,distant,{h:1.75,lag});
    assert.notEqual(f.history.value(1,20*step+2000+lag),fields.type);
  }
});

test("a missing pair, different ID, unmeasured distance or incompatible size ends the renewal",()=>{
  for(const change of ["gap","new","radar","size","side","reverse"]){
    const f=new CameraFusion();
    for(let i=0;i<6;i++)frame(f,i*250,18.8,suv);
    const id=change==="new"?9:1;
    for(let i=0;i<9;i++){
      const opts={id,radar:change!=="radar",w:change==="size"?1.68:change==="side"?2.9:2.08,h:1.74};
      frame(f,1500+i*250,change==="reverse"?18.2-i*.4:19+i*.4,change==="gap"&&!i?null:distant,opts);
    }
    assert.notEqual(f.history.value(id,3500),"suv",change);
  }
});

test("a strong contradictory rear can still correct an earlier SUV",()=>{
  const f=new CameraFusion();
  for(let i=0;i<6;i++)frame(f,i*250,10,suv);
  const car={type:"car",appearance:[.86,.08,.04,.02],bodyReview:[.9,.08,.02],
    rear:{scores:[.88,.05,.05,.02]}};
  for(let i=0;i<7;i++)frame(f,1500+i*250,10+i*.4,car,{h:1.72});
  assert.equal(f.history.value(1,3100),"car");
});

test("a tall confirmed van tolerates a short truck conflict, never a new truck or an unlimited hold",()=>{
  for(const seed of [true,false]){
    const f=new CameraFusion();
    const run=(i,fields)=>frame(f,i*250,6,fields,{h:2.12});
    for(let i=0;i<6;i++)run(i,seed ? van : null);
    for(let i=6;i<14;i++){
      const type=run(i,{id:7,type:"truck"});
      if(seed)assert.equal(type,"van");
      else assert.notEqual(type,"van");
    }
    for(let i=14;i<30;i++)run(i,{id:7,type:"truck"});
    assert.equal(f.history.value(1,7300),"truck");
  }
});

test("expiry of the last sensor sample clears an old body even when the same ID returns",()=>{
  const f=new CameraFusion();
  const c={id:1,xf:7,yl:0,opacity:1,observation:{at:1250,last:1250,xf:7,yl:0,vx:0,vy:0,radar:true}};
  for(let i=0;i<6;i++)frame(f,i*250,7,suv);
  f.remember([c],1250);
  assert.equal(f.targets(1250,[c])[0].radar,true);
  f.remember([],2100);
  f.apply([c],2100);
  assert.equal(c.vehicleType,null);
});

test("short roofs at the crop boundary cannot overwrite two measured full views with a generic vote",()=>{
  const f=new CameraFusion();
  for(let i=0;i<6;i++)frame(f,i*250,17+i*.25,suv,{w:2.10,h:1.94});
  for(let i=0;i<10;i++){
    const type=frame(f,1500+i*250,19+i*.23,i<3 ? {type:null,score:.46} : distant,
      {w:2.08,h:i<5?1.96:1.49});
    assert.equal(type,"suv");
  }
});

test("a pending job cannot repopulate an expired or recycled sensor ID",()=>{
  for(const recycle of [false,true]){
    const f=new CameraFusion();
    const sample=at=>({id:12,xf:10,yl:0,opacity:1,observation:{at,last:at,xf:10,yl:0,vx:0,vy:0,radar:true}});
    f.remember([sample(1000)],1000);
    const old=f.targets(1140,[sample(1000)]);
    assert.equal(old.length,1);
    f.remember([],1801);
    if(recycle)f.remember([sample(1810)],1810);
    const boxes=[{id:2,score:.85,x:232,r:305,y:130,b:196,...suv}];
    assert.deepEqual(f.observe(old,boxes,526,330,1140,1820),[]);
    assert.equal(f.evidence.has(12),false);
    if(recycle){
      const fresh=f.targets(1810,[sample(1810)]);
      assert.equal(f.observe(fresh,boxes,526,330,1810,1900).length,1);
    }
  }
});

test("repeated low-light sedan labels with strong SUV body evidence on the same stopped rear",()=>{
  const f=new CameraFusion();
  const mixed={type:"car",appearance:[.30,.49,.19,.02],bodyReview:[.24,.67,.09],
    rear:{scores:[.42,.49,.08,.01],lowLight:true}};
  for(let i=0;i<6;i++)frame(f,250*i,4,suv);
  for(let i=0;i<9;i++)
    assert.equal(frame(f,1500+i*250,4,mixed,{w:2.06,h:1.82}),"suv");
  const fresh=new CameraFusion();
  for(let i=0;i<9;i++)
    assert.notEqual(frame(fresh,i*250,4,mixed,{w:2.06,h:1.82}),"suv");
});

test("map width uses complete directional counts only when total lanes and measured width are absent",()=>{
  const tags={highway:"primary","lanes:forward":"2","lanes:backward":"1","lanes:both_ways":"1"};
  assert.equal(roadWidth({tags}),12.8);
  const data=overpassFeatures({elements:[{type:"way",tags,geometry:[{lat:37,lon:127},{lat:37.001,lon:127}]}]});
  const road=parseSceneryMap(data).objects.find(item=>item.kind==="road");
  assert.ok(Math.abs(road.width*Math.cos(37*Math.PI/180)-12.8)<.001);
  assert.equal(roadWidth({...tags,width:"9 m"}),9);
  assert.equal(roadWidth({...tags,lanes:"2"}),6.4);
  for(const invalid of [{"lanes:backward":undefined},{"lanes:forward":-1},{"lanes:both_ways":"bad"},
    {"lanes:forward":"2;3"},{oneway:"yes"},{lanes:"3;4"}])
    assert.equal(roadWidth({...tags,...invalid}),roadWidth({highway:"primary",oneway:invalid.oneway}));
});
