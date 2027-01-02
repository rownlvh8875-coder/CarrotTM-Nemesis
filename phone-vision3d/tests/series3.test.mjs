
import test from "node:test";
import assert from "node:assert/strict";
import { roadLift, gradeCue } from "../www/assets/fsd-look.mjs";
test("camera-relative road rise is bounded and rejects conflicting lane slopes",()=>{
  const l={x:[6,14,22,30,38],z:[1,1,1,.6,.2]};
  const m={laneLines:[null,l,l],laneLineProbs:[0,.95,.92]};
  const g=gradeCue(m);
  assert.ok(g>0);
  assert.equal(roadLift(5,g),0);
  assert.ok(roadLift(30,g)<roadLift(60,g));
  assert.ok(roadLift(200,g)<=1.65);
  m.laneLines[2]={...l,z:[1,1,1,1,1]};
  assert.equal(gradeCue(m),0);
});

import { PassageLayer } from "../www/assets/passage-layer.js";
test("vary lighting with both tunnel mouths, never with the clipped mesh length",()=>{
  const l=Object.create(PassageLayer.prototype);
  Object.assign(l,{portalSpan:{},mesh:{geometry:{setDrawRange(){}}}});
  for(const k of ["coords","positions","tints"])l[k]={setXYZ(){},clearUpdateRanges(){},addUpdateRange(){}};
  l.draw(4,-340,80,{center:()=>0});
  assert.equal(l.portalSpan.value,420);
});

import { railInset } from "../www/assets/road-levels.mjs";
test("bridge rail remains narrow even on a wide carriageway",()=>{
 for (const half of [3,6,12,18]) assert.ok(Math.abs(railInset(half)*half-.32)<1e-6);
 assert.ok(railInset(1)<=.14);
});

import { axleAngle } from "../www/assets/car-finish.mjs";
test("passenger wheel angle is symmetric and limited to plausible curves",()=>{
 assert.equal(axleAngle(20,0,.33,4.8),.13);
 assert.equal(axleAngle(20,.33,0,4.8),-.13);
 for(const row of [[0,0,.1,4],[10,0,1,4],[6,0,.2,12],[20,NaN,0,4]])assert.equal(axleAngle(...row),0);
});

import { obscuredRears } from "../www/assets/camera-fusion.mjs";
test("near cut-in with strong range evidence vetoes rear size only",()=>{
 const behind={id:1,cost:.2,box:{x:50,r:100,y:20,b:80,score:.95}};
 const near={id:2,cost:.4,box:{x:75,r:140,y:45,b:115,score:.8}};
 const targets=[{id:1,xf:23},{id:2,xf:11}];
 const blocked=()=>[...obscuredRears([behind,near],targets)];
 assert.deepEqual(blocked(),[1]);
 near.bridge=true;assert.deepEqual(blocked(),[]);
 near.bridge=false;targets[1].xf=22;assert.deepEqual(blocked(),[]);
 targets[1].xf=11;near.box.x=99;assert.deepEqual(blocked(),[]);
});

import { crossingGeometry } from "../www/assets/surface-roads.mjs";
test("mapped stop lines are continuous, two-line crossings have two borders",()=>{
 const engine={Attribute:class{constructor(data){this.data=data}},Geometry:class{setAttribute(k,v){this[k]=v} setIndex(i){this.i=i}}};
 const line={rings:[[[0,0],[5,0],[10,0]]],center:[5,0],step:.86,width:3};
 const stop=crossingGeometry(engine,{...line,width:.38,stopLine:true});
 assert.equal(stop.i.length,12);
 assert.ok(stop.position.data.every(Number.isFinite));
 assert.equal(crossingGeometry(engine,{...line,linesOnly:true}).i.length,24);
 assert.ok(crossingGeometry(engine,line).i.length>24);
});

import { frontageCode } from "../www/assets/scene-light.mjs";
test("balconies leave blank walls, narrow faces and shops intact",()=>{
 assert.equal(frontageCode(0,true,12,8),0);
 assert.equal(frontageCode(1,false,6,2),1);
 assert.equal(frontageCode(1,false,6,8),1.45);
 assert.equal(frontageCode(2,true,8,4),2.25);
});

import {parseSceneryMap} from "../www/assets/map-scenery.js";
test("surface water requires a closed and uncovered footprint",()=>{
 const ring=[[127,37],[127.001,37],[127.001,37.001],[127,37]];
 const feature=(coordinates,properties={})=>({type:"Feature",geometry:{type:"Polygon",coordinates:[coordinates]},properties:{natural:"water",...properties}});
 const map=parseSceneryMap({type:"FeatureCollection",features:[feature(ring),feature(ring.slice(0,-1)),feature(ring,{covered:"yes"})]});
 assert.equal(map.objects.length,1);assert.equal(map.objects[0].kind,"water");
});

import {review} from "../www/assets/signal-review.mjs";
test("offline signal research counts repeated candidates once and breaks on a new junction",async()=>{
 const photos=[70,65,60,55,50,100,95,90,85,80,null,50,45];
 const raw=photos.map((junction,i)=>JSON.stringify({t:i*.5,service:"signalPicture",decoded:{junction,mapped:true}})).join("\n");
 const result=await review(new Blob([raw]),()=>"green");
 assert.equal(result.photos,13);
 assert.deepEqual(result.runs,{red:0,green:2,amber:0});
});

import {candidate} from "../www/assets/signal-study.mjs";
test("street reflections and multiple lamp rows cannot assert a colour",()=>{
 function lamps(background,rows) {
   const image=new Uint8Array(320*100*4).fill(background);
   for(const row of rows) for(const x of [136,182])
     for(let i=0;i<4;i++)for(let j=0;j<4;j++) image.set([225,81,55,255],4*((row+j)*320+x+i));
   return candidate(image,320,100);
 }
 assert.equal(lamps(30,[35]),"red");
 assert.equal(lamps(217,[35]),null);
 assert.equal(lamps(15,[31,64]),null);
});

import {curvePreview,laneGlance} from "../www/assets/drive-view.mjs";
test("lookahead is bounded by samples and lane changes ease to neutral",()=>{
 const seen=[];
 assert.ok(curvePreview(x=>{seen.push(x);return x*.005},31,25)>0);
 assert.equal(Math.max(...seen),25);
 assert.ok(curvePreview(x=>x<15?0:x<26?.12:-.12,20,40)>0);
 assert.equal(curvePreview(()=>NaN,10,22),0);
 const v={};laneGlance(v,.5,true,1);assert.ok(v.glance>0 && v.glance<=.0641);
 for(let i=0;i<160;i++)laneGlance(v,.03,false,2);
 assert.ok(Math.abs(v.glance)<.001);
});

import {bendScene} from "../www/assets/fsd-look.mjs";
test("steady frames skip the scene walk while late nested groups still bend",()=>{
 let visits=0;
 const node=()=>({children:[],addEventListener(k,fn){this.onadd=fn},
   add(child){child.parent=this;this.children.push(child);this.onadd?.({child})},
   traverse(f){visits++;f(this);for(const c of this.children)c.traverse(f)}});
 const scene=node(), grade={value:.4};
 bendScene(scene,grade);
 for(let n=0;n<100;n++)bendScene(scene,grade);
 assert.equal(visits,1);
 const group=node(), mesh=node();
 scene.add(group);group.add(mesh);
 mesh.material={customProgramCacheKey:()=>"unit",onBeforeCompile(){}};
 bendScene(scene,grade);
 assert.equal(visits,3);
 const shader={uniforms:{},vertexShader:"#include <project_vertex>"};
 mesh.material.onBeforeCompile(shader,{});
 assert.equal(shader.uniforms.roadLiftGrade,grade);
 assert.match(shader.vertexShader,/roadAhead/);
 const later=node();group.add(later);bendScene(scene,grade);
 assert.equal(visits,4);
});

import {overpassFeatures} from "../www/assets/map-network.js";
const mapLine=(tags,pts)=>({type:"way",tags,geometry:pts.map(([lon,lat])=>({lon,lat}))});
test("water combines banks around islands and omits waterways without measured width",()=>{
 const pts=[[127,37],[127.01,37],[127.01,37.01],[127,37.01],[127,37]];
 const member=(role,p)=>({...mapLine({},p),role});
 const lake={type:"relation",tags:{natural:"water"},members:[
   member("outer",pts.slice(0,3)),member("outer",pts.slice(2)),
   member("inner",[[127.002,37.002],[127.004,37.002],[127.004,37.004],[127.002,37.002]])]};
 const creek=width=>mapLine({waterway:"stream",width},pts.slice(0,2));
 const result=parseSceneryMap(overpassFeatures({elements:[lake,creek("6 m"),creek(null)]}));
 assert.equal(result.objects.length,2);
 assert.equal(result.objects[0].rings.length,2);
 assert.ok(result.objects[1].width>6);
});

import {coastPolygon} from "../www/assets/map-network.js";
test("shore clips to tile, sea stays right and incomplete coast stays hidden",()=>{
 const box=[1,1,3,3], north=[{lon:2,lat:0},{lon:2,lat:2},{lon:2,lat:4}];
 const east=coastPolygon([north.slice(1),north.slice(0,2)],box);
 assert.ok(east.every(([x])=>x>=2) && east.some(([x])=>x===3));
 assert.ok(coastPolygon([north.slice().reverse()],box).every(([x])=>x<=2));
 assert.equal(coastPolygon([north.slice(0,2)],box),null);
 assert.equal(coastPolygon([north,[{lon:1.5,lat:0},{lon:1.5,lat:4}]],box),null);
 const map=overpassFeatures({elements:[{type:"way",tags:{natural:"coastline"},geometry:north}]},[1.995,1.995,2.005,2.005]);
 assert.ok(parseSceneryMap(map).objects[0].marine);
});

import {RoadNet,RoadGuide,roadWay,structureNotice} from "../www/assets/road-levels.mjs";
function roadFixture(){
 const net=new RoadNet(),guide=new RoadGuide();
 const add=(pts,tags={})=>net.add({...roadWay({highway:"primary",...tags}),scale:1},pts,pts.map(x=>x.join()));
 add([[0,-30],[0,120]]);
 return {add,see:()=>{guide.update(net,0,0,0,1);return structureNotice(guide,15)}};
}
test("distinguish my underpass, crossing above me and separate side tunnel",()=>{
 const a=roadFixture();a.add([[0,120],[0,200]],{tunnel:"yes",name:"동쪽지하차도"});
 assert.match(a.see().text,/동쪽지하차도.*120 m/);
 const b=roadFixture();b.add([[-40,75],[40,75]],{bridge:"yes",layer:"1"});
 assert.equal(b.see().type,"over");
 const c=roadFixture();c.add([[55,10],[55,150]],{tunnel:"yes",name:"산터널"});
 assert.equal(c.see().text,"주변 · 오른쪽 산터널");
});

import {structureLabel} from "../www/assets/passage-layer.js";
test("structure labels retain the type and leave room for live distances",()=>{
 assert.equal(structureLabel(5,"남쪽지하차도"),"남쪽지하차도");
 assert.equal(structureLabel(4,"동쪽"),"터널 동쪽");
 assert.equal(structureLabel(5,""),"지하차도");
 assert.ok(structureLabel(4,"길".repeat(45)).length<=16);
});

import {exitBoard} from "../www/assets/road-dressing.mjs";
test("exit board uses only unambiguous signed destination and branch reference",()=>{
 const e={point:[0,45],type:"exit",side:"왼쪽",distance:45,destination:"동쪽;서쪽",refText:"46",major:true};
 const s={level:0,way:{kind:"primary"},events:[e]};
 assert.equal(exitBoard(s).name,"동쪽");
 assert.equal(exitBoard(s).ref,"46");
 assert.equal(exitBoard(s).dir,-1);
 assert.equal(exitBoard({...s,unsure:true}),null);
 assert.equal(exitBoard({...s,events:[e,{...e,distance:48}]}),null);
 assert.equal(exitBoard({...s,events:[{...e,destination:null}]}),null);
});

import {signReading} from "../www/assets/road-levels.mjs";
test("only directed simple sign values on the traversed road are used",()=>{
 const sign={"traffic_sign:forward":"KR:224[60]"};
 assert.equal(signReading(sign,1,0).text,"60");
 assert.equal(signReading(sign,-1,0),null);
 assert.equal(signReading({...sign,maxspeed:"80"},1,1),null);
 assert.equal(signReading({...sign,"maxspeed:conditional":"30 @ school"},1,1),null);
 assert.equal(signReading({traffic_sign:"KR:133"},1,0),null);
 assert.equal(signReading({traffic_sign:"KR:133"},1,1).kind,"warning");
});

import {furnitureGeometry} from "../www/assets/map-scenery.js";
test("lamp and low barrier geometry is bounded and ignores elevated lights",()=>{
 const light={type:"node",lon:127,lat:37,tags:{highway:"street_lamp",height:94}};
 const map=parseSceneryMap(overpassFeatures({elements:[light,{...light,tags:{...light.tags,bridge:"yes"}},
  mapLine({barrier:"guard_rail"},[[127.001,37],[127.001,37.0007]])]}));
 assert.equal(map.count.lamp,1);
 assert.equal(map.objects[0].height,12);
 assert.ok(map.objects.some(i=>i.kind==="rail"));
 const engine={Attribute:class{constructor(a){this.array=a}},Geometry:class{setAttribute(k,v){this[k]=v} setIndex(i){this.i=i}}};
 for(const obj of map.objects) {
   const g=furnitureGeometry(engine,obj,1);
   assert.ok(g.position.array.every(Number.isFinite));
   assert.equal(g.color.array.length,g.position.array.length);
 }
});

import {groundDetail} from "../www/assets/map-scenery.js";
test("only surface tracks, embankments and closed islands enter the layer",()=>{
 const line=[[127,37],[127.0001,37.0001]];
 const island={"area:highway":"traffic_island"};
 const result=parseSceneryMap(overpassFeatures({elements:[mapLine({railway:"rail"},line),
 mapLine({railway:"rail",layer:"1"},line),mapLine({man_made:"embankment"},line),
 mapLine(island,line),mapLine(island,[...line,[127.0001,37],line[0]])]}));
 assert.deepEqual(result.objects.map(x=>x.kind),["track","bank","island"]);
 const engine={Attribute:class{constructor(a){this.array=a}},Geometry:class{setAttribute(k,v){this[k]=v}setIndex(i){this.i=i}}};
 const g=groundDetail(engine,result.objects[0],.8);
 assert.equal(g.i.length,18);
 assert.ok(g.position.array.every(Number.isFinite));
});

import {signShapes} from "../www/assets/signal-study.mjs";
test("offline shapes reject solid lamps and plain boards",()=>{
 const data=new Uint8Array(320*120*4);
 for(let y=0;y<120;y++)for(let x=0;x<320;x++){
  if(Math.hypot(x-30,y-30)<=16)data.set([220,25,28,255],4*(320*y+x));
  if(x>80&&x<180&&y>20&&y<56)data.set([12,109,72,255],4*(320*y+x));
 }
 assert.deepEqual(signShapes(data,320,120),{round:false,board:false});
 for(let y=0;y<120;y++)for(let x=0;x<320;x++)
   if(Math.hypot(x-30,y-30)<12 || x>100&&x<155&&y>30&&y<42)data.set([231,231,231,255],4*(320*y+x));
 assert.deepEqual(signShapes(data,320,120),{round:true,board:true});
});

import { areaMetadata, sceneRank } from "../www/assets/map-store.js";
test("automatic scenery upgrades only to a richer schema",()=>{
  const data=overpassFeatures({elements:[mapLine({highway:"primary"},[[127,37],[127,37.002]])]});
  const meta=areaMetadata({autoFetched:true,data});
  assert.equal(sceneRank(meta),3);
  assert.equal(sceneRank({roadLevels:true,sceneRevision:true}),2);
  assert.equal(sceneRank({roadLevels:true}),1);
  assert.equal(sceneRank({sceneRevision:true}),0);
  assert.equal(sceneRank(null),0);
});
test("nearby structure index skips ordinary roads and holds original references",()=>{
 const net=new RoadNet();
 for(let i=0;i<500;i++)net.add(roadWay({highway:"primary"}),[[i,0],[i,50]],["a"+i,"b"+i]);
 const bridge=net.add(roadWay({highway:"primary",bridge:"yes",layer:"1"}),[[0,25],[500,25]],["x","y"]);
 assert.equal(net.structures.length,1);
 assert.equal(net.structures[0],bridge);
});

import {treeExclusions} from "../www/assets/map-scenery.js";
test("decorative trees stay off the river including half its surveyed width",()=>{
 const boxes=treeExclusions([{kind:"water",width:44,rings:[[[-32,0],[-32,90]]]}],1);
 assert.deepEqual(boxes,[[-56,-24,-8,114]]);
 const rail=treeExclusions([{kind:"track",rings:[Array.from({length:2048},(_,i)=>[10,i])]}],1);
 assert.equal(rail.length,8);
 assert.equal(rail.at(-1)[3],2050.5);
});

import {localWater} from "../www/assets/map-network.js";
test("river cropping retains islands inside a tile and discards remote holes",()=>{
 const box=[1,1,3,3];
 const rect=(x,y,d)=>[[x,y],[x+d,y],[x+d,y+d],[x,y+d],[x,y]];
 const island=rect(1.5,1.5,.5);
 const original=[rect(0,0,9),island,rect(7,7,1)];
 const cropped=localWater(original,box);
 assert.deepEqual(cropped[1],island);
 assert.equal(cropped.length,2);
 assert.equal(cropped[0].length,5);
 assert.ok(cropped[0].every(([x,y])=>[1,3].includes(x)&&[1,3].includes(y)));
 assert.equal(localWater([original[2]],box),null);
 assert.deepEqual(original[0],rect(0,0,9));
});
test("a winding coastline can form two distinct bays in one tile",()=>{
 const path=[[0,2.7],[1.5,2.6],[0,2.4],[0,0],[2,0],[2,1.4],[4,1.4]];
 const polygons=coastPolygon([path.map(([lon,lat])=>({lon,lat}))],[1,1,3,3],true);
 assert.equal(polygons.length,2);
 assert.ok(polygons.some(poly=>poly.every(([x,y])=>y>2)));
 assert.ok(polygons.some(poly=>poly.every(([x,y])=>x>=2 && y<=1.4)));
});

import {SimulationMap,onTownStreet,structurePreview} from "../www/assets/simulation-map.js";
test("one simulation alternates town, turns and rotary, revisiting the river and both portals",()=>{
 const map = new SimulationMap(()=>0,[5.85,-5.85]);
 for(const base of [0,1056,2112,3168]){
   const section=base/1056%3;
   const visit=at=>{
     const s=base+at;
     map.pose({s,d:0,vd:0,v:25});
     return structurePreview({ego:{s}});
   };
   if(section)assert.equal(visit(100).tunnel,null);
   else assert.equal(visit(100).tunnel.underpass,false);
   assert.equal(onTownStreet(base+100),false);
   assert.equal(visit(300).tunnel,null);
   assert.equal(onTownStreet(base+300),!section);
   if(section===1){
     const crossings=map.map.objects.filter(o=>o.kind==='crossing');
     assert.equal(crossings.length,8);
     assert.equal(new Set(crossings.map(o=>o.center.join(','))).size,8);
   }
   else if(section===2)assert.ok(map.map.objects.some(o=>o.kind==='island'));
   else {
   assert.equal(map.map.net.signs.get("m"+(base+308)).traffic_sign,"KR:133");
   for(const k of ["crossing","deck","lamp","island","track","bank"])assert.ok(map.map.objects.some(o=>o.kind===k),k);
   }
   visit(500);
   assert.ok(map.map.objects.some(o=>o.marine));
   assert.ok(map.map.objects.some(o=>o.kind==="rail"));
   assert.ok(visit(750).bridge>0);
   assert.ok(map.map.objects.some(o=>o.kind==="water"&&!o.marine));
   assert.equal(onTownStreet(base+750),false);
   assert.equal(visit(1005).tunnel.underpass,true);
   assert.equal(visit(1045).bridge,0);
 }
});

import {driveFrame as portraitFrame} from "../www/assets/drive-view.mjs";
test("portrait drive framing keeps the lower road visible without changing reverse",()=>{
 assert.equal(portraitFrame(412,892).rise,892*.13);
 assert.equal(portraitFrame(412,892,0).rise,0);
 assert.equal(portraitFrame(892,412).zoom,1);
});

import {portalExposure} from "../www/assets/passage-layer.js";
test("exit light eases at both ends of the portal and cannot overshoot",()=>{
 assert.equal(portalExposure(-1),0);assert.equal(portalExposure(19),1);
 assert.ok(portalExposure(1)<.01 && portalExposure(17)>.99);
 for(let d=0;d<20;d+=.25)assert.ok(portalExposure(d)<=portalExposure(d+.25));
});

import {shadeGeometry as bridgeShade} from "../www/assets/scene-light.mjs";
import {co as DeckGeometry,Xa as DeckAttribute} from "../www/assets/three-runtime.js";
test("shadow tracks the deck taper and only uses rendered pier locations",()=>{
 const d={kind:"deck",raise:1,width:12,rings:[[[0,0,1,1],[0,20,1,.5]]],piers:[[0,8]]};
 const geom=bridgeShade({Geometry:DeckGeometry,Attribute:DeckAttribute},[d],1);
 const p=geom.getAttribute("position");
 assert.equal(p.count,21);
 assert.ok(Math.abs(p.getX(17))<Math.abs(p.getX(13)));
 assert.ok(geom.index.array.every(i=>i<p.count));
 assert.equal(bridgeShade({Geometry:DeckGeometry,Attribute:DeckAttribute},[{...d,raise:2}],1).getAttribute("position").count,8);
});

import {reflectionLength} from "../www/assets/lead-brake.mjs";
test("lead brake reflection stretches only on wet pavement with a bounded length",()=>{
 assert.equal(reflectionLength(NaN),1);assert.equal(reflectionLength(-1),1);
 assert.equal(reflectionLength(1),1.42);assert.equal(reflectionLength(3),1.42);
});

import {markingWear} from "../www/assets/road-dressing.mjs";
test("marking grain reuses road travel without changing alpha or edges",()=>{
 const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:"#include <color_fragment>"};
 const flow={},amp={};
 markingWear(shader,flow,amp,{});
 assert.equal(shader.uniforms.paintFlow,flow);assert.equal(shader.uniforms.paintAmp,amp);
 assert.match(shader.fragmentShader,/fwidth/);assert.doesNotMatch(shader.fragmentShader,/discard|diffuseColor\.a/);
});

import {walking} from "../www/assets/road-user-figures.mjs";
test("short pedestrian speed fluctuations no longer toggle the pose each frame",()=>{
 let going=false;
 const sequence=[.45,.57,.48,.52,.4,.3,.5].map(s=>going=walking(s,going));
 assert.deepEqual(sequence,[false,true,true,true,true,false,false]);
 assert.equal(walking(NaN,true),false);
});

import {maskCutIn} from "../www/assets/camera-fusion.mjs";
test("unmatched nearer radar can veto a hidden rear, never a parallel or weak return",()=>{
 const m={id:1,box:{x:453,r:567,y:257,b:337}},back={id:1,xf:19,yl:0};
 const front={id:2,xf:10,yl:0,radar:true};
 const result=opts=>{const hidden=new Set();maskCutIn([m],[back,{...front,...opts}],1000,600,hidden);return [...hidden]};
 assert.deepEqual(result({}),[1]);
 for(const opts of [{yl:3.5},{xf:17},{weak:true},{radar:false},{yl:NaN}])assert.deepEqual(result(opts),[]);
 assert.equal(back.xf,19);
});

import {CameraFusion} from "../www/assets/camera-fusion.mjs";
test("a radar cut-in pauses body updates and a clear view resumes the same track",()=>{
  const f=new CameraFusion();
  const van=Object.freeze({id:8,xf:8.5,yl:0});
  const front=Object.freeze({id:9,xf:4.5,yl:0,radar:true});
  const tick=(t,targets)=>f.observe(targets,[
    {id:2,x:228,r:308,y:138,b:204,score:.83,type:"van",appearance:[.06,.13,.78,.03]}
  ],526,330,t,t+90);
  for(const t of [0,250,500]) tick(t,[van]);
  assert.equal(f.history.value(8,590),"van");
  assert.deepEqual(tick(750,[van,front]),[]);
  assert.equal(f.evidence.get(8).at,500);
  assert.equal(f.history.value(8,840),"van");
  assert.equal(tick(1000,[van])[0].id,8);
  assert.equal(f.evidence.get(8).at,1000);
});

import {roundedRamp} from "../www/assets/surface-roads.mjs";
import {compactDestination} from "../www/assets/road-dressing.mjs";
test("ramp rounding is confined to the drawn bend and protects junctions",()=>{
 const path=[[0,0],[10,0],[20,4]];
 const result=roundedRamp(path,1);
 assert.equal(result.length,5);assert.equal(result[0],path[0]);assert.equal(result[4],path[2]);
 assert.ok(Math.hypot(result[2][0]-10,result[2][1])<=.201);
 assert.deepEqual(roundedRamp(path,1,[{point:path[1]}]),path);
 assert.deepEqual(roundedRamp([[0,0],[0,0],[1,2]],1),[[0,0],[0,0],[1,2]]);
 assert.equal(compactDestination("서울특별시외곽도로IC;동쪽"),"서울특별시…IC");
});
test("a nearby speed sign is shown before a distant exit",()=>{
 const e={type:"exit",major:true,distance:106,destination:"분기",point:[0,106]};
 const p={type:"panel",distance:45,point:[0,45],panel:{kind:"speed",text:"60"}};
 assert.equal(exitBoard({level:0,events:[e,p],way:{kind:"trunk"}}).kind,"speed");
});

import {sampleRibbon} from "../www/assets/drive-view.mjs";
test("ribbon resampling reuses storage but not old slopes or a stale tail",()=>{
  const grid=[-1,0,1,2,3,4,5,6,7];
  const line={xf:[0,2,6], yl:[0,2,0], zu:[1,3,1]};
  const out=sampleRibbon(line,grid);
  assert.equal(out.count,8);
  assert.deepEqual([...out.yl].slice(0,4),[0,0,1.25,2]);
  assert.equal(out.yl[5],1.25);
  assert.equal(out.zu[5],2);
  line.yl[1]=4;
  assert.equal(sampleRibbon(line,grid,out),out);
  assert.equal(out.yl[2],2.5);
  line.xf.pop();
  sampleRibbon(line,grid,out);
  assert.equal(out.count,4);
  assert.deepEqual([...out.valid],[1,1,1,1,0,0,0,0,0]);
  sampleRibbon(null,grid,out);
  assert.equal(out.count,0);
  assert.ok(!out.valid.some(Boolean));
});
test("tour retains only local road samples after repeated laps and a restart",()=>{
  const map=new SimulationMap(s=>.3*Math.sin(s/80),[5.85,-5.85]);
  for(let s=0;s<1056*8;s+=176){
    const p=map.pose({s,d:0,vd:0,v:24});
    assert.ok(Number.isFinite(p.x+p.y+p.course));
    assert.ok(map.chunks.size<=3 && map.road.length<=450);
  }
  map.pose({s:0,d:0,vd:0,v:24});
  assert.ok(map.chunks.has(0));
});

import {roadFraming} from "../www/assets/drive-view.mjs";
test("approach a portal without a pitch jump and widen at low speeds or during a lane change",()=>{
 const v={};
 const settle=(speed,change,inside,on=true)=>{
   for(let i=0;i<210;i++) roadFraming(v,.025,speed,change,inside,true,on);
   return {...v};
 };
 const slow=settle(2,false,0),fast=settle(31,false,0);
 assert.ok(slow.width>fast.width && fast.pitch<0);
 assert.ok(settle(24,true,0).width>.08);
 roadFraming(v,1,26,false,1,true,true);
 assert.ok(v.pitch<.006);
 assert.ok(settle(26,false,1).pitch>.04);
 assert.ok(settle(0,false,1,false).pitch<.001);
});

import {previewSlope} from "../www/assets/simulation-map.js";
test("far terrain has independent pitch cancellation and cannot lift the close road",()=>{
 const x=Array.from({length:21},(_,i)=>i*4);
 const line=k=>({x,z:x.map(d=>.02*d-k*Math.max(0,d-54))});
 const model={laneLineProbs:[0,.9,.9],laneLines:[null,line(.04),line(.04)]};
 assert.ok(Math.abs(gradeCue(model))<1e-6);
 assert.ok(gradeCue(model,32)>.5);
 assert.equal(roadLift(38,0,1),0);
 assert.ok(roadLift(86,0,1)>1);
 model.laneLines[2]=line(-.04);
 assert.equal(gradeCue(model,32),0);
 assert.ok(previewSlope(613)>0 && previewSlope(685)<0 && previewSlope(770)===0);
});

import {trafficYaw} from "../www/assets/car-finish.mjs";
test("truck rotation damps more than sedan rotation and never sweeps across a direction reset",()=>{
 const car=trafficYaw(0,.18,.02,4),bus=trafficYaw(0,.18,.02,11);
 assert.ok(car>bus && bus>0 && car<=.023);
 assert.equal(trafficYaw(.05,3,.02,4),3);
 assert.equal(trafficYaw(null,.12,.02,4),.12);
 assert.equal(trafficYaw(.06,-.1,.2,4),-.1);
 let angle=0;
 for(let i=0;i<100;i++) angle=trafficYaw(angle,-.13,.02,10);
 assert.ok(Math.abs(angle+.13)<.001);
});

import {busLayout} from "../www/assets/road-levels.mjs";
test("bus lanes require explicit designation, correct direction, known count and no schedule",()=>{
 const p={"bus:lanes":"designated||yes",lanes:3,oneway:"yes"};
 assert.deepEqual(busLayout(p)[1],[true,false,false]);
 assert.equal(busLayout({...p,lanes:2}),null);
 assert.equal(busLayout({...p,oneway:"no"}),null);
 assert.equal(busLayout({...p,"bus:lanes:conditional":"Mo-Fr"}),null);
 assert.equal(busLayout({...p,oneway:"-1"})[1],null);
});

test("only mapped ground bus stops have a roadside post",()=>{
 const node={type:"node",lat:37,lon:127,tags:{highway:"bus_stop"}};
 const map=parseSceneryMap(overpassFeatures({elements:[node,{...node,tags:{...node.tags,layer:"1"}},
 mapLine({highway:"primary"},[[127.001,37],[127.001,37.0007]])]}));
 assert.equal(map.objects.filter(o=>o.barrier==="stop").length,1);
});

test("full tunnel liner and flared mouths fit the existing buffer without protruding into lanes",()=>{
 const l=Object.create(PassageLayer.prototype);
 let count=0,base=0;
 Object.assign(l,{mesh:{geometry:{setDrawRange(_,n){count=n}}}});
 for(const name of ["coords","positions","tints"])l[name]={setXYZ(i,x,y,z){
   assert.ok(i<3600 && Number.isFinite(x+y+z));
   if(name==="coords" && z===-2)base++;
 },clearUpdateRanges(){},addUpdateRange(){}};
 for (const kind of [4,5,6]){
   base=0;
   l.draw(kind,-24,126,{center:()=>0});
   assert.ok(count>0 && count<=3600);
   assert.equal(base>0,kind!==6);
 }
});

test("the landscape above a portal is restricted to the simulation",()=>{
 const layer=Object.create(PassageLayer.prototype);
 let hill=0;
 layer.mesh={geometry:{setDrawRange(){}}};
 for(const name of ["coords","positions","tints"])layer[name]={setXYZ(i,x,y,z){if(name==="coords" && z===-3) hill++},clearUpdateRanges(){},addUpdateRange(){}};
 layer.draw(5,20,120,{center:()=>0});
 assert.equal(hill,0);
 layer.draw(4,20,120,{center:()=>0});
 assert.ok(hill>0);
});

test("raised double girders preserve clearance and taper to the pavement",async()=>{
 const {deckGeometry,deckHeight}=await import("../www/assets/road-levels.mjs");
 class Geometry{attributes={}; setAttribute(k,v){this.attributes[k]=v} getAttribute(k){return this.attributes[k]} setIndex(array){this.index={array}}}
 class Attribute{constructor(data,k){this.count=data.length/k;this.getY=i=>data[i*k+1]}}
 const g=deckGeometry({Geometry,Attribute},{rings:[[[0,0,0],[0,20,1]]],width:9,raise:1,center:[0,0]});
 const p=g.getAttribute("position");
 assert.equal(p.count,g.getAttribute("beamSide").count);
 assert.equal(p.getY(9),0);
 assert.ok(Math.abs(p.getY(25)-deckHeight)<.001 && p.getY(27)>p.getY(25));
 assert.ok(g.index.array.every(i=>i<p.count));
});

import {wavePhase} from "../www/assets/map-scenery.js";
test("water motion wraps continuously and never fast-forwards on resume",()=>{
 const loop=Math.PI*2;
 assert.ok(wavePhase(0,99)<.063);
 assert.equal(wavePhase(.5,NaN),.5);
 const run=fps=>Array.from({length:fps*40}).reduce(p=>wavePhase(p,1/fps),0);
 assert.ok(Math.abs(run(30)-run(90))<1e-9);
 assert.ok(wavePhase(loop-.01,.05)<.03);
});

test("low houses get a separate finish without decorating anonymous warehouses or shops",()=>{
 assert.equal(frontageCode(1,false,2,4),1.1);
 assert.equal(frontageCode(1,false,0,4),1);
 assert.equal(frontageCode(0,false,3,4),0);
 assert.equal(frontageCode(1,true,3,4),1.25);
 assert.equal(frontageCode(2,false,10,3),2);
});

import {demoSun,surfaceWet,fallingDemo as tourWeather} from "../www/assets/falling.mjs";
test("the auto tour reaches night rain and returns to daylight without changing the live clock",()=>{
 assert.ok(demoSun(20)>10 && demoSun(78)<-10 && demoSun(119)>0);
 assert.equal(tourWeather(198).kind,"rain");
 assert.equal(tourWeather(228).kind,"snow");
 assert.equal(demoSun(120),demoSun(0));
 assert.equal(surfaceWet(0,.7,.02,false),.7);
 assert.ok(surfaceWet(.7,0,.1,true)<surfaceWet(.7,0,.1,false));
 assert.equal(surfaceWet(0,.8,.1,true),0);
});

test("the first covered frame stops precipitation geometry",async()=>{
 const {Falling}=await import("../www/assets/falling.mjs");
 const f=Object.assign(Object.create(Falling.prototype),{mesh:{visible:true},level:.7,kind:"rain"});
 assert.equal(f.update({kind:"rain",amount:.7},{shown:0},.016),0);
 assert.equal(f.mesh.visible,false);
 assert.equal(f.kind,null);
});

import {SurroundingsPosition as StopFix} from "../www/assets/surroundings-position.mjs";
import {outsideDriveView} from "../www/assets/map-scenery.js";
test("stopped map holds its pose but cannot reuse yesterday's accuracy",()=>{
 const state=new StopFix();
 const point={hasFix:true,latitude:37,longitude:127,speed:12,bearingDeg:4,horizontalAccuracy:1};
 state.observe(point,100,12);
 state.observe(point,200,0);
 state.observe({...point,latitude:37.00001,horizontalAccuracy:12},300,0);
 const p=state.measured(300,0);
 assert.equal(p.lat,37);
 assert.equal(p.accuracy,12);
 state.observe({...point,horizontalAccuracy:null},400,0);
 assert.equal(state.measured(400,0).accuracy,Infinity);
});
test("camera capture range follows measured velocity and skips an estimate-only gap",()=>{
 const fusion=new CameraFusion();
 const car=(at,xf,vx)=>({id:5,opacity:1,observation:{at,last:at,xf,yl:0,vx,vy:0,radar:true}});
 const a=car(100,20,-4), b=car(200,19.5,-6);
 fusion.remember([a],100); fusion.remember([b],200);
 assert.ok(Math.abs(fusion.targets(150,[b])[0].xf-19.775)<1e-6);
 fusion.remember([{...car(300,19,-5),rangeOnly:true}],300);
 fusion.remember([car(400,18.5,-5)],400);
 assert.equal(fusion.targets(250,[b]).length,0);
 assert.equal(fusion.targets(400,[b])[0].xf,18.5);
});
test("only remote off-axis buildings are excluded in narrow automatic views",()=>{
 assert.ok(outsideDriveView(10,100,4,.16));
 assert.ok(!outsideDriveView(10,100,4,null));
 assert.ok(!outsideDriveView(2,-42,1,.16));
 assert.ok(!outsideDriveView(50,85,36,.17));
});

import {uploadTrees} from "../www/assets/trees.mjs";
test("reused tree and shadow buffers only upload the active prefix",()=>{
 const attr=itemSize=>({itemSize,ranges:[],clearUpdateRanges(){this.ranges.length=0},addUpdateRange(a,b){this.ranges.push([a,b])}});
 const batch={instanceMatrix:attr(16),instanceColor:attr(3)};
 uploadTrees(batch,40);
 uploadTrees(batch,2);
 assert.deepEqual(batch.instanceMatrix.ranges,[[0,32]]);
 assert.deepEqual(batch.instanceColor.ranges,[[0,6]]);
 uploadTrees({instanceMatrix:batch.instanceMatrix},1);
 assert.deepEqual(batch.instanceMatrix.ranges,[[0,16]]);
});

import {waterBase} from "../www/assets/map-scenery.js";
test("water composites in the ground pass and never writes depth over traffic",()=>{
 const m=waterBase();
 assert.equal(m.transparent,false);
 assert.equal(m.depthWrite,false);
 assert.equal(m.depthTest,false);
 assert.equal(m.blending,5);
});

import {queueLateral} from "../www/assets/traffic-tracker.mjs";
test("queue jitter stays within 35mm and releases on movement or lost radar",()=>{
 const t={py:2,stationary:true,measuredRadar:true,vAbs:0,pvy:0};
 assert.equal(queueLateral(t),2);
 t.py=1.98;assert.equal(queueLateral(t),2);
 t.py=2.08;assert.ok(Math.abs(queueLateral(t)-t.py)<.036);
 t.pvy=.3;assert.equal(queueLateral(t),2.08);
 t.pvy=0;t.py=2.5;assert.equal(queueLateral(t),2.5);
 t.measuredRadar=false;t.py=2.49;assert.equal(queueLateral(t),2.49);
});

import {GradeWindow} from "../www/assets/fsd-look.mjs";
test("a single bad rise cannot reverse a crest and gaps discard old grades",()=>{
 const w=new GradeWindow();
 assert.deepEqual([.5,.5,-1,.5,-.5,-.5].map((v,i)=>w.sample(v,i*50)),[.5,.5,.5,.5,-.5,-.5]);
 assert.equal(w.sample(.4,600),.4);
 w.reset();assert.equal(w.sample(-.4,650),-.4);
});

import {carFinish as shellLight} from "../www/assets/car-finish.mjs";
test("glass and paint reflections stay on their own material without a new sampler",()=>{
 for(const kind of ["paint","glass"]){
  const s={uniforms:{},vertexShader:"",fragmentShader:"#include <emissivemap_fragment>"};
  shellLight(s,kind,{});
  assert.equal(s.fragmentShader.includes("upperTint"),kind==="glass");
  assert.equal(s.fragmentShader.includes("sillGlint"),kind==="paint");
  assert.doesNotMatch(s.fragmentShader,/sampler|texture2D/);
 }
});

import {projectedShade} from "../www/assets/car-finish.mjs";
import {deckShadeShift} from "../www/assets/scene-light.mjs";
test("shadow follows a fixed map direction even if the deck way is reversed",()=>{
 assert.equal(deckShadeShift(1,0,1,2),-deckShadeShift(-1,0,1,2));
 assert.ok(projectedShade(.8,0)>projectedShade(-.8,0));
 assert.equal(projectedShade(1,.4),0);assert.equal(projectedShade(-1,.4),0);
});

import {portalAdapt} from "../www/assets/passage-layer.js";
test("fast exit begins exposure transition sooner only at a confirmed exit",()=>{
 const p={exit:18,confirmedInside:true};
 assert.equal(portalAdapt(1,p,8),1);
 assert.ok(portalAdapt(1,p,30)<.9);
 assert.equal(portalAdapt(1,{...p,estimated:true},30),1);
 assert.equal(portalAdapt(.7,{...p,exit:42},30),.7);
});

test("stop line halves share both endpoints on a bent survey line",()=>{
 const engine={Attribute:class{constructor(data){this.data=data}},Geometry:class{setAttribute(k,v){this[k]=v} setIndex(){}}};
 const p=crossingGeometry(engine,{rings:[[[0,0],[4,0],[7,2]]],center:[0,0],step:1,width:.38,stopLine:true}).position.data;
 assert.deepEqual(p.slice(6,12),p.slice(12,18));
});

import {ridgeLight} from "../www/assets/road-dressing.mjs";
test("the backdrop is seamless across north on both ridges",()=>{
 for(const front of [true,false]){
   assert.ok(Math.abs(ridgeLight(0,front)-ridgeLight(2*Math.PI,front))<1e-8);
   for(let a=0;a<6.29;a+=.05)assert.ok(Math.abs(ridgeLight(a,front)-1)<=.13);
 }
});

import {rearSwatch,rearTrend} from "../www/assets/rear-features.mjs";
test("body patch colour needs clear daylight and rejects clipped cars",()=>{
 const p=new Uint8ClampedArray(120*120*4);
 for(let k=0;k<p.length;k+=4)p.set([40,65,130,255],k);
 const b={id:2,score:.91,x:10,y:10,r:110,b:100};
 assert.equal(rearSwatch(p,120,b,80).paint,0x42678f);
 assert.equal(rearSwatch(p,120,b,42),null);
 assert.equal(rearSwatch(p,120,{...b,x:0},90),null);
});
test("brighter paired lamps need a baseline and blink candidates reset on reassociation",()=>{
 let v=null;
 for(let k=0;k<5;k++)v=rearTrend(v,{paint:1,pair:k?9:1,flash:k%2?0:1},k*250,"a");
 assert.equal(v.blinkCandidate,1);assert.ok(v.rise>=2);
 v=rearTrend(v,{paint:1,pair:12,flash:1},1300,"b");
 assert.equal(v.rise,0);assert.equal(v.streak,1);assert.equal(v.blinkCandidate,0);
});

import {CameraFusion as TintFusion} from "../www/assets/camera-fusion.mjs";
test("only a repeated fresh radar match can tint a body",()=>{
 const f=new TintFusion();
 const car={id:1,xf:12,yl:0,lead:1,radar:true};
 for(const at of [1,251,501]){
  car.observation={at,last:at,xf:12,yl:0,vx:0,vy:0,radar:true};
  f.remember([car],at);
  const box={x:292,r:360,y:154,b:211,id:2,type:'car',score:.95,swatch:{paint:123,pair:1,flash:0}};
  f.observe([car],[box],640,360,at,at+30); f.apply([car],at+30);
  assert.equal(car.cameraPaint,at===501?123:undefined);
 }
 f.apply([car],1100);assert.equal(car.cameraPaint,undefined);
});

import {retainedLabel} from "../www/assets/drive-view.mjs";
test("old estimates dim immediately and do not appear as a fresh range",()=>{
 assert.equal(retainedLabel(0),.75);
 assert.ok(retainedLabel(220)<retainedLabel(120));
 assert.equal(retainedLabel(360),0);assert.equal(retainedLabel(Infinity),0);
});

import {coolingUntil} from "../www/assets/camera-schedule.mjs";
test("thermal recovery needs six cool seconds and resets on clock rollback",()=>{
 let u=coolingUntil(0,"low",1000);
 assert.equal(u,7000);assert.equal(coolingUntil(u,"high",6000),7000);
 u=coolingUntil(u,"low",6100);
 assert.equal(coolingUntil(u,"medium",12100),0);
 assert.equal(coolingUntil(u,"high",0),0);
});

import {enclosedVerge} from "../www/assets/passage-layer.js";
test("concrete verge only inside a visible passage, with soft transitions",()=>{
 const p={x:-4,y:20,z:1};
 assert.deepEqual([-5,-4,-2,0,16,18,20,30].map(x=>enclosedVerge(p,x)),[0,0,.5,1,1,.5,0,0]);
 assert.equal(enclosedVerge({...p,z:0},8),0);
 assert.equal(enclosedVerge({...p,z:.45},8),.45);
});

test("an estimate gap separates paint and lamp evidence even when the same radar ID returns",()=>{
 const f=new TintFusion();
 const c={id:2,xf:12,yl:0,lead:1,radar:true};
 const tick=(at,rangeOnly=false)=>{
  c.rangeOnly=rangeOnly;
  c.observation={at,last:at,xf:12,yl:0,vx:0,vy:0,radar:true};
  f.remember([c],at);
 };
 const observe=(at,now=at+10)=>{
  const box={x:292,r:360,y:154,b:211,id:2,type:"car",score:.95,swatch:{paint:123,pair:at===1?0:10,flash:0}};
  f.observe([c],[box],640,360,at,now);f.apply([c],now);
 };
 for(const at of [1,201,401]){tick(at);observe(at);}
 assert.equal(c.cameraPaint,123);assert.equal(c.lampRise,true);
 tick(501,true); f.apply([c],510);
 assert.equal(c.cameraPaint,undefined);assert.ok(!c.lampRise);
 tick(601);observe(451,610);
 assert.equal(c.cameraPaint,undefined);assert.ok(!c.lampRise);
 for(const at of [701,901,1101]){
  tick(at);observe(at);assert.equal(c.cameraPaint,at===1101?123:undefined);
 }
});

for(const gap of ["handoff","lost","rangeOnly","oncoming","slot"])test("rear colour and lamps need fresh evidence after "+gap,()=>{
 const f=new TintFusion();
 const c={id:2,xf:12,yl:0,lead:1,radar:true};
 c.sensorId="r1";
 const tick=at=>{
  c.observation={at,last:at,xf:12,yl:0,vx:0,vy:0,radar:true};
  f.remember([c],at);
 };
 const observe=(at,now=at+10)=>{
  const box={x:292,r:360,y:154,b:211,id:2,type:"car",score:.95,swatch:{paint:123,pair:at===1?0:10,flash:0}};
  f.observe([c],[box],640,360,at,now);
  f.apply([c],now);
 };
 for(const at of [1,201,401]){tick(at);observe(at);}
 assert.equal(c.cameraPaint,123);assert.equal(c.lampRise,true);
 const before=c.vehicleType;
 if(gap==="slot"){
  c.sensorId="r2";
  tick(451);
  f.apply([c],460);
  assert.equal(c.vehicleType,before);
  assert.equal(c.cameraPaint,undefined);
  assert.ok(!c.lampRise);
 }else{
  const interrupt=gap==="lost"?{...c,observation:{...c.observation,lost:true}}:{...c,[gap]:true};
  f.remember([interrupt],gap==="lost"?710:450);
 }
 tick(751);
 observe(430,760);
 assert.equal(c.vehicleType,before);
 assert.equal(c.xf,12);
 assert.equal(c.cameraPaint,undefined);assert.ok(!c.lampRise);
 for(const at of [801,1001,1201]){
  tick(at);observe(at);assert.equal(c.cameraPaint,at===1201?123:undefined);
 }
});

test("map motion can follow two coherent GNSS fixes during missing wheel speed only",()=>{
  const gps=new StopFix();
  const observe=(t,m,a=1)=>gps.observe({hasFix:true,latitude:37+m/111320,longitude:127,
    speed:10,bearingDeg:0,horizontalAccuracy:a},t);
  observe(0,0);
  assert.equal(gps.drawingSpeed(0,null),0);
  observe(200,2);
  assert.equal(gps.drawingSpeed(210,NaN),10);
  assert.equal(gps.drawingSpeed(210,0),0);
  assert.equal(gps.drawingSpeed(850,null),0);
  observe(900,2);
  assert.equal(gps.drawingSpeed(910,null),0);
  observe(1100,4,12);
  assert.equal(gps.drawingSpeed(1110,null),0);
});

test("entry shade grows monotonically and leaves uncertain portals alone",()=>{
 const p={confirmedInside:true,entry:0,exit:240};
 const at=d=>portalAdapt(1,{...p,entry:-d},15);
 assert.ok(at(0)<at(5) && at(5)<at(10));
 assert.equal(at(10),1);
 assert.equal(portalAdapt(1,{...p,recovering:true},15),1);
 assert.equal(portalAdapt(1,{...p,estimated:true},15),1);
});

test("mapped columns are suppressed where a bridge is still climbing",async()=>{
 const {assignPiers}=await import("../www/assets/road-levels.mjs");
 const deck={kind:"deck",width:10,center:[0,0],radius:30,way:{scale:1,level:1},rings:[[[-15,0,.5],[15,0,1]]]};
 assignPiers([deck],[[0,0]]);
 assert.equal(deck.piers,undefined);
});

import {goreEdges as splitEdges} from "../www/assets/ramp-gore.mjs";
test("a diverging gore ends exactly at either physical limit in both directions",()=>{
 for(const sign of [1,-1]) for(const slope of [.04,.26]){
  const points=Array.from({length:40},(_,i)=>({point:[sign*(6+i*3*slope),i*3],
   at:[0,i*3],out:[sign,0],away:6+i*3*slope}));
  const edges=splitEdges(points,4,2,1), [a,b,run,width]=edges.at(-1);
  assert.ok(run<=75.0001 && width<=5.0001);
  assert.ok(Math.abs((b[0]-a[0])*sign-width)<1e-6);
  assert.ok(Math.abs(slope>.1 ? width-5 : run-75)<1e-6);
 }
});

import {frontSteer} from "../www/assets/car-finish.mjs";
test("inside front wheel turns more and mirrors across the centre",()=>{
 assert.ok(frontSteer(.1,-.8,2.8)>.1 && frontSteer(.1,.8,2.8)<.1);
 assert.equal(frontSteer(.1,-.8,2.8),-frontSteer(-.1,.8,2.8));
 assert.equal(frontSteer(0,.8,3),0);
 assert.equal(frontSteer(.1,.8,0),.1);
});

test("a separately detected cut-in cannot renew the covered car or its horizon evidence",()=>{
 const f=new CameraFusion();
 const far=Object.freeze({id:1,xf:19,yl:0,radar:true}),near={id:2,xf:10,yl:-.8,radar:true};
 const tick=(t,close)=>f.observe(close?[far,near]:[far],[
  {id:2,x:474,r:546,y:258,b:320,score:.91,type:"car"},
  ...(close?[{id:2,x:497,r:631,y:250,b:361,score:.92,type:"suv"}]:[])
 ],1000,600,t,t+60);
 tick(100,false);tick(300,false);
 assert.deepEqual(tick(500,true).map(m=>m.id),[2]);
 assert.equal(f.evidence.get(1).at,300);
 assert.equal(tick(700,false)[0].id,1);
 assert.equal(f.evidence.get(1).at,700);
});

test("zebra stripes have equal end margins and island curbs use one indexed mesh",async()=>{
 const {co:Geometry,Xa:Attribute,Ic:Shape,xl:ShapeGeometry}=await import("../www/assets/three-runtime.js");
 const engine={Geometry,Attribute,Shape,ShapeGeometry};
 const p=crossingGeometry(engine,{rings:[[[0,0],[5.48,0]]],width:3,step:1,center:[0,0]}).getAttribute("position");
 assert.ok(Math.abs(p.getX(0)+p.getX(p.count-1)-5.48)<1e-5);
 const mesh=groundDetail(engine,{kind:"island",center:[0,0],rings:[[[0,0],[2,0],[0,1],[0,0]]]},1);
 const pos=mesh.attributes.position;
 assert.equal(pos.count,mesh.attributes.color.count);
 assert.ok(mesh.index.array.every(i=>i<pos.count));
 assert.equal(mesh.index.count,21);
 mesh.dispose();
});

test("low detail freezes invisible ripples, restoring detail resumes from the saved phase",()=>{
 const phase=wavePhase(1,.04);
 assert.equal(wavePhase(phase,10,true),phase);
 assert.ok(wavePhase(phase,10,false)-phase<.063);
 assert.equal(wavePhase(phase,.04,false),wavePhase(phase,.04));
});

test("camera record cleanup skips unchanged frames without retaining expired samples",()=>{
 const f=new CameraFusion(), car=t=>({id:7,observation:{at:t,last:t,xf:9,yl:0,vx:0,vy:0,radar:true}});
 f.remember([car(0)],0);
 let scans=0;
 f.samples[Symbol.iterator]=function(){ scans++;return this.entries(); };
 for(let t=10;t<=800;t+=10) f.remember(t===500?[car(t)]:[],t);
 assert.equal(scans,0);
 f.remember([],801);
 assert.ok(f.samples.has(7));assert.equal(scans,1);
 f.remember([],1300);assert.ok(f.samples.has(7));
 f.remember([],1301);assert.ok(!f.samples.has(7));
 f.remember([car(20)],20);assert.equal(f.expiry,820);
});

import {adaptView as forkCamera} from "../www/assets/drive-view.mjs";
import {turnGuide as forkText} from "../www/assets/turn-guide.mjs";
test("major splits widen the automatic framing without pointing into a branch",()=>{
 const view={range:0,bend:0};
 for(let i=0;i<180;i++)forkCamera(view,.016,24,0,[{type:"merge",major:true,distance:12}],true);
 assert.ok(view.range>.07 && view.range<=.092);
 assert.equal(view.bend,0);
 for(let i=0;i<180;i++)forkCamera(view,.016,24,0,[{type:"exit",major:true,distance:12}],false);
 assert.ok(view.range<.001);
});
test("close exits suppress uncertain place names regardless of map ordering",()=>{
 const man={xTurnInfo:4,xDistToTurn:300};
 const at=(distance,destination)=>({type:"exit",side:"오른쪽",distance,destination});
 const guide=events=>forkText(man,0,24,events).toward;
 const good=at(310,"구리"),other=at(370,"양재");
 assert.equal(guide([other,good]),"· 구리 방면");
 assert.equal(guide([good,other]),"· 구리 방면");
 assert.equal(guide([good,at(280,"서울")]),"");
});

test("a rear hidden from the sampled list cannot inherit a pending crop on reappearance",()=>{
 const f=new TintFusion(), car={id:7,sensorId:"r7",xf:12,yl:0,lead:1,radar:true};
 const tick=at=>{
  car.observation={at,last:at,xf:12,yl:0,vx:0,vy:0,radar:true};
  f.remember([car],at);
  f.apply([car],at);
 };
 const see=(at,now=at+10)=>{
  const box={x:292,r:360,y:154,b:211,id:2,type:"car",score:.95,swatch:{paint:123,pair:at===1?0:10,flash:0}};
  f.observe([car],[box],640,360,at,now);
  f.apply([car],now);
 };
 for(const at of [1,201,401]){tick(at);see(at);}
 assert.equal(car.cameraPaint,123);
 assert.equal(car.lampRise,true);
 f.remember([car],420);
 f.apply([car],420);
 assert.equal(car.cameraPaint,123);
 f.remember([],480);
 tick(550);
 assert.equal(car.cameraPaint,undefined);
 assert.ok(!car.lampRise);
 assert.equal(car.vehicleType,"car");
 see(440,560);
 for(const at of [601,801,1001]){
   tick(at);see(at);
   assert.equal(car.cameraPaint,at===1001?123:undefined);
 }
});

test("exit exposure is continuous through 12 m/s even close to the portal",()=>{
 const p={confirmedInside:true,exit:8};
 const eye=v=>portalAdapt(.6,p,v);
 assert.ok(Math.abs(eye(12)-eye(12.01))<.0001);
 for(let v=12;v<36;v+=.1)assert.ok(eye(v+.1)<=eye(v)+1e-9);
 assert.equal(portalAdapt(.6,{...p,recovering:true},24),.6);
});

test("lane bead lighting follows the live lamp and wet surface without a second texture",()=>{
 const shader={uniforms:{},vertexShader:"#include <common>",fragmentShader:"#include <common>\n#include <color_fragment>"};
 const lamp={value:0}, wet={value:0};
 markingWear(shader,{}, {}, {},lamp,wet);
 lamp.value=.7; wet.value=.4;
 assert.equal(shader.uniforms.paintLamp.value,.7);
 assert.equal(shader.uniforms.paintWet.value,.4);
 assert.equal(shader.fragmentShader.match(/texture2D/g).length,1);
 assert.doesNotMatch(shader.fragmentShader,/discard|diffuseColor\.a/);
});

import {neighbourVelocity as alongside,lateralAt as lateralCurve} from "../www/assets/lateral-motion.mjs";
test("adjacent turn speed follows the same measured arc in both directions",()=>{
 for(const sign of [-1,1]){
  const a={t:0,y:0,vy:sign*1.6}, b={t:100,y:sign*.1,vy:sign*.4};
  const y=t=>lateralCurve(a.y,b.y,a.vy,b.vy,.1,t);
  for(let i=1;i<20;i++){
    const t=i/20;
    assert.ok(Math.abs(alongside(a,b,t)-(y(t+.001)-y(t-.001))/.0002)<.0001);
  }
  assert.equal(alongside(a,{...b,t:300},.5),sign);
  assert.equal(alongside(a,{...b,y:.001},.5),sign);
  assert.ok(alongside({...a,vy:-sign},{...b,vy:-sign},.5)*sign>=0);
 }
});
