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
