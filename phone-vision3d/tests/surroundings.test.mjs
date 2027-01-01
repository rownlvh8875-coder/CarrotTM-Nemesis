import test from 'node:test';
import assert from 'node:assert/strict';
import { SurroundingsPosition } from '../www/assets/surroundings-position.mjs';
import { parseSceneryMap, SceneryMapLayer } from '../www/assets/map-scenery.js';
import { overpassFeatures } from '../www/assets/map-network.js';
import { nearLane, conflictsWithLane, edgeRelief, surfaceRoad, roadWidth, roadSections, markedCrossing, roadGeometry,
  crossingGeometry } from '../www/assets/surface-roads.mjs';
import { vehicleBody } from '../www/assets/vehicle-bodies.mjs';
import { co as Geometry, Xa as Attribute } from '../www/assets/three-runtime.js';
import { PhoneOrbitCamera } from '../www/assets/auto-camera.js';

const fix = {hasFix:true, latitude:37, longitude:127, speed:12, bearingDeg:90,
  bearingAccuracyDeg:1.6, horizontalAccuracy:2.4, unixTimestampMillis:10000};

test("only valid GNSS fixes drive the map and repeated timestamps do not extend TTL",()=>{
  const tracker=new SurroundingsPosition();
  tracker.observe(fix,100);
  const pose=tracker.pose(110,12);
  assert.equal(pose.source,'gpsLocationExternal');
  assert.equal(pose.course,Math.PI/2);
  tracker.observe({...fix,longitude:128},1300);
  tracker.observe({...fix,longitude:128,unixTimestampMillis:9000},1450);
  assert.equal(tracker.position(1500).lon,127);
  assert.equal(tracker.pose(1900,12),null);
  assert.equal(tracker.position(1900),null);
  for(const invalid of [{hasFix:false},{horizontalAccuracy:45},{longitude:NaN},
    {latitude:0,longitude:0},{latitude:85},{longitude:-200}]) {
    tracker.reset();
    tracker.observe({...fix,...invalid},200);
    assert.equal(tracker.position(201),null);
  }
});

test("stay oriented through a red light with fresh fixes; hide if the course is lost",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(fix,0);
  for(let t=1000;t<=60000;t+=1000) {
    gps.observe({...fix,speed:0,bearingDeg:0,unixTimestampMillis:10000+t},t);
    assert.equal(gps.pose(t,0).heading,90);
  }
  assert.equal(gps.pose(60001,4),null);
  gps.observe({...fix,speed:0,latitude:37.00011,unixTimestampMillis:71000},61000);
  assert.equal(gps.pose(61000,0),null);
  gps.observe({...fix,speed:0,unixTimestampMillis:73000},63000);
  assert.equal(gps.pose(63000,0),null);
});

test("never guess north from a stopped fix and never derive a direction from a jump",()=>{
  const gps=new SurroundingsPosition();
  const sample={...fix,bearingDeg:undefined,unixTimestampMillis:undefined};
  gps.observe({...sample,speed:0},0);
  assert.ok(gps.position(1));
  assert.equal(gps.pose(1,0),null);
  gps.observe({...sample,longitude:127.00015},1000);
  assert.equal(gps.pose(1100,10).heading,90);
  gps.observe({...sample,latitude:38},1200);
  assert.equal(gps.pose(1200,10),null);
  gps.reset();
  assert.equal(gps.position(1200),null);
});

test("road classes and widths respect grade separation and mapped details",()=>{
  assert.ok(surfaceRoad({tags:{highway:"primary"}}));
  for(const tags of [{bridge:"yes"},{tunnel:"yes"},{layer:"-1"},{covered:"yes"},{area:"yes"},
    {service:"driveway"},{service:"parking_aisle"},{highway:"cycleway"},{highway:"footway"}])
    assert.equal(surfaceRoad({highway:"service",...tags}),false);
  assert.equal(roadWidth({width:"12 m",lanes:2}),12);
  assert.equal(roadWidth({width:"20 ft"}),6.096);
  assert.equal(roadWidth({width:"120 m",lanes:"2"}),6.4);
  assert.equal(roadWidth({highway:"residential"}),5.4);
  assert.equal(roadWidth({oneway:"yes"}),4.2);
  assert.equal(markedCrossing({footway:"crossing"}),false);
  assert.equal(markedCrossing({footway:"crossing",crossing:"unmarked","crossing:markings":"yes"}),false);
  assert.equal(markedCrossing({footway:"crossing","crossing:markings":"zebra:double"}),true);
  assert.equal(markedCrossing({footway:"crossing",crossing:"zebra",bridge:"yes"}),false);
});

test("OSM to scenery retains motor roads, buildings and marked crossings without bridging invalid vertices",()=>{
  const a={lat:37,lon:127},b={lat:37.00012,lon:127};
  const way=(tags,geometry=[a,b])=>({type:'way',tags,geometry});
  const data=overpassFeatures({elements:[
    way({highway:'primary',lanes:'3',name:'do not retain'}),
    way({highway:'primary',bridge:'yes'}),
    way({highway:'trunk'},[a,{lat:null,lon:127},b]),
    way({footway:'crossing',crossing:'zebra'}),
    way({footway:'crossing',crossing:'unmarked'}),
    way({footway:'sidewalk'}),
    way({building:'yes','building:levels':'5'},[a,b,{lat:37.00012,lon:127.0002},a])
  ]});
  assert.ok(data.surfaceRoads);
  assert.ok(!JSON.stringify(data).includes("do not retain"));
  const map=parseSceneryMap(data);
  assert.deepEqual(map.count,{building:1,road:1,sidewalk:1,passage:0,crossing:1,bridge:1});
  const get=kind=>map.objects.find(item=>item.kind===kind);
  assert.equal(get("building").height,15);
  assert.ok(Math.abs(get("road").width*Math.cos(37*Math.PI/180)-9.6)<.001);
  for(const [kind,build] of [["road",roadGeometry],["crossing",crossingGeometry]]){
    const geo=build({Geometry,Attribute},get(kind));
    const pos=geo.getAttribute("position");
    assert.ok(pos.count>=8);
    assert.ok(pos.array.every(Number.isFinite));
    assert.ok(geo.index.array.every(i=>i>=0 && i<pos.count));
    for(let j=0;j<pos.count;j++)
      assert.ok(kind==="road"?pos.getY(j)<0:pos.getY(j)>0);
    geo.dispose();
  }
});

test("long road segments are split locally and implausible spans never connect",()=>{
  const pieces=roadSections([[0,0],[0,1000]],1);
  assert.equal(pieces.length,8);
  assert.deepEqual(pieces[0].at(-1),pieces[1][0]);
  assert.deepEqual(roadSections([[0,0],[0,6000]],1),[]);
});

test("rounded bodies are instanced by material with valid normals, contact heights and bounded mesh sizes",()=>{
  for(const type of ["suv","van","bus","truck","heavy"]){
    const body=vehicleBody(type);
    assert.ok(body.parts.length<=8);
    assert.equal(body.parts.length,new Set(body.parts.map(p=>p.name)).size);
    for(const {geometry,name} of body.parts){
      const p=geometry.attributes.position;
      assert.ok(geometry.index.count%3===0 && geometry.index.count>0);
      assert.ok(geometry.index.array.every(i=>i<p.count));
      assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
      if(name==="Tire"){
        geometry.computeBoundingBox();
        assert.ok(Math.abs(geometry.boundingBox.min.y)<.003);
      }
      geometry.dispose();
    }
  }
});

test("street camera keeps the horizon at a stop, with a steeper view for portrait",()=>{
  function at(fov){
    const camera=new PhoneOrbitCamera({addEventListener(){}},{street:true});
    const rig={camX:0,centerZ:0,lookX:0};
    for(let now=0;now<6400;now+=100){
      camera.update({driving:true,car:{vEgo:0},carAge:10,now});
      camera.apply({b:0,px:0,py:0,pz:0,tx:0,ty:0,tz:0},rig,fov);
    }
    return camera;
  }
  const landscape=at(45),portrait=at(80);
  assert.ok(landscape.pitch>=20 && landscape.pitch<24);
  assert.ok(portrait.pitch>landscape.pitch+5);
  assert.ok(portrait.zoom<landscape.zoom);
});

test("a shifted building never covers the car, nearby path or chase camera",()=>{
  const square=(x,y,r)=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
  const box=(x,y,r)=>({center:[x,y],radius:Math.SQRT2*r,rings:[square(x,y,r)]});
  const straight=nearLane(0,0,0,1,()=>0);
  assert.equal(conflictsWithLane(box(0,-6,3),straight,2),true);
  assert.equal(conflictsWithLane(box(0,24,3),straight,2),true);
  assert.equal(conflictsWithLane(box(7,24,3),straight,2),false);
  const east=nearLane(0,0,Math.PI/2,1,d=>d/3);
  assert.equal(conflictsWithLane(box(24,8,2),east,2),true);
  assert.equal(conflictsWithLane(box(24,0,2),east,2),false);
  const courtyard=box(0,0,10);
  courtyard.rings.push(square(0,0,6));
  assert.equal(conflictsWithLane(courtyard,[[0,0]],2),false);
  assert.equal(conflictsWithLane(courtyard,[[5,0]],2),true);
});

test("a low-confidence or missing road edge cannot create a raised roadside",()=>{
  for(const std of [NaN,-.01,undefined,1.1,.85]) assert.equal(edgeRelief(std),0);
  assert.equal(edgeRelief(.25),1);
  assert.ok(edgeRelief(.5)>edgeRelief(.7) && edgeRelief(.5)<1);
});

test("visibility scan keeps a lateral building while filtering a conflicting footprint",()=>{
  const map={origin:[11,9],objects:[0,15].map(x=>({
    kind:"building",center:[x,12],radius:6,rings:[[[x-3,9],[x+3,9],[x+3,15],[x-3,15]]]
  }))};
  const pose={x:11,y:9,scale:1,course:0};
  for(const low of [true,false]){
    let selected;
    SceneryMapLayer.prototype.scan.call({map,locate(){},levelOf:()=>"flat",meshes:{has:()=>true},removeMeshes(keep){selected=[...keep];}},
      pose,low,()=>0);
    assert.deepEqual(selected,[map.objects[1]]);
  }
});

test("a survey vertex in the middle of a stripe preserves its width",()=>{
  const stripe=path=>crossingGeometry({Geometry,Attribute},{rings:[path],width:4,step:1,center:[0,0]}).getAttribute("position");
  const p=stripe([[0,0],[.5,0],[.51,0],[1,0]]);
  let length=0;
  for(let i=0;i<p.count;i+=4) length+=p.getX(i+2)-p.getX(i);
  assert.ok(Math.abs(length-.472)<1e-6);
});
