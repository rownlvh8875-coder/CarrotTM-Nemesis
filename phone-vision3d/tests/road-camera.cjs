// The road camera channel through the browser's own video decoder.
//   NODE_PATH=<playwright> CHROMIUM=<browser with H.264> node tests/road-camera.cjs
// The pictures are encoded here. No comma, phone or recording is needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(process.env.RELEASE_WWW || path.join(__dirname, "../www"));

// Grey level = picture number, so that a decoded picture tells which one it is.
async function encode(count) {
  const out = [], canvas = new OffscreenCanvas(640, 400), ctx = canvas.getContext("2d");
  const encoder = new VideoEncoder({ error: e => { throw e; }, output: chunk => {
    const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
    out.push({ key: chunk.type === "key", data: btoa(String.fromCharCode(...data)) });
  } });
  encoder.configure({ codec: "avc1.42002a", width: 640, height: 400, bitrate: 1e6, framerate: 20,
    latencyMode: "realtime", avc: { format: "annexb" } });
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = `rgb(${i * 2},${i * 2},${i * 2})`;
    ctx.fillRect(0, 0, 640, 400);
    const frame = new VideoFrame(canvas, { timestamp: i * 50000 });
    encoder.encode(frame, { keyFrame: i % 20 === 0 });
    frame.close();
  }
  await encoder.flush();
  return out;
}

async function play(pictures) {
  const { RoadCamera } = await import("/assets/road-camera.mjs");
  const b64 = s => btoa(String.fromCharCode(...s));
  const wrap = (p, i) => {
    const head = new TextEncoder().encode(JSON.stringify({ camera: "road", frameId: i, width: 640, height: 400,
      keyFrame: p.key, timestampEof: 9e12 + i * 5e7 }));
    const body = Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), all = new Uint8Array(4 + head.length + body.length);
    new DataView(all.buffer).setUint32(0, head.length); all.set(head, 4); all.set(body, 4 + head.length);
    return b64(all);
  };
  const sent = [], closed = [];
  let id = "";
  window.CarrotNative = {
    cameraOpen(name) { id = name; return true; },
    stateClose(name) { closed.push(name); },
  };
  const video = document.createElement("video"); video.muted = true;
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 4;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const camera = new RoadCamera(), seen = [];
  let lost = 0;
  const shown = (now, meta) => {
    ctx.drawImage(video, 0, 0, 4, 4);
    const number = Math.round(ctx.getImageData(1, 1, 1, 1).data[0] / 2);
    seen.push({ number, taken: camera.takenAt(meta.mediaTime), at: performance.now() });
    video.requestVideoFrameCallback(shown);
  };
  video.requestVideoFrameCallback(shown);
  await camera.connect("192.168.43.7", video, () => lost++);
  window.__cvState(id, [["open"], ["text", btoa('{"type":"hello","camera":"road"}')]]);
  const began = performance.now();
  for (let i = 5; i < pictures.length; i++) {
    // Joins in the middle; loses pictures 50 to 54.
    await new Promise(r => setTimeout(r, Math.max(0, began + (i - 5) * 50 - performance.now())));
    sent[i] = performance.now();
    if (i === 50) window.__cvState(id, [["gap"]]);
    if (i < 50 || i > 54) window.__cvState(id, [["frame", wrap(pictures[i], i)]]);
  }
  await new Promise(r => setTimeout(r, 300));
  const streaming = lost;
  window.__cvState(id, [["close", "closed"]]);
  return { secure: isSecureContext, page: location.href, streaming, lost, closed, seen: seen.map(s => ({ n: s.number,
    delay: s.at - sent[s.number], error: s.taken - sent[s.number] })) };
}

(async () => {
  const blank = http.createServer((q, s) => s.writeHead(200, { "content-type": "text/html" }).end("<title>x</title>"));
  await new Promise(r => blank.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const maker = await browser.newPage();
    await maker.goto(`http://127.0.0.1:${blank.address().port}/`);
    const pictures = await maker.evaluate(encode, 110);
    assert.equal(pictures.length, 110);
    // The packaged page has an http address, without WebCodecs. MediaSource must be enough.
    const page = await browser.newPage();
    await page.route("**/*", route => {
      const file = path.join(root, new URL(route.request().url()).pathname);
      return file.endsWith(".mjs") ? route.fulfill({ path: file, contentType: "text/javascript" })
        : route.fulfill({ body: "<title>x</title>", contentType: "text/html" });
    });
    await page.goto("http://appassets.androidplatform.net/index.html");
    const result = await page.evaluate(play, pictures);
    const numbers = result.seen.map(s => s.n), delays = result.seen.map(s => s.delay).sort((a, b) => a - b);
    assert.equal(result.secure, false, result.page);
    assert.equal(result.streaming, 0);
    assert.equal(result.lost, 1, "the end of the channel is reported once");
    assert.ok(numbers[0] >= 19 && numbers[0] <= 24, "starts at the first key picture: " + numbers[0]);
    assert.ok(!numbers.some(n => n > 49 && n < 59), "nothing undecodable after the gap");
    assert.ok(numbers.filter(n => n >= 60).length >= 40, "goes on at the next key picture");
    const middle = delays[delays.length >> 1], late = delays[Math.floor(delays.length * .95)];
    assert.ok(late < 300, "late pictures " + late);
    assert.ok(result.seen.every(s => Math.abs(s.error) < 45), "dated wrongly");
    console.log(`Road camera: ${numbers.length} pictures shown, ${Math.round(middle)} ms typical, ${Math.round(late)} ms late, gap recovered.`);
  } finally { await browser.close(); blank.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
