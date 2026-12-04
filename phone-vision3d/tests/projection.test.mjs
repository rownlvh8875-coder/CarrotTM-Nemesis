import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {projectionViewport,ProjectionReplay} from '../www/assets/projection-scene.js';

test('Android Auto bounds are surface pixels and frame the intersecting visible map in CSS pixels', () => {
  const host = {widthPx:1600,heightPx:960,dpi:320,
    visible:{left:0,top:0,right:1600,bottom:900},
    stable:{left:280,top:70,right:1550,bottom:920}};
  const {safe,visible,stable} = projectionViewport(host,800,480);
  assert.deepEqual(visible,{left:0,top:0,right:800,bottom:450});
  assert.deepEqual(stable,{left:140,top:35,right:775,bottom:460});
  assert.deepEqual(safe,{left:140,top:35,right:775,bottom:450});
  assert.deepEqual(projectionViewport(host,400,240).safe,{left:70,top:17.5,right:387.5,bottom:225});
});

test('host resize, clipping, missing rectangles and fully occluded map', () => {
  assert.deepEqual(projectionViewport({},800,480).safe,{left:0,top:0,right:800,bottom:480});
  const visible={left:-10,top:20,right:600,bottom:780};
  const stable={left:0,right:0,top:0,bottom:0};
  const narrow=projectionViewport({widthPx:600,heightPx:760,visible,stable},300,380);
  assert.deepEqual(narrow.safe,{left:0,top:10,right:300,bottom:380});
  assert.equal(projectionViewport({visible:stable},800,480).safe,null);
});

test('bundled playback uses the same model frame after seek, loop and surface recreation', async () => {
  const lines=(await readFile(new URL('../www/demo/map-demo.ndjson',import.meta.url),'utf8')).trim().split('\n');
  const [, ...frames]=lines.map(line=>JSON.parse(line));
  const recording={frames,duration:frames.at(-1).t};
  const make=()=>new ProjectionReplay(recording,()=>{},()=>{});
  const replay=make();
  for (let ms=0;ms<5200;ms+=42) replay.sample(ms);
  const snapshot = cursor => {
    const latest=cursor.sample(5200);
    return [latest.modelV2.decoded.frameId,latest.modelV2.t,latest.carrotNavi.decoded.vehicle.longitude];
  };
  const expected=snapshot(replay);
  assert.equal(expected[0],105);
  assert.equal(expected[1],5.2);
  assert.deepEqual(snapshot(make()),expected);
  replay.rewind();
  assert.deepEqual(snapshot(replay),expected);
  assert.equal(replay.sample(18_000+5200).modelV2.decoded.frameId,expected[0]);
  assert.equal(replay.loop,1);
  assert.deepEqual(snapshot(replay),expected);
  assert.deepEqual(replay.sample(0).modelV2.decoded.frameId,1);
});

test('projection selects its bootstrap and queues native layout before modules finish loading', async () => {
  const shell=await readFile(new URL('../www/assets/reload-once.js',import.meta.url),'utf8');
  function boot(search) {
    const context={location:{search},URLSearchParams,document:{documentElement:{dataset:{}}},
      window:{addEventListener(){}}};
    vm.runInNewContext(shell,context);
    return context;
  }
  const phone=boot('?src=sim');
  assert.equal(phone.window.__carProjection,undefined);
  const car=boot('?projection=1&dark=0&file=https://example.org/');
  assert.equal(car.document.documentElement.dataset.carProjection,'1');
  assert.equal(car.document.documentElement.dataset.theme,'light');
  car.window.__carProjection.update({dark:true,widthPx:900,seekMs:1200,file:'arbitrary'});
  const state=car.window.__carProjection.snapshot();
  assert.equal(state.dark,true); assert.equal(state.seekMs,1200); assert.equal(state.widthPx,900);
  assert.equal(state.ready,false); assert.equal(state.source,'replay'); assert.equal(state.file,undefined);
});
