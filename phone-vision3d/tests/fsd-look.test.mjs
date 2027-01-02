import test from "node:test";
import assert from "node:assert/strict";
import { themes, leadSpot, pathBand, chevrons, chevronSpots, hillHeight } from "../www/assets/fsd-look.mjs";

const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
};

test("day and night define the same colours", () => {
  assert.deepEqual(Object.keys(themes.dark).sort(), Object.keys(themes.light).sort());
});

test("lane lines and the car ahead stand out from the road in both themes", () => {
  assert.ok(contrast(themes.light.lane, themes.light.road) >= 2);
  assert.ok(contrast(themes.dark.lane, themes.dark.road) >= 8);
  for (const theme of Object.values(themes)) assert.ok(contrast(theme.leadBody, theme.road) >= 1.4);
});

test("speed text stays readable on the sky and the ground", () => {
  for (const theme of Object.values(themes))
    for (const back of [theme.sky, theme.skyTop, theme.ground]) assert.ok(contrast(theme.text, back) >= 7);
});

test("the path is one symmetrical band that fades at its sides", () => {
  assert.deepEqual(pathBand.map(([x]) => x), pathBand.map(([x]) => -x).reverse());
  assert.equal(pathBand[0][1], 0);
  assert.equal(pathBand.at(-1)[1], 0);
});

const box = { width: 70, height: 30, viewWidth: 412, egoTop: 560 };

test("the distance sits right below the car ahead", () => {
  assert.deepEqual(leadSpot({ ...box, x: 206, y: 400 }), { x: 171, y: 406 });
});

test("a very close car never pushes the distance onto the own car", () => {
  assert.equal(leadSpot({ ...box, x: 206, y: 552 }).y, 560 - 30 - 4);
});

test("the distance stays inside the window", () => {
  assert.equal(leadSpot({ ...box, x: 5, y: 400 }).x, 8);
  assert.equal(leadSpot({ ...box, x: 409, y: 400 }).x, 412 - 70 - 8);
});

test("path arrows stay between the car and the end of the path", () => {
  for (const end of [6, 20, 60, 110]) for (let phase = 0; phase < 40; phase += .7)
    for (const { x, alpha } of chevronSpots(phase, end)) {
      assert.ok(alpha >= 0 && alpha <= 1);
      if (alpha > 0) assert.ok(x > 0 && x + chevrons.length < end);
    }
});

test("path arrows appear and disappear without a jump", () => {
  const strength = phase => chevronSpots(phase, 200).reduce((sum, spot) => sum + spot.alpha, 0);
  for (let phase = 0; phase < 26; phase += .1) assert.ok(Math.abs(strength(phase + .1) - strength(phase)) < .15);
});

test("the hills close the circle", () => {
  assert.ok(Math.abs(hillHeight(0) - hillHeight(Math.PI * 2)) < 1e-6);
});

test("moving distance readout lands on a physical pixel",()=>{
  for(const dpr of [1,1.25,2,3]){
    const p=leadSpot({...box,x:205.31,y:400.76,dpr});
    assert.ok(Number.isInteger(p.x*dpr) && Number.isInteger(p.y*dpr));
  }
});

import {gradeCue} from "../www/assets/fsd-look.mjs";
test("slope shading requires two coherent tangents and rejects pitch alone",()=>{
 const line=d=>({x:[6,14,22,30,38],z:[2,1.9,1.8,1.7,1.6-d]});
 const cue=(l,r,p=.9)=>gradeCue({laneLineProbs:[0,p,p],laneLines:[null,line(l),line(r)]});
 assert.ok(Math.abs(cue(0,0))<1e-6);
 assert.ok(cue(.4,.4)>0 && cue(-.4,-.4)<0);
 assert.equal(cue(.5,-.5),0);
 assert.equal(cue(.5,.5,.25),0);
 assert.equal(gradeCue(null),0);
});

test("a crowded lead label clears the roof, stays steady over bumps and releases in open space",()=>{
 const lead={...box,x:206,roof:462};
 const close=leadSpot({...lead,y:552});
 assert.equal(close.y+box.height,457);
 assert.ok(close.above);
 assert.ok(leadSpot({...lead,y:518,wasAbove:true}).above);
 assert.equal(leadSpot({...lead,y:518}).y,524);
 assert.equal(leadSpot({...lead,y:500,wasAbove:true}).y,506);
 assert.equal(leadSpot({...lead,y:552,roof:null}).y,526);
});
