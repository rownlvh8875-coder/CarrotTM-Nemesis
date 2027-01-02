
import test from "node:test";
import assert from "node:assert/strict";
import {RoadNet,RoadGuide,roadWay,deckPath} from "../www/assets/road-levels.mjs";
import {overpassFeatures} from "../www/assets/map-network.js";
import {parseSceneryMap} from "../www/assets/map-scenery.js";
const road=(net,points,tags={})=>net.add({...roadWay({highway:"motorway",...tags}),scale:1},points,points.map(p=>p.join()));
test("toll notice follows the matched road only",()=>{
  const n=new RoadNet(),g=new RoadGuide();
  road(n,[[0,-20],[0,90],[0,200]]);
  n.tolls=new Map([["0,90",true]]);
  g.update(n,0,0,0,1);
  assert.equal(g.notice(10).text,"요금소 90 m");
  g.state.unsure=true;assert.equal(g.notice(10),null);
  g.reset();g.update(n,0,98,0,1);assert.equal(g.notice(10),null);
});
