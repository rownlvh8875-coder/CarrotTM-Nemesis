import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {vehicleBody} from "../www/assets/vehicle-bodies.mjs";
import {fh as Loader} from '../www/assets/three-runtime.js';
import {santaFe, santaFeTemplate} from '../www/assets/santafe-tm.mjs';
import {readFileSync, readdirSync} from 'node:fs';
const models=new URL('../www/models/',import.meta.url);
const bytes=readFileSync(new URL(santaFe.file,models));
const raw=await new Loader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const ego=santaFeTemplate(raw.scene);

const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} vs ${b}`);
const bounds=name=>ego.parts.find(p=>p.name===name).geometry.boundingBox;

test("only the attached Santa Fe GLB is installed for ego; independent traffic LOD assets remain",()=>{
  assert.deepEqual(readdirSync(models).filter(f=>f.endsWith('.glb')).sort(),
    ['car.glb','car_far.glb',santaFe.file,'scenery.glb','signs.glb']);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),
    "0e5681f8ec5c94dae843048f694df0b6ab5f386982a3dec7de871ae6edf39115");
  assert.equal(raw.scene.children.length,56);
  for (const model of ["car.glb","car_far.glb"]) assert.notDeepEqual(readFileSync(new URL(model,models)),bytes);
});

test("Santa Fe retains the front anchor, measured wheelbase, tyre contact and lamp direction",()=>{
  close(ego.box.min.z,0);
  close(ego.box.max.z,4.785);
  close(ego.box.min.y,0);
  const tire=bounds("Tire");
  close(tire.min.y,0);
  close(tire.max.z-tire.min.z-(tire.max.y-tire.min.y),2.765);
  assert.ok(bounds("Taillight").min.z>4.5);
  assert.ok(bounds("Headlight").max.z<.25 && bounds("Grille").max.z<.25);
  assert.equal(ego.parts.length,8);
  assert.ok(ego.triangles<12000);
  for(const {geometry} of ego.parts){
    const p=geometry.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
    assert.ok(geometry.index.array.every(index=>index<p.count));
  }
});

test("rebuilding the preview preserves original geometry and other classes retain their own shapes",()=>{
  const next=santaFeTemplate(raw.scene);
  assert.equal(next.triangles,ego.triangles);
  assert.ok(next.box.equals(ego.box));
  const lengths=new Set();
  for(const kind of ["suv","van","bus","truck","heavy","bike"]){
    const model=vehicleBody(kind);
    lengths.add(model.length);
    assert.notEqual(model.length,santaFe.length);
    const tail=model.parts.find(part=>part.name==="Taillight").geometry;
    tail.computeBoundingBox();
    assert.ok(tail.boundingBox.max.z>-.25 && tail.boundingBox.max.z<.1);
    for(const {geometry} of model.parts)geometry.dispose();
  }
  assert.equal(lengths.size,6);
});
