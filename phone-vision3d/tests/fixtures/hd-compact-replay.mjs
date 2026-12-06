import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { compactDecoder } from "../../www/assets/compact-decoder.js";

const fixtures = new URL("./", import.meta.url);
export async function recordedFrames() {
  const data = gunzipSync(await readFile(new URL("hd-lane-synthetic.tmr.gz", fixtures)));
  const frames = [];
  for (let i = data.readUInt16LE(6); i < data.length;) {
    const ms = data.readUInt32LE(i), size = data.readUInt32LE(i + 5);
    for (const frame of compactDecoder.decodeFrames(data.subarray(i + 9, i + 9 + size))) frames.push({ t: ms / 1000, service: frame.service, decoded: frame.decoded });
    i += 9 + size;
  }
  return frames;
}

if (process.argv.includes("--ndjson")) {
  for (const frame of await recordedFrames()) process.stdout.write(JSON.stringify(frame) + "\n");
}
