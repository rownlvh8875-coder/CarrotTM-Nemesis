import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSceneryMap } from '../www/assets/map-scenery.js';
import { overpassFeatures } from '../www/assets/map-network.js';

const footprint=[[127,37],[127.0002,37],[127.0002,37.0002],[127,37.0002],[127,37]];
const way=(tags,points=footprint)=>({type:'way',tags,geometry:points.map(([lon,lat])=>({lon,lat}))});
const building=(tags={})=>({building:'yes',...tags});

test("roofs, gates and underground structures do not become solid street-level buildings",()=>{
  const items=[building(),building({location:'underground'}),building({layer:'-1'}),
    building({building:'roof'}),building({building:'gate'}),building({building:'carport'}),
    building({building:'bridge'}),building({building:'no'})];
  const osm=overpassFeatures({elements:items.map(tags=>way(tags))});
  assert.equal(parseSceneryMap(osm).count.building,1);
  const geo={type:'FeatureCollection',features:items.map(properties=>({type:'Feature',
    properties,geometry:{type:'Polygon',coordinates:[footprint]}}))};
  assert.equal(parseSceneryMap(geo).count.building,1);
});

test("a broken outline cannot join two separate sections into a phantom wall",()=>{
  const gap=footprint.slice();
  gap.splice(2,0,[null,37.0001]);
  const osm=overpassFeatures({elements:[way(building(),gap),way(building())]});
  assert.equal(parseSceneryMap(osm).count.building,1);
});

test("the same office keeps its mapped storeys and style through tile changes without address data",()=>{
  const tags={building:"office",height:"32","building:levels":"7",name:"hidden",
    "addr:housenumber":"hidden","contact:phone":"hidden"};
  const poly=way(tags);
  const first=overpassFeatures({elements:[poly]});
  const second=overpassFeatures({elements:[way({highway:'primary'},[[126.98,37],[126.981,37]]),
    {type:'relation',tags,members:[{role:'outer',type:'way',ref:47,geometry:poly.geometry}]}]});
  const read=data=>parseSceneryMap(data).objects.find(o=>o.kind==="building");
  assert.ok(!JSON.stringify([first,second]).includes("hidden"));
  for(const item of [read(first),read(second)]){
    assert.equal(item.height,32);
    assert.equal(item.levels,7);
    assert.equal(item.facade,"office");
    assert.ok(Number.isFinite(item.shade));
  }
  assert.equal(read(first).shade,read(second).shade);
});

test("apartments, storage buildings and older cached maps use bounded facade details",()=>{
  const osm=overpassFeatures({elements:[way({building:'apartments','building:levels':'5'}),
    way({building:'warehouse',height:'9'}),way({building:'yes',height:'16','building:levels':'9999'})]});
  osm.features.push({type:'Feature',properties:{kind:'building',height:6},
    geometry:{type:'Polygon',coordinates:[footprint]}});
  const buildings=parseSceneryMap(osm).objects;
  assert.deepEqual(buildings.map(b=>b.facade),["home","plain","neutral","neutral"]);
  assert.deepEqual(buildings.map(b=>b.levels),[5,3,5,2]);
});
