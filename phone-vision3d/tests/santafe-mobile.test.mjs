import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {fh as Loader} from "../www/assets/three-runtime.js";
import {santaFeTemplate} from "../www/assets/santafe-tm.mjs";
const release=process.env.RELEASE_WWW;
const file=release ? resolve(release,"models/santafe-tm-2021.glb")
  : new URL("../private/santafe-tm-2021.glb",import.meta.url);

test("mobile exterior keeps bumper coordinates, wheel pivots and shared geometry",
  {skip:!release && !existsSync(file)},async()=>{
    const bytes=readFileSync(file);
    if(release) assert.equal(createHash("sha256").update(bytes).digest("hex"),
      "614ee6e882f030b72b76161dc14884f3fde022750594cf578e5b0d6e9b23c122");
    const {scene}=await new Loader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    const car=santaFeTemplate(scene);
    assert.ok(car.rig && car.triangles<100000);
    assert.ok(Math.abs(car.box.min.y)<.001 && Math.abs(car.box.min.z)<.001);
    assert.ok(Math.abs(car.box.max.z-4.785)<.001);
    const {sites,brakes,wheelParts}=car.rig;
    assert.equal(sites.length,4);
    assert.equal(brakes.length,4);
    assert.equal(wheelParts.length,3);
    for(const [i,site] of sites.entries()) {
      assert.equal(Math.sign(site.x),i%2?1:-1);
      assert.ok(Math.abs(site.y-.3696)<.001);
      assert.ok(Math.abs(site.z-(i<2?.945:3.710))<.001);
      assert.equal(brakes[i].z,site.z);
    }
    assert.equal(car.preview.filter(p=>p.name==="Tire").length,4);
    assert.equal(new Set(car.preview.filter(p=>p.name==="Tire").map(p=>p.geometry)).size,1);
    for(const {geometry} of car.preview){
      const {position,normal}=geometry.attributes;
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(geometry.index.array.every(i=>i<position.count));
    }
    const bounds=name=>car.parts.find(p=>p.name===name).geometry.boundingBox;
    assert.ok(bounds("Taillight").min.z>4);
    assert.ok(bounds("Headlight").max.z<.6);
  });
