import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../www/assets/generated/passage.js';
import {PassageMotion, passageYawRate} from '../www/assets/passage-layer.js';
import {SceneryMapLayer, mapPose, parseSceneryMap} from '../www/assets/map-scenery.js';
import {overpassFeatures} from '../www/assets/map-network.js';
import {passageTags} from '../www/assets/passage-tags.js';
import {aa as Group, $o as Mesh, co as Geometry, qa as Attribute, Fc as Path,
  Ic as Shape, xl as ShapeGeometry, Pl as StandardMaterial, Vo as BasicMaterial} from '../www/assets/three-runtime.js';

const engine = {Group, Mesh, Geometry, Attribute, Path, Shape, ShapeGeometry, StandardMaterial, BasicMaterial};
const lat0 = 37, lon0 = 127;
const w = Math.sqrt(1 - .0066943799901413165 * Math.sin(lat0 * Math.PI/180) ** 2);
const mLat = Math.PI/180 * 6378137 * (1 - .0066943799901413165) / w**3;
const mLon = Math.PI/180 * 6378137 * Math.cos(lat0*Math.PI/180) / w;
const ll = (e, n) => [lon0+e/mLon, lat0+n/mLat];
const tags = {highway:'primary', tunnel:'yes', 'tunnel:name:ko':'측정 터널', width:'13m'};
const close = (actual, expected, tolerance=.15) =>
  assert.ok(Math.abs(actual-expected) < tolerance, `${actual} vs ${expected} (±${tolerance})`);

function setup(ways) {
  core.clearMap();
  for (const [kind, points] of ways) {
    const coords = points.map(([e,n]) => ll(e,n));
    core.addWay(kind,'남산',0,3,coords.map(p => p[1]),coords.map(p => p[0]));
  }
  core.finishMap();
}
function update(point, heading, speed, now, metres=0, epoch=1) {
  return core.updatePassage(!!point,point?.[1] ?? NaN,point?.[0] ?? NaN,heading,speed,NaN,now,epoch,metres);
}

// Reference values from archive/nemesis SceneryGeometryTest.nearExitAfterNinetySeconds.
for (const reverse of [false, true]) test(`1.5 km mapped tunnel, 90 seconds and GPS recovery, reverse=${reverse}`, () => {
  setup([[4,[[0,0],[0,1500]]]]);
  const heading = reverse ? 180 : 0;
  assert.equal(update(ll(0, reverse?1430:70),heading,15,0),4);
  for (let sec=1; sec<=90; sec++) {
    assert.equal(update(null,0,15,sec*1000,sec*15),4);
    assert.equal(core.passageEstimated(),true);
  }
  close(core.passageExit(),80);
  assert.equal(core.passageLossMs(),90000);
  const gps = ll(0,reverse?74:1426);
  update(gps,heading,15,90010,1350); close(core.passageExit(),80);
  update(gps,heading,15,90260,1350); close(core.passageExit(),77);
  assert.equal(core.passageRecovering(),true);
  update(gps,heading,15,90510,1350); close(core.passageExit(),74);
  assert.equal(core.passageRecovering(),false);
});

for (const reverse of [false,true]) test(`joined curved centreline over 90 seconds, reverse=${reverse}`, () => {
  setup([[4,[[0,-40],[0,560]]],[4,[[600,1360],[0,560]]],[4,[[600,1360],[1200,1360]]]]);
  const heading = reverse ? 270 : 0;
  update(reverse ? ll(1160,1360) : ll(0,0),heading,60/3.6,0);
  for (let sec=1; sec<=90; sec++) {
    update(null,0,60/3.6,sec*1000,sec*60/3.6);
    close(core.passageExit(),2160-sec*60/3.6,.3);
  }
  assert.ok(Math.abs(core.centerLeft(96))>12);
});

test('ambiguous, approaching and cutting ways never acquire a gap', () => {
  for (const [ways, pose] of [
    [[[4,[[0,0],[0,120]]]],ll(0,-20)],
    [[[6,[[0,0],[0,120]]]],ll(0,50)],
    [[[4,[[0,0],[0,120]]],[4,[[2,0],[2,120]]]],ll(1,50)],
  ]) {
    setup(ways); update(pose,0,10,0);
    assert.equal(update(null,0,10,500,5),0);
  }
});

test('stopped odometry, bounded exit + 50, epoch discontinuity and 0.38 hold', () => {
  setup([[4,[[0,-20],[0,30]]]]);
  update(ll(0,0),0,10,0);
  update(null,0,0,500,0); close(core.passageExit(),30);
  for (let sec=1; sec<=10; sec++) update(null,0,10,1000*sec,sec*10);
  close(core.passageExit(),-50); close(core.passageAlpha(),.38,.00001);
  assert.equal(core.passageHeld(),true);
  core.resetPassage();
  update(ll(0,0),0,10,0); update(null,0,10,500,5);
  update(null,0,10,1500,25,2);
  close(core.passageExit(),25); assert.equal(core.passageHeld(),true);
  core.resetPassage(); assert.equal(update(null,0,10,1800,30),0);
});

test('Overpass and imported way-only GeoJSON classify and validate motor roads', () => {
  const point = [[127,37],[127,37.01]];
  const elements = [
    {highway:'residential',tunnel:'building_passage',name:'지하차도',width:'40ft',lanes:'2','tunnel:name:ko':'한강'},
    {highway:'motorway_link',cutting:'yes','name:ko':'정상 이름','tunnel:name':'금지\u202E'},
    {highway:'footway',tunnel:'yes'}, {highway:'rail',cutting:'yes'},
    {highway:'secondary',tunnel:'no'}, {highway:'unclassified',cutting:'no'},
  ].map((tags,id)=>({type:'way',id,tags,geometry:point.map(([lon,lat])=>({lat,lon}))}));
  const map = parseSceneryMap(overpassFeatures({elements}));
  assert.deepEqual(map.count, {building:0,sidewalk:0,passage:2,road:2,crossing:0,bridge:0});
  const [under, cut] = map.passages;
  assert.equal(under.kind,'underpass'); assert.equal(under.name,'한강'); close(under.width,12.192,.001);
  assert.equal(under.lanes,2); assert.equal(cut.name,'정상 이름'); assert.equal(cut.kind,'cutting');
  assert.equal(passageTags({...tags,width:'99',lanes:'3;2'}).width,0);
  assert.equal(passageTags({...tags,lanes:'13'}).lanes,0);
  assert.equal(passageTags({highway:'primary',tunnel:'culvert'}),null);
  const bad = {type:'way',tags,geometry:[{lat:37,lon:127},{lat:999,lon:127},{lat:37.1,lon:127}]};
  assert.equal(overpassFeatures({elements:[bad]}).features.length,0);
});

test('odometry integrates both endpoints; stale speed and uncertain gyroscope stay unavailable', () => {
  const motion = new PassageMotion();
  motion.observe(5,0); motion.observe(15,200); close(motion.at(200).metres,2);
  const old = motion.at(200).epoch;
  assert.equal(motion.at(1200),null);
  motion.observe(10,1500); assert.notEqual(motion.at(1500).epoch,old);
  motion.observe(-1,1700); assert.equal(motion.at(1700),null);
  const axis = {valid:true,x:0,y:0,z:.2,xStd:.1,yStd:.1,zStd:.1};
  const pose = {inputsOK:true,posenetOK:true,sensorsOK:true,orientationNED:axis,angularVelocityDevice:axis};
  close(passageYawRate(pose,100),.2);
  assert.ok(Number.isNaN(passageYawRate(pose,250)));
  assert.ok(Number.isNaN(passageYawRate({...pose,sensorsOK:false},0)));
  assert.ok(Number.isNaN(passageYawRate({...pose,angularVelocityDevice:{...axis,zStd:.13}},0)));
});

test('Three scene submits portal and walls, keeps nearby scenery on tracking loss, and clears on reset', () => {
  const badges = new Map();
  globalThis.document = {getElementById(id) {
    if (!badges.has(id)) badges.set(id,{dataset:{},hidden:true});
    return badges.get(id);
  }};
  try {
    const route = (e,n) => ({longitude:ll(e,n)[0],latitude:ll(e,n)[1],headingDeg:0,present:true});
    const map = parseSceneryMap({type:'FeatureCollection',features:[
      {type:'Feature',properties:tags,geometry:{type:'LineString',coordinates:[ll(0,0),ll(0,1500)]}},
      {type:'Feature',properties:{building:'yes'},geometry:{type:'Polygon',coordinates:[
        [[8,1460],[16,1460],[16,1470],[8,1470],[8,1460]].map(([e,n])=>ll(e,n))]}},
    ]});
    const view = new SceneryMapLayer(engine,new Group());
    view.use(map,'offline');
    const options = {enabled:true,trackPassage:true,low:false,theme:'dark',dt:.05,yawRate:NaN};
    const pose = mapPose({connected:true,vehicle:route(0,70)},0,null,Infinity,15);
    const tick = (now, nav, metres, extra={}) => view.update({...options,now,pose:nav,motion:{speed:15,epoch:1,metres},...extra});
    let scans = 0;
    const scan = view.scan.bind(view);
    view.scan = (...args) => { scans++; scan(...args); };
    tick(0,pose,0); assert.equal(view.passageState.confirmedInside,true);
    const drawn = view.passage.mesh.geometry.drawRange.count;
    assert.ok(drawn > 0 && drawn <= view.passage.positions.count);
    const coords = view.passage.coords;
    assert.ok(coords.array.slice(0,3*drawn).every(Number.isFinite));
    assert.equal(coords.getZ(12),-1);
    assert.equal(coords.getZ(18),2);
    close(coords.getX(0),70-24);
    // The 12-panel arch plus bed, walls and kerbs use 17 quads per bay.
    const pitch=17*6;
    const bay=i=>coords.getX(i*pitch+2)-coords.getX(i*pitch);
    for(let i=0;i<2;i++) close(bay(i),6);
    for(let i=2;i<20;i++) close(bay(i),3);
    for(let i=20;i<30;i++) close(bay(i),8.4);
    close(coords.getX(29*pitch+2),70+126);
    for (let ms=16; ms<=960; ms+=16) tick(ms,null,15*ms/1000);
    assert.equal(scans,3); // initial, then 336 ms and 672 ms, despite 60 estimated frames
    for (let sec=1; sec<=90; sec++) {
      const fallback = {...pose, source:'carrotMan'};
      tick(sec*1000,fallback,sec*15);
    }
    close(view.passageState.exit,80); assert.equal(view.passageState.estimated,true);
    assert.equal(view.passageState.lossStart,0); assert.ok(view.placed.visible);
    assert.match(badges.get('passageStatus').textContent,/측정 터널.*출구까지 80 m.*신호 끊김 90초/);
    const nextMap = {...map, attribution:'새 구역'};
    view.use(nextMap,'offline');
    assert.equal(view.map,map);
    tick(91000,null,1350,{motion:null}); assert.equal(view.passageState.held,true);
    close(view.wall.opacity,.38,.00001);
    const jump = mapPose({connected:true,vehicle:route(95,1426)},0,null,Infinity,15);
    tick(91050,jump,1350,{motion:null});
    assert.ok(view.passageState?.held);
    const back = mapPose({connected:true,vehicle:route(0,1426)},0,null,Infinity,15);
    tick(91100,back,1350);
    assert.ok(view.passageState.recovering);
    tick(91600,back,1350);
    assert.equal(view.map,nextMap);
    close(view.passageState.exit,74);
    view.resetPose(); assert.equal(view.passageState,null); assert.equal(view.passage.mesh.visible,false);
    tick(92000,pose,1500,{trackPassage:false}); assert.equal(view.passageState,null);
  } finally { delete globalThis.document; }
});

test("tunnel crown joins the walls and leaves underpasses flat",async()=>{
  const {crown}=await import("../www/assets/passage-layer.js");
  assert.equal(crown(4,6,-1),4.7);
  assert.equal(crown(4,6,1),4.7);
  assert.ok(crown(4,6,0)>6);
  assert.equal(crown(5,6,0),4.7);
});

test("lighting adapts before the exit and releases without a GPS fix",async()=>{
  const {portalLight}=await import("../www/assets/passage-layer.js");
  const v={x:0,y:0,z:0}, p={kind:4,entry:-80,exit:50,confirmedInside:true};
  assert.equal(portalLight(v,p,.05),1);
  assert.ok(v.z>0 && v.z<1);
  assert.equal(portalLight(v,{...p,exit:9},.05),.5);
  assert.equal(v.y,9);
  for(let j=0;j<60;j++)portalLight(v,null,.05);
  assert.equal(v.z,0);
  portalLight(v,{...p,kind:6},.05);
  assert.equal(v.z,0);
});

test("camera exposure affects only lighting near mapped portals after three fresh samples",async()=>{
 const {PortalExposure}=await import("../www/assets/camera-profile.mjs");
 const c=new PortalExposure(), p={kind:4,entry:10,exit:240};
 c.observe(130,0);c.observe(45,200);c.observe(43,400);
 assert.equal(c.bias(p,400),0);
 c.observe(46,600);
 assert.ok(c.bias(p,610)>0);
 for(const state of [null,{...p,entry:100},{...p,held:true},{...p,kind:6}])assert.equal(c.bias(state,610),0);
 assert.equal(c.bias(p,1450),0);
 c.observe(35,3000);
 for(let i=1;i<=3;i++)c.observe(159,3000+i*200);
 assert.ok(c.bias({...p,entry:-120,exit:12,confirmedInside:true},3700)<0);
 c.reset();
 assert.equal(c.bias(p,3800),0);
});

import {structurePreview} from '../www/assets/simulation-map.js';
test('preview tunnel follows a curved simulated road and resets beyond the bridge',()=>{
  const at=s=>structurePreview({ego:{s},toEgo:x=>({yl:(x-s)*.2})});
  assert.equal(at(0).tunnel.entry,65);
  assert.equal(at(90).tunnel.center(20),-4);
  assert.equal(at(400).tunnel,null);
  assert.equal(at(705).bridge,181);
  assert.equal(at(900).bridge,0);
  assert.equal(at(1056).tunnel,null); // city block
  assert.equal(at(2112).tunnel,null); // roundabout
  assert.equal(at(3168).tunnel.entry,65);
});

import {PassageLayer} from '../www/assets/passage-layer.js';
test('tunnel geometry reuses bounded buffers across repeated portals and quality changes',()=>{
  const layer=Object.create(PassageLayer.prototype);
  for (const key of ['coords','tints','positions']) layer[key]=new Attribute(new Float32Array(3600*3),3);
  layer.mesh=new Mesh(new Geometry(),new BasicMaterial());
  const profile={center:x=>2*Math.sin(x/40)};
  const draw=(entry,exit,low)=>{
    layer.low=low;
    layer.draw(4,entry,exit,profile);
    const count=layer.mesh.geometry.drawRange.count;
    assert.ok(count <= layer.positions.count);
    for(const attr of [layer.coords,layer.positions,layer.tints]) {
      assert.equal(attr.updateRanges.length,count?1:0);
      if(count) assert.equal(attr.updateRanges[0].count,count*3);
      assert.ok(attr.array.subarray(0,count*3).every(Number.isFinite));
    }
    return count;
  };
  assert.equal(draw(160,500,false),0);
  assert.ok(draw(-100,200,true)<draw(-100,200,false));
  for(let n=0;n<4;n++) for(let x=130;x>-160;x-=5) draw(x,x+130,!!(n%2));
  assert.equal(draw(-300,-30,false),0);
});

test("mapped roadside barriers use bounded ground sections, never deck or tunnel walls",()=>{
 const way=(id,tags)=>({id,type:'way',tags,geometry:[0,80].map(n=>({lat:lat0+n/mLat,lon:lon0}))});
 const data=overpassFeatures({elements:[
   way(1,{barrier:"wall",wall:"noise_barrier",height:"9"}),
   way(2,{barrier:"retaining_wall",layer:"1"}),
   way(3,{barrier:"retaining_wall",tunnel:"yes"}),
   way(4,{barrier:"wall"})]});
 const map=parseSceneryMap(data);
 assert.equal(map.objects.length,3);
 assert.ok(map.objects.every(p=>p.barrier==="noise_barrier" && p.height<=4 && p.facade==="plain"));
});

test('render only offset ground barriers and do not count them as urban buildings',()=>{
 const badges=new Map();
 globalThis.document={getElementById(id){
   if(!badges.has(id)) badges.set(id,{dataset:{},hidden:true});
   return badges.get(id);
 }};
 try {
  const way=(id,e,tags)=>({id,type:"way",tags,geometry:[-50,5,35,75].map(n=>({lat:lat0+n/mLat,lon:lon0+e/mLon}))});
  const map=parseSceneryMap(overpassFeatures({elements:[
    way(1,0,{highway:"primary",oneway:"yes",lanes:"2"}),
    way(2,9,{barrier:"retaining_wall"}),way(3,1,{barrier:"noise_barrier"})
  ]}));
  const view=new SceneryMapLayer(engine,new Group());
  view.use(map,'offline');
  const pose=mapPose({connected:true,vehicle:{longitude:lon0,latitude:lat0,headingDeg:0,present:true}},0,null,Infinity,15);
  for(let now=0;now<600;now+=50) view.update({enabled:true,pose,now,dt:.05,low:false,theme:"light",speed:15});
  const walls=[...view.meshes.keys()].filter(w=>w.barrier);
  assert.ok(walls.length);
  assert.ok(walls.every(w=>w.barrier==="retaining_wall"));
  assert.equal(view.city,0);
  view.underground=true;
  assert.equal(view.levelOf(walls[0]),null);
 } finally {delete globalThis.document;}
});

test('estimated exit clears indoor lighting without dropping the GPS recovery track', async()=>{
  const {PassageLayer}=await import('../www/assets/passage-layer.js');
  const badge={hidden:true};
  globalThis.document={getElementById:()=>badge};
  try{
    const layer=new PassageLayer(engine,new Group());
    layer.use([{kind:"tunnel",name:"측정 터널",width:13,lanes:3,points:[ll(0,-80),ll(0,30)]}]);
    const pose={source:"gps",lat:lat0,lon:lon0,heading:0};
    const tick=(sec,fix=null)=>layer.update(true,fix,{speed:10,epoch:1,metres:sec*10},NaN,sec*1000,"light");
    assert.equal(tick(0,pose).confirmedInside,true);
    tick(1);assert.equal(tick(2).interiorLighting,true);
    assert.match(badge.textContent,/출구까지 10 m/);
    for(let sec=3;sec<=10;sec++)tick(sec);
    assert.equal(layer.state.held,true);
    assert.equal(layer.state.confirmedInside,true);
    close(layer.state.exit,-50);
    assert.doesNotMatch(badge.textContent,/출구까지 0 m/);
    assert.equal(badge.hidden,false);
    assert.match(badge.textContent,/출구 통과 추정.*신호 끊김/);
    assert.equal(layer.state.interiorLighting,false);
    layer.reset();
  } finally {delete globalThis.document;}
});

test('a reflected GNSS sample repeated by the renderer cannot end tunnel recovery',async()=>{
  const {PassageLayer}=await import('../www/assets/passage-layer.js');
  const {SurroundingsPosition}=await import('../www/assets/surroundings-position.mjs');
  globalThis.document={getElementById:()=>({})};
  const gps=new SurroundingsPosition();
  const fix=(x,y,at)=>{
    const [longitude,latitude]=ll(x,y);
    gps.observe({hasFix:true,longitude,latitude,speed:12,bearingDeg:0,
      bearingAccuracyDeg:1,horizontalAccuracy:2,unixTimestampMillis:10000+at},at);
  };
  try{
    const layer=new PassageLayer(engine,new Group());
    layer.use([{kind:"tunnel",name:"터널",width:13,lanes:3,points:[ll(0,-120),ll(0,300)]}]);
    const tick=(ms,pose=gps.pose(ms,12))=>layer.update(true,pose,
      {speed:12,epoch:1,metres:ms*.012},NaN,ms,"light");
    fix(0,0,0);
    assert.equal(tick(0).confirmedInside,true);
    for(let i=1;i<=5;i++)assert.equal(tick(i*1000,null).estimated,true);
    gps.reset();
    fix(96,62,5100);
    assert.ok(gps.pose(5100,12));
    for(const ms of [5100,5350,5500,5900]){
      const r=tick(ms);
      assert.equal(r?.estimated,true);
      assert.equal(r.recovering,false);
      assert.equal(r.held,false);
    }
    close(layer.state.exit,300-5.9*12);
    gps.reset();
    fix(0,72,6000);
    assert.equal(tick(6000)?.recovering,true);
    fix(0,79,6600);
    assert.equal(tick(6600)?.confirmedInside,true);
    assert.equal(layer.state.estimated,false);
    layer.reset();
  }finally{delete globalThis.document;}
});

test('consistent offset GPS fixes complete the tunnel blend or clear a missed exit',async()=>{
  const {PassageLayer}=await import('../www/assets/passage-layer.js');
  globalThis.document={getElementById:()=>({})};
  try{
    for(const [east,north] of [[96,0],[0,90],[0,320]]){
      const layer=new PassageLayer(engine,new Group());
      layer.use([{kind:"tunnel",name:"터널",width:13,lanes:3,points:[ll(0,-120),ll(0,300)]}]);
      const tick=(ms,x=0,y=0)=>{
        const [lon,lat]=ll(x,ms*.012+y);
        const pose=ms>0&&ms<=5000?null:{lon,lat,heading:0,receipt:ms,source:"gpsLocationExternal"};
        return layer.update(true,pose,{speed:12,epoch:1,metres:ms*.012},NaN,ms,"light");
      };
      for(let t=0;t<=5000;t+=1000)tick(t);
      for(let t=5100;t<5400;t+=100)assert.equal(tick(t,east,north)?.recovering,false);
      for(let t=5400;t<5900;t+=100)assert.equal(tick(t,east,north)?.recovering,true);
      const result=tick(5900,east,north);
      if(north===90){
        assert.equal(result.estimated,false);
        close(result.exit,300-5.9*12-north);
      }else assert.equal(result,null);
      assert.equal(layer.returnFix,null);
      layer.reset();
    }
  }finally{delete globalThis.document;}
});

test('confirmed exits clear the badge between a short underpass and the next tunnel',async()=>{
  const {PassageLayer}=await import('../www/assets/passage-layer.js');
  const badge={hidden:true};
  globalThis.document={getElementById:()=>badge};
  try{
    for(const gap of [8,30,80]){
      const layer=new PassageLayer(engine,new Group());
      const start=24+gap,end=start+166;
      layer.use([
        {kind:"underpass",name:"A",width:13,lanes:3,points:[ll(0,0),ll(0,24)]},
        {kind:"tunnel",name:"B",width:13,lanes:3,points:[ll(0,start),ll(0,end)]}
      ]);
      for(let n=-30;n<=end+16;n++){
        const [lon,lat]=ll(0,n);
        const state=layer.update(true,{lat,lon,heading:0,source:"gpsLocationExternal"},
          {speed:20,epoch:1,metres:n+30},NaN,(n+30)*50,"light");
        if(n===12||n===start+12){
          assert.equal(state.interiorLighting,true);
          assert.equal(badge.hidden,false);
          assert.match(badge.textContent,n===12?/지하차도 A.*12 m/:/터널 B.*154 m/);
        }
        if((n>24&&n<start)||n>end){
          assert.ok(!state?.interiorLighting);
          if(n>end)assert.equal(badge.hidden,true);
          else if(!badge.hidden)assert.match(badge.textContent,/터널 B.*입구/);
        }
      }
      layer.reset();
    }
  }finally{delete globalThis.document;}
});

test("a portal immediately removes surface roads and markings and restores them on exit",()=>{
  const badges=new Map();
  globalThis.document={getElementById(id){
    if(!badges.has(id))badges.set(id,{dataset:{},hidden:true});
    return badges.get(id);
  }};
  try{
    const feature=(properties,points)=>({type:"Feature",properties,
      geometry:{type:"LineString",coordinates:points.map(([x,y])=>ll(x,y))}});
    const map=parseSceneryMap({type:"FeatureCollection",features:[
      feature(tags,[[0,0],[0,40]]),
      feature({highway:"primary"},[[-50,20],[50,20]])
    ]});
    const view=new SceneryMapLayer(engine,new Group());
    view.use(map,"offline");
    const tick=(now,n)=>{
      const [longitude,latitude]=ll(0,n);
      const pose=mapPose({connected:true,vehicle:{longitude,latitude,headingDeg:0,present:true}},0,null,Infinity,20);
      view.update({enabled:true,trackPassage:true,pose,now,dt:.05,low:false,theme:"light",speed:20,
        motion:{speed:20,epoch:1,metres:n+1},yawRate:NaN});
    };
    const roadVisible=()=>[...view.meshes.keys()].some(item=>item.kind==="road");
    tick(0,-1);
    assert.ok(roadVisible());
    tick(100,1);
    assert.equal(view.passageState.confirmedInside,true);
    assert.equal(view.underground,true);
    assert.equal(roadVisible(),false);
    for(const kind of ["crossing","gore","hatch","lamp","rail","stop","patch","sidewalk"])
      assert.equal(view.levelOf({kind}),null,kind);
    tick(2000,39);
    assert.equal(roadVisible(),false);
    tick(2100,41);
    assert.equal(view.underground,false);
    assert.ok(roadVisible());
    view.resetPose();
  }finally{delete globalThis.document;}
});
