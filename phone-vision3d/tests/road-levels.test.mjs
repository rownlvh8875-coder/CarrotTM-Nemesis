import test from "node:test";
import assert from "node:assert/strict";
import { RoadNet, RoadGuide, roadWay, elevatedRoad, deckPath, deckGeometry, crossingAcross, roadLabel } from "../www/assets/road-levels.mjs";
import { overpassFeatures } from "../www/assets/map-network.js";
import { parseSceneryMap } from "../www/assets/map-scenery.js";
import { co as Geometry, Xa as Attribute } from "../www/assets/three-runtime.js";

const net = roads => {
  const n = new RoadNet();
  for (const [tags, points] of roads) n.add({ ...roadWay(tags), scale: 1, id: tags.id }, points, points.map(p => p.join()));
  return n;
};
const by = (n, id) => n.ways.find(w => w.id === id);
const main = { id: "main", highway: "motorway", lanes: "2" };
const go = (n, x = 0, y = 0, course = 0) => { const g = new RoadGuide(); g.update(n, x, y, course, 1); return g; };

test("a bridge across the road is overhead from below and the road is hidden from above", () => {
  const n = net([[main, [[0, -200], [0, 800]]], [{ id: "over", highway: "primary", bridge: "yes", layer: "1" }, [[-80, 200], [80, 210]]]]);
  assert.equal(go(n).mode(by(n, "over")), "over");
  assert.equal(go(n, -40, 202, 1.5).mode(by(n, "main")), null);
  assert.equal(go(n, -40, 202, 1.5).mode(by(n, "over")), "flat");
});

test("my own bridge ahead stays at my height, with its name and length", () => {
  const n = net([[{ ...main, id: "a" }, [[0, -200], [0, 100]]], [{ ...main, id: "b", bridge: "yes", layer: "1", "bridge:name": "가람대교" }, [[0, 100], [0, 400]]],
    [{ ...main, id: "c" }, [[0, 400], [0, 900]]]]);
  assert.equal(go(n).mode(by(n, "b")), "flat");
  assert.equal(go(n).notice(25), null);
  assert.equal(go(n, 0, 200).notice(25).text, "가람대교 · 끝까지 200 m");
});

test("two roads one above the other are never told apart by guessing", () => {
  const n = net([[main, [[0, -200], [0, 800]]], [{ id: "deck", highway: "trunk", oneway: "yes", bridge: "yes", layer: "1" }, [[6, -200], [6, 800]]],
    [{ id: "cross", highway: "primary", bridge: "yes", layer: "2" }, [[-80, 200], [80, 200]]]]);
  for (const x of [0, 3, 6]) {
    const g = go(n, x);
    assert.equal(g.state.unsure, true);
    assert.equal(g.mode(by(n, "deck")), null);
    assert.equal(g.mode(by(n, "cross")), null);
    assert.equal(g.notice(25), null);
  }
});

test("a deck along the road further on, a joined ramp and an unknown height are not raised", () => {
  const n = net([[main, [[0, -200], [0, 300], [0, 800]]],
    [{ id: "along", highway: "trunk", bridge: "yes", layer: "1" }, [[-120, 60], [4, 200], [4, 260]]],
    [{ id: "ramp", highway: "motorway_link", oneway: "yes", bridge: "yes", layer: "1", destination: "수원;용인;서울" }, [[0, 300], [30, 380], [90, 400]]],
    [{ id: "vague", highway: "primary", bridge: "yes" }, [[-80, 200], [80, 200]]]]);
  const g = go(n);
  for (const id of ["along", "ramp", "vague"]) assert.equal(g.mode(by(n, id)), null, id);
  assert.equal(g.notice(28).text, "오른쪽 진출로 300 m · 수원 · 용인 방면");
});

test("merges and junctions are announced on the right side, wrong-way and side streets are not", () => {
  const n = net([[main, [[0, -200], [0, 200], [0, 800]]], [{ id: "in", highway: "motorway_link", oneway: "yes" }, [[-60, 60], [0, 200]]]]);
  assert.equal(go(n).notice(28).text, "왼쪽 합류 200 m");
  assert.equal(go(n, 0, 0, Math.PI).state, null);
  const s = { id: "main", highway: "primary", lanes: "4" };
  const cross = kind => net([[s, [[0, -200], [0, 150], [0, 800]]], [{ id: "x", highway: kind }, [[-90, 150], [0, 150], [90, 150]]]]);
  assert.equal(go(cross("secondary")).notice(14).text, "교차로 150 m");
  assert.equal(go(cross("service")).notice(14), null);
});

test("a tunnel hides everything above, and the road is not followed past an open choice", () => {
  const n = net([[{ ...main, tunnel: "yes", layer: "-1" }, [[0, -200], [0, 800]]], [{ id: "over", highway: "primary", bridge: "yes", layer: "1" }, [[-80, 200], [80, 200]]]]);
  assert.equal(go(n).mode(by(n, "over")), null);
  const fork = net([[main, [[0, -200], [0, 100]]], [{ ...main, id: "l" }, [[0, 100], [-60, 400]]], [{ ...main, id: "r" }, [[0, 100], [60, 400]]]]);
  assert.equal(go(fork).state.route.size, 1);
});

test("the slab comes down along the one road joined to it", () => {
  const n = net([[{ id: "in", highway: "primary" }, [[-300, 0], [-50, 0]]], [{ id: "deck", highway: "primary", bridge: "yes", layer: "1" }, [[-50, 0], [50, 0]]]]);
  const path = deckPath(n, by(n, "deck"), 1);
  assert.ok(path[0][2] < .01 && Math.abs(path[0][0] + 95) < 9.1);
  assert.equal(path.at(-1)[2], 1);
  const item = { rings: [path], center: [0, 0], width: 9, raise: 1 }, geo = deckGeometry({ Geometry, Attribute }, item), p = geo.getAttribute("position");
  assert.ok(p.array.every(Number.isFinite));
  // Free height under the bridge itself.
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 50) assert.ok(p.getY(i) > 5.5);
});

test("a crossing marked as a point spans the street as wide as it is drawn", () => {
  const n = net([[{ id: "a", highway: "secondary", lanes: "4" }, [[0, 0], [0, 50], [0, 90]]], [{ id: "b", highway: "secondary" }, [[90, 0], [90, 50], [90, 90]]]]);
  const line = crossingAcross(n, "0,50", 1);
  assert.ok(Math.abs(Math.hypot(line[0][0] - line[1][0], line[0][1] - line[1][1]) - 12.8) < 1e-6);
  const plain = crossingAcross(n, "90,50", 1);
  assert.ok(Math.abs(Math.hypot(plain[0][0] - plain[1][0], plain[0][1] - plain[1][1]) - 6.5) < 1e-6);
});

test("map answers keep bridge names and destinations, not street names", () => {
  const at = (lat, lon) => ({ lat, lon }), way = (tags, geometry) => ({ type: "way", tags, geometry });
  const data = overpassFeatures({ elements: [way({ highway: "primary", name: "어느길", lanes: "2" }, [at(37, 127), at(37.001, 127), at(37.002, 127)]),
    way({ highway: "primary", bridge: "yes", layer: "1", name: "한들교" }, [at(37.002, 127), at(37.003, 127)]),
    way({ highway: "motorway_link", oneway: "yes", destination: "대전", name: "램프" }, [at(37, 127), at(37, 127.001)]),
    { type: "node", lat: 37.001, lon: 127, tags: { highway: "crossing", crossing: "traffic_signals", name: "앞" } },
    { type: "node", lat: 37.0015, lon: 127, tags: { highway: "crossing", crossing: "unmarked" } }] });
  const text = JSON.stringify(data);
  assert.ok(data.roadLevels === 2 && text.includes("한들교") && text.includes("대전"));
  assert.ok(!text.includes("어느길") && !text.includes("램프") && !text.includes("앞"));
  const map = parseSceneryMap(data);
  assert.equal(map.count.bridge, 1);
  assert.equal(map.count.crossing, 1);
  assert.equal(roadLabel(["\u202e나쁜", " 좋은 ;  이름;셋 "]), "좋은 · 이름");
});

test("the nearest place on the road is the one announced", () => {
  const n = net([[{ id: "main", highway: "trunk", oneway: "yes" }, [[0, -200], [0, 100], [0, 300], [0, 800]]], [{ id: "x", highway: "primary" }, [[-90, 100], [0, 100], [90, 100]]],
    [{ id: "off", highway: "trunk_link", oneway: "yes" }, [[0, 300], [30, 400]]]]);
  assert.equal(go(n).notice(28).text, "교차로 100 m");
  assert.equal(go(n, 0, 120).notice(28).text, "오른쪽 진출로 180 m");
});

test("the simulated road has every kind of place, and its own road is never overhead", async () => {
  const { SimulationMap } = await import("../www/assets/simulation-map.js");
  const sim = new SimulationMap(() => 0, [5.85, -5.85]), guide = new RoadGuide(), seen = new Set();
  let over = false;
  for (let s = 0; s < 2200; s += 5) {
    const pose = sim.pose({ s, d: 0, vd: 0, v: 25 });
    guide.update(sim.map.net, pose.x, pose.y, pose.course, 1);
    assert.equal(guide.state?.unsure, false, String(s));
    seen.add(guide.notice(28)?.type);
    for (const way of sim.map.net.ways) if (way.deck && guide.mode(way) === "over") over = true;
  }
  assert.ok(over);
  for (const type of ["junction", "exit", "merge"]) assert.ok(seen.has(type), type);
});

test("split crossings join aligned streets only, excluding ramps and elevated roads",()=>{
  const street={highway:"primary",lanes:"2"};
  const pair=(tags,end)=>crossingAcross(net([[street,[[0,-20],[0,0]]],[tags,[[0,0],end]]]),"0,0",1);
  const line=pair(street,[0,90]);
  assert.ok(line && Math.abs(line[0][0]-line[1][0])>5 && line[0][1]===0);
  assert.equal(pair(street,[70,0]),null);
  for(const extra of [{bridge:"yes"},{lanes:"4"},{highway:"primary_link"}])
    assert.equal(pair({...street,...extra},[0,90]),null);
});
test("bridge descent ends at 45 metres even on an unevenly sampled ramp",()=>{
  const n=net([[{...main,id:"deck",bridge:"yes",layer:"1"},[[0,-60],[0,0]]],[main,[[0,0],[0,82]]]]);
  const tip=deckPath(n,by(n,"deck"),1).at(-1);
  assert.ok(Math.abs(tip[1]-45)<1e-6);
  assert.equal(tip[2],0);
});

test("parapets stay off uncertain decks and fade at a measured end", async()=>{
  const {ownSpan,parapet}=await import("../www/assets/road-levels.mjs");
  const n=net([[{...main,id:"over",bridge:"yes",layer:"1"},[[0,-40],[0,70]]]]);
  const state=go(n).state;
  assert.equal(ownSpan(state),70);
  assert.equal(ownSpan({...state,unsure:true}),0);
  assert.equal(parapet(70,10,.4),0);
  assert.equal(parapet(70,10,1),1);
  assert.equal(parapet(70,67,1),3/7);
  assert.equal(parapet(0,-8,1),0);
});

test("mapped piers attach only beneath one unambiguous deck",async()=>{
  const {assignPiers}=await import("../www/assets/road-levels.mjs");
  const d={kind:"deck",width:10,center:[0,0],radius:15,way:{scale:1,level:1},raise:1,rings:[[[-15,0,1],[15,0,1]]]};
  assignPiers([d,{...d,way:{scale:1,level:2}}],[[0,0]]);
  assert.equal(d.piers,undefined);
  assignPiers([d],[[0,0],[2,17]]);
  assert.deepEqual(d.piers,[[0,0]]);
  const geo=deckGeometry({Geometry,Attribute},d);
  const bare=deckGeometry({Geometry,Attribute},{...d,piers:[]});
  assert.equal(bare.attributes.position.count,32);
  assert.equal(geo.attributes.position.count-bare.attributes.position.count,48);
  const first=geo.attributes.position.array.slice(32*3,38*3);
  assert.ok(first[0]>first[6] && first[12]>first[6]);
  assert.equal(first[1],0);
  for(let i=4;i<first.length;i+=3) assert.ok(first[i]>first[i-3]);
  assert.equal(geo.attributes.beamSide.count,geo.attributes.position.count);
  assert.ok(geo.attributes.position.array.every(Number.isFinite));
});

test("a short mapped ramp tapers smoothly and reaches ground at a branch",()=>{
  const n=net([[{...main,id:"deck",bridge:"yes",layer:"1"},[[0,-60],[0,0]]],
    [{highway:"motorway_link",lanes:"1"},[[0,0],[0,21],[0,120]]],
    [{highway:"secondary"},[[0,21],[80,21]]]]);
  const p=deckPath(n,by(n,"deck"),1);
  assert.ok(p.length>=6);
  assert.ok(Math.abs(p.at(-1)[1]-21)<1e-6);
  assert.equal(p.at(-1)[2],0);
  assert.ok(p.at(-1)[3]<1);
  assert.ok(p.every((q,i)=>!i||q[2]<=p[i-1][2]));
});

test("an ambiguous bridge needs two clean nearby scans before showing again",()=>{
 const n=net([[main,[[0,-200],[0,800]]],[{...main,id:"b",bridge:"yes",layer:"1"},[[8,-200],[8,800]]]]);
 const g=go(n,5,0);
 assert.ok(g.state.unsure);
 assert.ok(g.update(n,15,0,0,1).unsure);
 assert.equal(g.update(n,15,1,0,1).unsure,false);
});

test("a corrected road match never flattens an unrelated crossing bridge",()=>{
  const n=net([[main,[[0,-120],[0,200]]],
    [{...main,id:"deck",bridge:"yes",layer:"1"},[[-80,60],[80,60]]]]);
  const g=go(n,-5,60,Math.PI/2);
  assert.equal(g.mode(by(n,"deck")),"flat");
  g.update(n,0,45,0,1);
  assert.equal(g.mode(by(n,"deck")),"over");
  g.update(n,-5,60,Math.PI/2,1);
  assert.equal(g.mode(by(n,"main")),null);
});

test("joined bridge stays level behind the car only while the road match is continuous",()=>{
  const n=net([[{...main,id:"deck",bridge:"yes",layer:"1"},[[0,-120],[0,0]]],
    [main,[[0,0],[0,200]]],[{...main,id:"cross"},[[-80,-60],[80,-60]]]]);
  const g=go(n,0,-40);
  g.update(n,0,30,0,1);
  assert.equal(g.mode(by(n,"deck")),"flat");
  assert.equal(g.update(n,300,300,0,1),null);
  g.update(n,-40,-60,Math.PI/2,1);
  assert.equal(g.mode(by(n,"deck")),"over");
});

test("a bend vertex on a curved deck uses the outgoing heading without snapping to the lower road",()=>{
  for(const reverse of [false,true]){
    const curve=[[-10,-17],[0,0],[0,40]];
    const n=net([[{...main,id:"curve",bridge:"yes",layer:"1",oneway:reverse?"-1":"yes"},reverse?curve.reverse():curve],
      [main,[[8,-120],[8,120]]]]);
    const g=go(n,0,0);
    assert.equal(g.state.level,1);
    assert.equal(g.state.unsure,true);
    assert.equal(g.mode(by(n,"curve")),null);
    assert.equal(g.match(n,-1,-2,0,1)[0].way.id,"curve");
    assert.equal(g.match(n,0,0,Math.PI,1).length,0);
    assert.equal(g.match(n,-9,-16,0,1).some(hit=>hit.way.id==="curve"),false);
  }
});

test("bridge soffit joints track curved metres and pier seams stay off the carriageway",()=>{
  const item={width:9,center:[0,0],raise:1,way:{scale:.8},rings:[[[0,0,1],[3,4,1],[3,14,1]]],piers:[[3,4]]};
  const g=deckGeometry({Geometry,Attribute},item),d=g.getAttribute("deckDetail"),p=g.getAttribute("position");
  assert.equal(d.count,p.count);
  for(let i=0;i<d.count;i++){
    assert.equal(d.getX(i),i<48?[0,4,12][Math.floor(i/16)]:p.getY(i));
    assert.equal(d.getY(i),i>=48?-1:i%16===0||i%16>=7?1:0);
  }
});

test("a tangent exit takes its side from the continuing curve, not the incoming heading",()=>{
 const fork=end=>net([[main,[[0,-30],[0,100],[-12,120],[-30,180]]],
   [{highway:"motorway_link",oneway:"yes"},[[0,100],[0,102],end]]]);
 const exits=end=>go(fork(end)).state.events.filter(e=>e.type==="exit");
 assert.equal(exits([-3,122])[0].side,"오른쪽");
 assert.equal(exits([-20,119])[0].side,"왼쪽");
 const flat=net([[main,[[0,-30],[0,100],[0,180]]],
   [{highway:"motorway_link",oneway:"yes"},[[0,100],[0,110],[0,140]]]]);
 assert.equal(go(flat).state.events.some(e=>e.type==="exit"),false);
});

test("signals on a parallel street do not mark the main junction",()=>{
 const n=net([[main,[[0,-50],[0,84],[0,100],[0,200]]],
   [{highway:"secondary"},[[-80,100],[0,100],[80,100]]],
   [{highway:"primary"},[[7,20],[7,92],[7,140]]]]);
 n.signals=[[7,92,"7,92"]];
 assert.equal(go(n).notice(14).text,"교차로 100 m");
 n.signals=[[0,84,"0,84"]];
 assert.equal(go(n).notice(14).text,"신호 교차로 100 m");
});

test("an ambiguous bridge transition cannot lend its sign to the street below",()=>{
 const build=deck=>net([[main,[[0,-50],[0,60]]],[{...main,...deck},[[0,60],[0,240]]]]);
 for(const deck of [{},{bridge:"yes",layer:"1"}]){
   const n=build(deck);
   n.signs.set("0,60",{traffic_sign:"KR:133"});
   assert.equal(go(n).state.events.some(e=>e.type==="panel"),!deck.bridge);
 }
});

test("an incoming ramp with a straight final segment retains the actual merge side",()=>{
 for(const side of [-1,1]){
   const n=net([[main,[[0,-50],[0,100],[0,240]]],
    [{highway:"motorway_link",oneway:"yes"},[[side*10,80],[0,99],[0,100]]]]);
   assert.equal(go(n).state.events.find(e=>e.type==="merge").side,side>0?"오른쪽":"왼쪽");
 }
});

test("sideways GPS error does not add travel to signs in either direction",()=>{
 for(const step of [1,-1]){
   const way=[[0,-100],[0,10],[0,120]];
   const n=net([[{highway:"primary",lanes:"4",oneway:step===1?"yes":"-1"},step===1?way:way.reverse()]]);
   n.signs.set("0,10",{traffic_sign:"KR:133"});
   for(const x of [0,4,-6]){
     const sign=go(n,x,7).state.events.find(e=>e.type==="panel");
     assert.ok(Math.abs(sign.distance-3)<.001);
   }
 }
});

test("a continuous road changes level at the shared endpoint in either direction",()=>{
 for(const reverse of [false,true]){
  const path=p=>reverse?p.reverse():p,oneway=reverse?"-1":"yes";
  const n=net([[{...main,oneway},path([[0,-100],[0,0]])],
    [{...main,id:"up",oneway,bridge:"yes",layer:"1"},path([[0,0],[0,120]])]]);
  const g=go(n,0,-5);
  assert.equal(g.state.level,0);
  for(const y of [0,1,4]){
    const s=g.update(n,0,y,0,1);
    assert.equal(s.level,1);
    assert.equal(s.unsure,false);
    assert.notEqual(g.mode(by(n,"up")),"over");
  }
 }
});

test("unequal survey spacing cannot rotate a crossing toward the longer arm",()=>{
 const at=(a,b)=>crossingAcross(net([[{highway:"secondary"},[a,[0,0],b]]]),"0,0",1);
 const l=at([-2,0],[80,16]),r=at([10,2],[-60,0]);
 assert.ok(Math.hypot(l[0][0]-r[1][0],l[0][1]-r[1][1])<1e-6);
 assert.equal(at([-2,0],[0,3]),null);
});
