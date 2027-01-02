
import test from "node:test";
import assert from "node:assert/strict";
import {RoadNet,RoadGuide,roadWay,deckPath} from "../www/assets/road-levels.mjs";
import {overpassFeatures} from "../www/assets/map-network.js";
import {parseSceneryMap} from "../www/assets/map-scenery.js";
const road=(net,points,tags={})=>net.add({...roadWay({highway:"motorway",...tags}),scale:1},points,points.map(p=>p.join()));
test("toll notice follows the matched road only",()=>{
  const n=new RoadNet(),g=new RoadGuide();
  road(n,[[0,-20],[0,90],[0,200]]);
  n.tolls=new Map([["0,90",true]]);
  g.update(n,0,0,0,1);
  assert.equal(g.notice(10).text,"요금소 90 m");
  g.state.unsure=true;assert.equal(g.notice(10),null);
  g.reset();g.update(n,0,98,0,1);assert.equal(g.notice(10),null);
});

import {furnitureGeometry} from "../www/assets/map-scenery.js";
import {co as Geometry,Xa as Attribute} from "../www/assets/three-runtime.js";
const pt=(lat,lon=127)=>({lat,lon});
const way=(tags,geometry)=>({type:"way",tags,geometry});
const node=(tags,lat=37.001)=>({type:"node",tags,...pt(lat)});
const scene=(...elements)=>parseSceneryMap(overpassFeatures({elements}));
const line=[pt(37),pt(37.001),pt(37.002)];
test("mapped toll spans the road without invented booths down the centre",()=>{
 const m=scene(way({highway:"motorway",lanes:"3"},line),node({barrier:"toll_booth"}));
 const i=m.objects.find(i=>i.kind==="toll");
 assert.ok(i.span>8);
 const g=furnitureGeometry({Geometry,Attribute},i,.8);
 assert.ok(g.attributes.position.array.every(Number.isFinite));
 assert.equal(scene(way({highway:"primary"},line),node({barrier:"toll_booth"},37.0012)).objects.some(i=>i.kind==="toll"),false);
});

const bridge={highway:"motorway_link",bridge:"yes",layer:"1"};
test("split ramps climb continuously in either point order",()=>{
 const n=new RoadNet();
 const deck=road(n,[[0,0],[0,65]],bridge);
 road(n,[[0,0],[0,-14]],{highway:"motorway_link"});
 road(n,[[0,-120],[0,-14]],{highway:"motorway_link"});
 const path=deckPath(n,deck,1);
 assert.ok(Math.abs(path[0][1]+75)<1e-6);
 assert.ok(path.find(p=>p[1]===-14)[2]>.8);
 assert.ok(path.every((p,i)=>!i||p[2]>=path[i-1][2]));
});

test("a looping ramp reaches the lower deck only at a real join",()=>{
 const n=new RoadNet();
 const high=road(n,[[0,0],[40,0],[40,40],[0,40]],{...bridge,layer:"2"});
 road(n,[[-30,0],[0,0]],bridge);
 const p=deckPath(n,high,1);
 assert.equal(p[0][4],1);assert.equal(p.at(-1)[4],0);
 assert.ok(p.length>20 && p.every((v,i)=>!i||v[4]<=p[i-1][4]));
 road(n,[[0,0],[0,-40]],bridge);
 assert.equal(deckPath(n,high,1)[0].length,4);
});

import {groundDetail} from "../www/assets/map-scenery.js";
test("private service paths stay out of the road matcher, gates require a node",()=>{
 const t={highway:"service",service:"driveway",width:"5"};
 const m=scene(way(t,line),node({barrier:"lift_gate"}),way({...t,layer:"-1"},line));
 assert.equal(m.net.ways.length,0);
 assert.equal(m.count.access,1);
 const i=m.objects.find(i=>i.kind==="access");
 assert.equal(i.gates.length,1);
 assert.ok(groundDetail({Geometry,Attribute},i,.8).attributes.position.array.includes(1));
});

import {Ic as Shape,xl as ShapeGeometry} from "../www/assets/three-runtime.js";
const outline=[pt(37),pt(37.00005),pt(37.00005,127.00003),pt(37,127.00003),pt(37)];
test("only explicit ground stalls get lines",()=>{
 const m=scene(way({amenity:"parking",parking:"surface"},outline),
   way({amenity:"parking",parking:"underground"},outline),
   way({amenity:"parking_space",level:"-1"},outline),way({amenity:"parking_space"},outline));
 assert.equal(m.count.lot,1);assert.equal(m.count.stall,1);
 const draw=kind=>groundDetail({Geometry,Attribute,Shape,ShapeGeometry},m.objects.find(i=>i.kind===kind),.8);
 assert.ok(draw("stall").attributes.position.count>draw("lot").attributes.position.count);
});

import {onAccess,accessView} from "../www/assets/facilities.mjs";
test("low speed view needs the aisle and releases on touch",()=>{
 const i={kind:"access",width:5,rings:[[[0,-10],[0,100]]]},v={};
 assert.ok(onAccess(i,0,2,1));assert.ok(!onAccess(i,5,2,1));
 assert.equal(accessView(v,.05,10,true,true),0);
 const a=accessView(v,.05,2,true,true);
 assert.ok(a>0 && a<.2 && accessView(v,.05,2,true,false)<a);
 assert.equal(accessView(v,.05,2,false,true),0);
});

import {restBody} from "../www/assets/facilities.mjs";
test("stable parked neighbour needs camera and radar, moving cars release immediately",()=>{
 const o={radar:true,vy:.02,last:100};
 const car={observation:o,xf:6,yl:3,vAbs:.03};
 const e={streak:3,lastNamed:"car",at:100,namedAt:100};
 const draw=(extra={},evidence=e)=>{const c={...car,yl:3.02,...extra};restBody(c,evidence,130,1);return c};
 restBody(car,e,110,1);
 assert.equal(draw().yl,3);
 for(const bad of [{vAbs:.5},{lead:1},{marker:true},{observation:{...o,radar:false}},{observation:{...o,lost:true}}])
   assert.equal(draw(bad).yl,3.02);
 assert.equal(draw({},{...e,streak:2}).yl,3.02);
 assert.equal(o.vy,.02);
});

import {garageAhead,garageSignal} from "../www/assets/facilities.mjs";
test("only explicit underground entrance and recent approach arm a loss notice",()=>{
 const m=scene(way({highway:"service",service:"driveway"},line),
   node({amenity:"parking_entrance",parking:"underground"}),node({amenity:"parking_entrance"},37));
 assert.equal(m.entrances.length,1);
 assert.equal(garageAhead([[5,9],[1,-10]],0,0,{scale:1,course:0}),null);
 assert.equal(garageAhead([[1,10]],0,0,{scale:1,course:0}),10);
 const s={};
 assert.equal(garageSignal(s,0,10,true,true),false);
 assert.equal(garageSignal(s,400,null,false,true),false);
 assert.equal(garageSignal(s,1250,null,false,true),true);
 assert.equal(garageSignal(s,1500,null,false,true),false);
});

import {facilityVisible} from "../www/assets/facilities.mjs";
import {SceneryMapLayer,treeExclusions} from "../www/assets/map-scenery.js";
import {aa as Group,$o as Mesh,Fc as Path,Pl as StandardMaterial,Vo as BasicMaterial} from "../www/assets/three-runtime.js";
test("facility budget, garage approach, speed change and GPS loss",()=>{
 const prev=globalThis.document;
 globalThis.document={getElementById:()=>({dataset:{},hidden:true})};
 try{
  const layer=new SceneryMapLayer({Group,Mesh,Geometry,Attribute,Path,Shape,ShapeGeometry,StandardMaterial,BasicMaterial},new Group());
  const map=scene(way({highway:"service",service:"driveway"},line),
    node({amenity:"parking_entrance",parking:"underground"}),
    way({amenity:"parking"},outline),...Array.from({length:35},(_,i)=>way({amenity:"parking_space"},outline.map(p=>pt(p.lat,p.lon+.000065+i*.00004)))));
  layer.use(map,"offline");
  assert.ok(treeExclusions(map.objects,1).length);
  const scan=(y,speed)=>{
    layer.scan({x:map.origin[0],y:map.origin[1]+y,course:0,scale:.8},true,()=>0,speed);
    while(layer.waiting.length)layer.buildWaiting(10);
  };
  scan(0,2);
  assert.equal([...layer.meshes.keys()].filter(i=>i.kind==="stall").length,6);
  scan(map.entrances[0][1]-8,2);
  assert.ok(layer.onAccess && layer.garageDistance<8);
  assert.equal(layer.notice.dataset.kind,"garage");
  layer.wideStreet=true;scan(map.entrances[0][1]-8,2);assert.equal(layer.onAccess,false);
  layer.hidePose();assert.equal(layer.onAccess,false);assert.equal(layer.garageDistance,null);
  scan(0,15);assert.equal(layer.meshes.size,0);
  assert.equal(facilityVisible("stall",NaN,0,false),false);
 }finally{globalThis.document=prev}
});
