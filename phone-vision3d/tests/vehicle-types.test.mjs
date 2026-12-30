import test from "node:test";
import assert from "node:assert/strict";
import {classify,associate,targetsAtFrame,iou,TypeHistory} from "../www/assets/vehicle-types.mjs";
import {vehicleBody} from "../www/assets/vehicle-bodies.mjs";

const base={x:201,y:144,r:325,b:237,id:2,score:.88};
const attrs=(idx,p)=>Array.from({length:9},(_,i)=>i===idx?p:0);
const car={id:"r42",xf:8.5,yl:0,opacity:1};
const project=(type="car",x=268,w=81,h=66,b=204)=>
  ({x:x-w/2,r:x+w/2,y:b-h,b,type,score:.85});

test("rejects bonnet reflections, clutter, small objects and low confidence",()=>{
  assert.equal(classify(base,526,330),"car");
  for (const change of [{y:242,b:325},{score:.32},{x:321},{b:344},{id:1},{y:15,b:75}])
    assert.equal(classify({...base,...change},526,330),null);
  assert.equal(iou(base,base),1);
  assert.equal(iou(base,{...base,x:340,r:377}),0);
});

test("van and SUV need a clear image and stronger type scores",()=>{
  const label=(idx,p,extra={})=>classify({...base,...extra,attrs:attrs(idx,p)},526,330);
  assert.equal(label(2,.97),"van");
  assert.equal(label(4,.98),"van");
  assert.equal(label(1,.86),"suv");
  assert.equal(label(2,.88),null);
  assert.equal(label(2,.99,{x:0}),null);
  assert.equal(label(7,.94),null);
  assert.equal(label(7,.95,{id:7}),"truck");
  assert.equal(label(6,.96,{id:5,score:.56}),"bus");
  assert.equal(label(0,0,{id:3}),"bike");
});

test("association never creates a vehicle or mutates its range",()=>{
  const before={...car};
  const box=project();
  assert.equal(associate([], [box],526,330).length,0);
  assert.equal(associate([car], [box],526,330)[0].id,car.id);
  assert.deepEqual(before,car);
  assert.equal(associate([car],[box],330,526).length,0);
  assert.equal(associate([car],[project("car",420)],526,330).length,0);
  assert.equal(associate([car],[project("car",269,81,66,272)],526,330).length,0);
});

test("rejects ambiguous pairs and matches distinct lanes one-to-one",()=>{
  const match=(cars,boxes)=>associate(cars,boxes,526,330).map(m=>m.id);
  const left={...car,id:"left",yl:3.5};
  assert.deepEqual(match([left,car],[project("car",126),project()]),["left","r42"]);
  assert.deepEqual(match([car,{...car,id:"double",yl:.06}],[project()]),[]);
  assert.deepEqual(match([car],[project(),project("van",272)]),[]);
});

test("heavy shape requires corroborating range, size and complete edges",()=>{
  const label=box=>associate([car],[box],526,330)[0]?.type;
  assert.equal(label(project("truck",268,103,145)),"heavy");
  assert.equal(label(project("truck",268,80,103)),"truck");
  assert.equal(label(project("truck",268,103,203)),"truck");
  assert.equal(label(project("bus",268,106,143)),"bus");
  assert.equal(label({...project("truck",268,103,145),score:.60}),"truck");
});

test("range-only, roadside, fading, rear and distant tracks are not candidates",()=>{
  const omit=[{rangeOnly:true},{marker:true},{opacity:.29},{xf:-3},{xf:49},{yl:13},{yl:NaN}];
  assert.deepEqual(targetsAtFrame([car,...omit.map(x=>({...car,...x}))]),[{id:"r42",xf:8.5,yl:0}]);
});

test("duplicate, old and slow frames cannot confirm a class",()=>{
  const h=new TypeHistory(), item={id:"a",type:"bus"};
  h.observe([item,item,item],100,300);
  h.observe([item],100,300);
  h.observe([item],80,300);
  h.observe([item],150,855);
  h.observe([item],500,800);
  assert.equal(h.value("a",810),null);
  h.observe([item],900,1200);
  assert.equal(h.value("a",1200),"bus");
  assert.equal(h.value("b",1200),null);
  assert.equal(h.value("a",1901),null);
});

test("type stays on one track through a brief class conflict and clears on reset",()=>{
  const h=new TypeHistory();
  const vote=(at,type)=>h.observe([{id:5,type}],at,at+80);
  for(const t of [0,250,500]) vote(t,"van");
  assert.equal(h.value(5,601),null);
  vote(750,"van");
  vote(1000,"truck");
  assert.equal(h.value(5,1300),"van");
  for(const t of [1250,1500,1750]) vote(t,"truck");
  assert.equal(h.value(5,1850),"truck");
  h.clear();
  assert.equal(h.value(5,1850),null);
});

test("all typed meshes have finite geometry and retain the rear bumper anchor",()=>{
  for(const type of ["van","bus","truck","heavy","suv","bike"]) {
    const {parts,length}=vehicleBody(type);
    assert.ok(parts.some(p=>p.name==="Body"));
    let rear=-Infinity,front=0;
    for (const {geometry} of parts) {
      const {position,normal}=geometry.attributes;
      assert.equal(position.count,normal.count);
      assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
      geometry.computeBoundingBox();
      rear=Math.max(rear,geometry.boundingBox.max.z);
      front=Math.min(front,geometry.boundingBox.min.z);
      geometry.dispose();
    }
    assert.ok(Math.abs(rear)<.1 && Math.abs(front+length)<.1,type);
  }
});
