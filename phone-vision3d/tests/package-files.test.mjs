import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const assets = new URL("../www/assets/", import.meta.url);

test("every font in the style sheet is packed and none is packed without use", () => {
  const css = readFileSync(new URL("index-Bfu-nx40.css", assets), "utf8");
  const named = new Set([...css.matchAll(/url\(\.\/([^)]+\.woff2)\)/g)].map(m => m[1]));
  const packed = readdirSync(assets).filter(name => name.endsWith(".woff2"));
  assert.deepEqual([...named].filter(name => !existsSync(new URL(name, assets))), []);
  assert.deepEqual(packed.filter(name => !named.has(name)), []);
});

test("every syllable of the common Korean set has a packed font", () => {
  const css = readFileSync(new URL("index-Bfu-nx40.css", assets), "utf8");
  const ranges = [...css.matchAll(/@font-face\{([^}]*Noto Sans KR[^}]*)\}/g)]
    .flatMap(m => m[1].match(/unicode-range:([^;}]+)/i)[1].split(","))
    .map(r => r.trim().replace(/^u\+/i, "").split("-"))
    .map(([a, b]) => [parseInt(a.replaceAll("?", "0"), 16), parseInt((b ?? a).replaceAll("?", "F"), 16)]);
  const decoder = new TextDecoder("euc-kr"), missing = [];
  for (let lead = 0xb0; lead <= 0xc8; lead++) for (let trail = 0xa1; trail <= 0xfe; trail++) {
    const char = decoder.decode(Uint8Array.of(lead, trail)), code = char.codePointAt(0);
    if (!ranges.some(([a, b]) => code >= a && code <= b)) missing.push(char);
  }
  assert.deepEqual(missing, []);
});
