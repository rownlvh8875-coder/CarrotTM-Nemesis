import test from "node:test";
import assert from "node:assert/strict";
import {structurePreview,previewSlope} from "../www/assets/simulation-map.js";
import {PassageLayer} from "../www/assets/passage-layer.js";
test("the underpass fades up before the merge notice clears on all three laps",()=>{
 for(const lap of [0,1056,2112]){
  const layer={material:{color:{set(){}}},mesh:{},badge:{},draw(){}};
  for(const at of [868,881,904,959,961,994,1010,1033]){
    const {tunnel}=structurePreview({ego:{s:lap+at}});
    assert.equal(tunnel.entry,994-at);
    const state=PassageLayer.prototype.preview.call(layer,tunnel,'dark');
    assert.equal(layer.badge.hidden,at<960||at>=1032);
    assert.equal(state.interiorLighting,at>=994&&at<1032);
    if(at>=904)assert.equal(layer.material.opacity,1);
    if(at===868)assert.equal(layer.material.opacity,0);
  }
 }
 assert.ok(previewSlope(985)<0 && previewSlope(1045)>0);
});
