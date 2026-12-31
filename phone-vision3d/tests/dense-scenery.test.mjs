import assert from 'node:assert/strict';
import test from 'node:test';
import { SceneryMapLayer } from '../www/assets/map-scenery.js';

function scan(objects, x, scale, low=false) {
  const layer={locate(){}, levelOf:()=>"flat", map:{origin:[0,0],objects},meshes:new Set(objects),
    removeMeshes(keep){this.drawn=[...keep];}};
  SceneryMapLayer.prototype.scan.call(layer,{x,y:0,course:0,scale},low,()=>0);
  return layer.drawn;
}

test("a dense tile stops rechecking far streets while keeping long and edge-of-range shapes",()=>{
  let reads=0;
  const objects=Array.from({length:3000},(_,id)=>({
    kind:'road',get center(){reads++;return [5000+id,0];},radius:5
  }));
  const at=(x,y,radius)=>({kind:'road',center:[x,y],radius});
  const a=at(0,20,2),b=at(0,160,6),c=at(-370,3,230),d=at(0,-31,1);
  objects.push(a,b,c,d);
  assert.deepEqual(scan(objects,0,1),[a,c,b]);
  reads=0;
  assert.deepEqual(scan(objects,0,1,true),[a]);
  assert.equal(reads,0,"repeated frame need not read distant centres");
  assert.deepEqual(scan(objects,0,.5),[a,d,c,b]);
  assert.ok(scan(objects,5020,1).includes(objects[20]));
});

test("equal distances retain input order across a cell boundary, including a replacement tile",()=>{
  const road=x=>({kind:'road',center:[x,10],radius:2});
  const filler=Array.from({length:1500},(_,k)=>road(k+800));
  const a=road(104),b=road(-104);
  assert.deepEqual(scan([...filler,a,b],0,1),[a,b]);
  assert.deepEqual(scan([...filler,b,a],0,1),[b,a]);
});
