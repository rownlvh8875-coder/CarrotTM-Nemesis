import test from 'node:test';
import assert from 'node:assert/strict';
import { SurroundingsPosition } from '../www/assets/surroundings-position.mjs';

function sample(t, lat, overrides={}) {
  return {hasFix:true, latitude:lat, longitude:127, speed:12, bearingDeg:0,
    horizontalAccuracy:1.5, bearingAccuracyDeg:2, unixTimestampMillis:100000+t, ...overrides};
}

test("a single location jump with a plausible bearing cannot move scenery or select another tile",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0,12);
  gps.observe(sample(200,37.000022),200,12);
  gps.observe(sample(400,37.009,{bearingDeg:170}),400,12);
  assert.equal(gps.position(400).lat,37.000022);
  assert.equal(gps.position(400).at,200);
  assert.equal(gps.pose(400,12).heading,0);
  gps.observe(sample(600,37.000065),600,12);
  assert.equal(gps.pose(600,12).lat,37.000065);
  assert.equal(gps.position(600).at,600);
});

test("an outlier and repeats never refresh the last good fix",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0);
  const spike=sample(1000,37.012);
  gps.observe(spike,1000);
  gps.observe(spike,1700);
  assert.equal(gps.position(1800),null);
  assert.equal(gps.pose(1800,12),null);
});

test("reacquisition needs two nearby fresh fixes and cannot inherit the old road direction",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0);
  gps.observe(sample(200,37.02,{speed:0}),200);
  assert.equal(gps.position(200).lat,37);
  gps.observe(sample(400,37.020002,{speed:0}),400);
  assert.equal(gps.position(400).lat,37.020002);
  assert.equal(gps.pose(400,0),null);
  gps.observe(sample(600,37.020003,{speed:3,bearingDeg:85}),600,3);
  assert.equal(gps.pose(600,3).heading,85);
});

test("an old no-fix packet does not invalidate a newer good reading",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(120,37),120);
  gps.observe(sample(100,37,{hasFix:false}),160);
  assert.equal(gps.position(160)?.lat,37);
  gps.observe(sample(210,37,{hasFix:false}),210);
  assert.equal(gps.position(211),null);
  gps.observe(sample(120,37),220);
  assert.equal(gps.position(221),null);
  gps.reset();
  gps.observe(sample(110,37.4),230);
  assert.equal(gps.position(230).lat,37.4);
});

test("stoplight drift does not move the current map, even with a false moving GNSS course",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0,12);
  gps.observe(sample(600,37.00004,{speed:0}),600,0);
  for (let t=800;t<=11800;t+=200) {
    gps.observe(sample(t,37.000067,{speed:3,bearingDeg:175,longitude:126.999965}),t,0);
    const p=gps.pose(t,0);
    assert.equal(p?.heading,0);
    assert.equal(p.lat,37.00004);
    assert.equal(p.lon,127);
    assert.deepEqual(gps.position(t),{lat:37.00004,lon:127,at:t});
  }
  gps.observe(sample(12000,37.000047,{speed:1}),12000,1);
  assert.equal(gps.pose(12000,1).lat,37.000047);
  gps.observe(sample(12200,37.000064),12200,12);
  assert.equal(gps.pose(12200,12).lat,37.000064);
});

test("at a stop GNSS alone can hold nearby coordinates but never keeps an expired sample alive",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0);
  gps.observe(sample(300,37.00002,{speed:0}),300);
  gps.observe(sample(900,37.000005,{speed:0.03}),900);
  assert.equal(gps.pose(1200,0).lat,37.00002);
  assert.equal(gps.position(2700),null);
  gps.observe(sample(2800,37.000021,{speed:0}),2800);
  assert.equal(gps.pose(2800,0),null);
});

test("fresh stationary wheel speed prevents a false start heading",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37,{speed:3,bearingDeg:166}),0,0);
  assert.equal(gps.position(0).lat,37);
  assert.equal(gps.pose(0,0),null);
  gps.observe(sample(250,37.00001),250,12);
  assert.equal(gps.pose(250,12).heading,0);
});

test("a single reversed course cannot spin the street, including across north",()=>{
  const gps=new SurroundingsPosition();
  for(const [t,lat,bearing,expected] of [
    [0,37,359,359],[200,37.00002,1,1],[400,37.00004,179,1],
    [600,37.00006,2,2],[800,37.00008,100,2],[1000,37.00009,102,102]
  ]) {
    gps.observe(sample(t,lat,{bearingDeg:bearing}),t,12);
    assert.equal(gps.pose(t,12)?.heading,expected);
    assert.equal(gps.pose(t,12)?.lat,lat);
  }
});

test("a stopped spike with no fresh bearing does not drop a locked scene or move a tile",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0,12);
  gps.observe(sample(400,37.00002,{speed:0}),400,0);
  gps.observe(sample(600,37.03003,{speed:0,bearingDeg:NaN}),600,0);
  const pose=gps.pose(600,0);
  assert.equal(pose?.heading,0);
  assert.equal(pose?.lat,37.00002);
  assert.equal(gps.position(600).at,400);
  assert.equal(gps.pose(2200,0),null);
});

test("low wheel-speed noise cannot advance a locked street between fixes",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0,12);
  gps.observe(sample(400,37.00002,{speed:0}),400,.1);
  const current=gps.pose(400,.1);
  const later=gps.pose(1100,.1);
  assert.equal(current.y,later.y);
});

test("a standstill between GNSS fixes invalidates the last movement pair until two new fixes",()=>{
  const gps=new SurroundingsPosition();
  const moving=(t,m)=>gps.observe(sample(t,37+m/111320,{speed:10}),t);
  moving(0,0);
  moving(200,2);
  assert.equal(gps.drawingSpeed(210,undefined),10);
  assert.equal(gps.drawingSpeed(240,0),0);
  assert.equal(gps.drawingSpeed(260,null),0);
  gps.observe(sample(200,37,{speed:10}),300);
  assert.equal(gps.drawingSpeed(310,null),0);
  moving(400,4);
  assert.equal(gps.drawingSpeed(410,null),0);
  moving(600,6);
  assert.equal(gps.drawingSpeed(610,null),10);
  assert.equal(gps.drawingSpeed(1250,null),0);
});

test("a held stop cannot be the starting fix of a GPS-only movement pair",()=>{
  const gps=new SurroundingsPosition();
  gps.observe(sample(0,37),0,12);
  gps.observe(sample(200,37),200,0);
  gps.observe(sample(400,37+2.4/111320),400);
  assert.equal(gps.drawingSpeed(410,NaN),0);
  gps.observe(sample(600,37+4.8/111320),600);
  assert.equal(gps.drawingSpeed(610,NaN),12);
});
