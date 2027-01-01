import assert from "node:assert/strict";
import test from "node:test";
import { carFinish } from "../www/assets/car-finish.mjs";

test("the light on cars finds its places in the shader and needs no texture", () => {
  for (const kind of ["paint", "glass"]) {
    const sky = { value: 1 }, shader = { uniforms: {}, vertexShader: "#include <common>\nvoid main() {\n#include <begin_vertex>\n}",
      fragmentShader: "#include <common>\nvoid main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n}" };
    carFinish(shader, kind, sky);
    assert.equal(shader.uniforms.carSky, sky);
    assert.match(shader.vertexShader, /vCarHeight = position\.y;/);
    assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= carSky/);
    assert.doesNotMatch(shader.fragmentShader + shader.vertexShader, /undefined|texture2D/);
  }
});

test("paint shoulder and lower glass tint share the original material pass",()=>{
  for(const [kind,pattern] of [["paint",/float shoulder/],["glass",/smoothstep\(.86,1.48,vCarHeight/]]){
    const s={uniforms:{},vertexShader:"",fragmentShader:"#include <emissivemap_fragment>"};
    carFinish(s,kind,{});
    assert.match(s.fragmentShader,pattern);
    assert.deepEqual(Object.keys(s.uniforms),["carSky"]);
  }
});

test("contact shadow darkens at wheels without a rectangular edge",async()=>{
  const {contactShade}=await import("../www/assets/car-finish.mjs");
  assert.ok(contactShade(.66,.51)>contactShade(.66,0));
  for(let i=0;i<=100;i++){
    const x=i/100;
    assert.equal(contactShade(1,x),0);
    assert.equal(contactShade(x,1),0);
    assert.equal(contactShade(-x,-.5),contactShade(x,.5));
    assert.ok(contactShade(x,.5)>=0 && contactShade(x,.5)<=1);
  }
});

test("outer tyre shadows stay local and symmetric without a dark border",async()=>{
 const {contactShade}=await import("../www/assets/car-finish.mjs");
 for(const side of [-1,1])for(const end of [-1,1]){
   const edge=contactShade(side*.77,end*.51);
   assert.ok(edge>.68 && edge<=1);
   assert.ok(edge>contactShade(side*.77,0)+.22);
   assert.equal(contactShade(side*.95,end*.51),contactShade(side*.95,0));
 }
});
