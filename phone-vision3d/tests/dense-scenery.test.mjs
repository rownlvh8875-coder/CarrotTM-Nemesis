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

test("changing the map origin removes old ground shadows before the new mesh queue runs",async()=>{
  const {aa:Group,$o:Mesh,co:Geometry,qa:Attribute,Fc:Path,Ic:Shape,xl:ShapeGeometry,
    Pl:StandardMaterial,Vo:BasicMaterial}=await import("../www/assets/three-runtime.js");
  const previous=globalThis.document;
  globalThis.document={getElementById:()=>({dataset:{},hidden:true})};
  try {
    const layer=new SceneryMapLayer({Group,Mesh,Geometry,Attribute,Path,Shape,ShapeGeometry,StandardMaterial,BasicMaterial},new Group());
    const house={kind:"building",rings:[[[5,10],[10,10],[10,20],[5,20]]]};
    const first={origin:[0,0],objects:[house]};
    layer.use(first,"offline");
    layer.meshes.set(house,new Mesh(new Geometry(),layer.wall));
    layer.updateShade(1);
    const shade=layer.shadeMesh;
    let disposed=0;
    shade.geometry.addEventListener("dispose",()=>disposed++);
    layer.waiting=[house];
    layer.use(first,"offline");
    assert.equal(disposed,0);
    layer.use({origin:[200,0],objects:[]},"offline");
    assert.equal(disposed,1);
    assert.equal(shade.parent,null);
    assert.equal(layer.shadeMesh,null);
    assert.ok(!layer.waiting?.length);
    assert.ok(!layer.shaded?.length);
    const modes=layer.guide.modes;
    for(let i=0;i<120;i++)layer.update({enabled:false});
    assert.equal(layer.guide.modes,modes);
    assert.equal(disposed,1);
  } finally {
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
});

test("parked scans reuse distance order but retest the lane, level, view and map",()=>{
  let reads=0,allowed=true;
  const house={kind:"building",center:[6,15],radius:3,rings:[[[5,14],[7,14],[7,16],[5,16]]]};
  const far={kind:"road",get center(){reads++;return [500,0]},radius:2};
  const layer={locate(){}, levelOf:()=>allowed?"flat":null, map:{origin:[0,0],objects:[far,house]},
    meshes:new Set(),removeMeshes(keep){this.drawn=[...keep]}};
  const tick=(left=0,low=false,cone=0,x=0,speed=0)=>{
    SceneryMapLayer.prototype.scan.call(layer,{x,y:0,course:0,scale:1},low,()=>left,speed,cone);
    return layer.drawn;
  };
  assert.deepEqual(tick(),[house]);
  assert.deepEqual(tick(-6),[]);
  allowed=false;
  assert.deepEqual(tick(),[]);
  assert.equal(reads,1);
  allowed=true;
  tick(0,true,.3);
  tick(0,true,.6);
  tick(0,true,.6,1);
  tick(0,true,.6,1,5);
  assert.equal(reads,5);
  layer.map.objects=[far];
  assert.deepEqual(tick(),[]);
});
