// Run with the same Playwright and CHROMIUM setup as traffic-driving.cjs.
// All inputs are synthetic. External requests are blocked.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../www");
const origin = "http://appassets.androidplatform.net";
const policy = "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; frame-src 'none'; " +
  "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const types = {".html":"text/html;charset=utf-8", ".mjs":"text/javascript", ".js":"text/javascript",
  ".css":"text/css", ".woff2":"font/woff2", ".wasm":"application/wasm", ".glb":"model/gltf-binary"};

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  try {
    const page = await browser.newPage({viewport:{width:910,height:522}});
    const errors = [];
    let weights = 0;
    page.on("pageerror",e=>errors.push(String(e)));
    page.on("console",e=>{ if (e.text().startsWith("[render]")) errors.push(e.text()); });
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if (url.origin!==origin) return route.abort();
      if (url.pathname.startsWith("/__tm/")) return route.fulfill({body:"{}",contentType:"application/json"});
      const file = path.resolve(root,"."+url.pathname);
      if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) return route.abort();
      if (file.endsWith(".onnx")) weights++;
      return route.fulfill({path:file,headers:{"Content-Security-Policy":policy,"X-Content-Type-Options":"nosniff"},
        contentType:types[path.extname(file)] || "application/octet-stream"});
    });
    await page.goto(origin+"/index.html?src=sim&simStart=8&park=0&weather=0&scenery=off");
    await page.waitForFunction(()=>window.__cv?.vehicles.near.ready);
    assert.equal(weights,0);
    assert.equal(await page.locator('[data-vision-opt="off"]').getAttribute("aria-checked"),"true");
    await page.locator("#toastOk").evaluate(b=>b.click());
    await page.locator("#btnSettings").evaluate(b=>b.click());
    const open = name => page.locator('[data-settings-open="' + name + '"]').click();
    const mode = name => page.locator('[data-vision-opt="' + name + '"]');
    const prefs = () => page.evaluate(() => ["carrot.tm.types.v1","carrot.tm.private.v1"]
      .map(key => localStorage.getItem(key)));
    assert.equal(await page.locator("#settings-home [role=radiogroup]:visible").count(), 1);
    assert.equal(await page.locator("#offlinePrefetch").isChecked(), false);
    assert.deepEqual(await page.locator(".menu-link:visible").evaluateAll(links =>
      links.map(el => el.dataset.settingsOpen)), ["connection","traffic","display"]);
    await page.locator("#offlinePrefetch").check();
    assert.equal(await page.locator("#mapNetworkMode").inputValue(), "offline");
    assert.equal(await page.locator("#offlineAuto").isChecked(), true);
    await page.locator("#offlinePrefetch").uncheck();
    assert.equal(await page.locator("#offlinePrefetchStatus").textContent(), "");
    await mode("fine").click();
    assert.deepEqual(await prefs(), ["on","on"]);
    await mode("off").click();
    assert.deepEqual(await prefs(), ["off","on"]);
    await mode("basic").click();
    assert.deepEqual(await prefs(), ["on","off"]);
    await mode("off").click();
    await open("connection");
    await page.locator('[data-src-opt="replay"]').click();
    assert.ok(await page.locator("#srcReplay").isVisible());
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.settingsOpen), "connection");
    await open("display");
    assert.ok(await page.locator("#egoModels").isVisible());
    await page.locator('[data-theme-opt="light"]').click();
    await page.waitForFunction(()=>document.documentElement.dataset.theme==="light");
    await page.locator("#btnSettingsBack").click();
    await open("traffic");
    await page.locator('[data-noise-opt="high"]').click();
    assert.equal(await page.evaluate(() => window.__cvBack()), true);
    assert.equal(await page.locator("#summary-traffic").textContent(), "필터 강하게");
    await open("traffic");
    await page.locator('[data-noise-opt="normal"]').click();
    await page.locator("#trafficPlan summary").click();
    await page.waitForFunction(()=>/범위 안/.test(document.querySelector("#planCount").textContent));
    await page.locator('[data-plan-range="30"]').click();
    assert.equal(await page.locator('[data-plan-range="30"]').getAttribute("aria-pressed"),"true");
    await page.locator("#planFreeze").click();
    assert.equal(await page.locator("#planMode").textContent(),"고정됨");
    assert.equal(await page.evaluate(()=>window.__cvBack()),true);
    assert.equal(await page.locator("#trafficPlan").evaluate(el=>el.open),false);
    assert.ok(await page.locator("#settings-home").isVisible());
    await page.locator("#btnCloseSettings").click();
    assert.equal(await page.evaluate(()=>window.__cvBack()),false);
    assert.equal(await page.locator("#planFreeze").getAttribute("aria-pressed"),"false");
    assert.equal(await page.locator("#planCount").textContent(),"");
    assert.equal(weights,0);
    const count = await page.evaluate(async()=>{
      const worker = new Worker("/assets/vehicle-worker.mjs",{type:"module"});
      try {
        return await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error("model load timeout")),60000);
          worker.onerror=e=>reject(Error(e.message));
          worker.onmessage=({data})=>{
            if (data.ready) {
              const pixels=new Uint8ClampedArray(526*330*4);
              worker.postMessage({pixels,width:526,height:330},[pixels.buffer]);
            } else {
              clearTimeout(timer);
              if (data.failed) reject(Error("inference failed"));
              else resolve(data.boxes.length);
            }
          };
          worker.postMessage({init:true});
        });
      } finally { worker.terminate(); }
    });
    assert.equal(count,0);
    assert.equal(weights,2);
    await page.evaluate(()=>{
      const kinds=["bus","truck","van","suv","heavy","bike"];
      window.__cv.tracker.sample=()=>kinds.map((vehicleType,i)=>({
        vehicleType,xf:[21,13,13,31,38,14][i],yl:[0,3.5,-3.5,3.5,-3.5,0][i],
        opacity:1,vAbs:10,vyl:0,leadBlend:i===0?1:0,id:"typed"+i,lead:i===0?1:0
      }));
    });
    await page.waitForFunction(()=>document.querySelector("#leadTag").textContent==="버스 · 21.0 m");
    assert.deepEqual(await page.evaluate(()=>Array.from(window.__cv.vehicles.typed.values(),i=>i.count)),[1,1,1,1,1,1]);
    await page.evaluate(()=>{ window.__cv.tracker.sample=()=>[]; });
    await page.waitForFunction(()=>[...window.__cv.vehicles.typed.values()].every(i=>i.count===0));
    assert.deepEqual(errors,[]);
    console.log("Lazy loading, offline WASM, empty scene, typed batches and expiry passed.");
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
