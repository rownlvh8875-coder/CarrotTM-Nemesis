import test from "node:test";
import assert from "node:assert/strict";
import { themes, leadSpot, pathBand } from "../www/assets/fsd-look.mjs";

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
