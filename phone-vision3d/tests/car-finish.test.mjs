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
