// Run with the same Playwright and CHROMIUM setup as traffic-driving.cjs.
// All inputs are synthetic. External requests are blocked.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");

const packaged = process.env.RELEASE_WWW || process.env.TRIAL_WWW;
const root = path.resolve(packaged || path.resolve(__dirname, "../www"));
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
    const errors = [], glbs=[];
    await page.addInitScript(()=>{
      localStorage.setItem("carrot-vision3d.settings.v1",JSON.stringify({
        egoModel:"ioniq5",egoColor:"blue",egoColors:{"santafe-tm-2021":"silver"}
      }));
    });
    let weights = 0;
    page.on("pageerror",e=>errors.push(String(e)));
    page.on("console",e=>{ if (e.type()==="error" || e.text().startsWith("[render]")) errors.push(e.text()); });
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if (url.origin!==origin) return route.abort();
      if (url.pathname.startsWith("/__tm/")) return route.fulfill({body:"{}",contentType:"application/json"});
      const file = path.resolve(root,"."+url.pathname);
      if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) return route.abort();
      if (file.endsWith(".onnx")) weights++;
      if (file.endsWith(".glb")) glbs.push(path.basename(file));
      return route.fulfill({path:file,headers:{"Content-Security-Policy":policy,"X-Content-Type-Options":"nosniff"},
        contentType:types[path.extname(file)] || "application/octet-stream"});
    });
    await page.goto(origin+"/index.html?src=sim&simStart=8&park=0&weather=0&scenery=off&ego=ev6");
    await page.waitForFunction(()=>window.__cv?.vehicles.far.ready && window.__cv?.ego.wheels?.sites?.length===4);
    assert.deepEqual(await page.evaluate(()=>{
      const cv=window.__cv;
      const car=cv.ego;
      const angle=car.wheels.angle;
      car.update({vEgo:4,brakeLights:true},.12,200,{left:true,right:false});
      const on=car.materials.Taillight.emissiveIntensity;
      const left=car.blinkers.left.visible && !car.blinkers.right.visible;
      car.update({vEgo:4,brakeLights:false},.12,320,{left:false,right:true});
      const right=car.blinkers.right.visible && !car.blinkers.left.visible;
      car.update({vEgo:0,brakeLights:false},.12,440,{});
      return [cv.settings.egoModel,cv.settings.egoColor,car.dims.length,
        car.wheels.angle!==angle,left,right,on>car.materials.Taillight.emissiveIntensity,
        !car.blinkers.left.visible && !car.blinkers.right.visible,
        cv.vehicles.near.length!==car.dims.length && cv.vehicles.far.length!==car.dims.length];
    }),["santafe-tm-2021","silver",4.785,true,true,true,true,true,true]);
    assert.equal(await page.evaluate(()=>!!__cv.ego.exterior),!!packaged);
    if(packaged){
      const report=await page.evaluate(()=>{
        const {ego}=__cv;
        const w=ego.wheels;
        ego.update({vEgo:0,steerDeg:140},.1,500,null,14);
        const yaw=w.brakes.map(b=>b.rotation.y);
        const axes=w.sites.map((site,i)=>{
          const m=w.meshes[0].instanceMatrix.array.subarray(i*16,i*16+16);
          return Math.abs(Math.atan2(-m[2]*-site.side,m[0]*-site.side)-yaw[i])<1e-5;
        });
        const angle=w.angle;
        ego.update({vEgo:5,steerDeg:140},.1,600,{left:true},14);
        return {axes,front:yaw[0]>0 && yaw[0]===yaw[1],back:yaw.slice(2),
          roll:w.angle!==angle && w.brakes.every((b,i)=>b.rotation.x===0 && b.rotation.y===yaw[i]),
          indicators:["left","right"].every((side,i)=>{
            const geo=ego.blinkers[side].geometry, p=geo.attributes.position;
            return geo.index.count>0 && geo.index.array.every(idx=>(i?1:-1)*p.getX(idx)>.3);
          })};
      });
      assert.deepEqual(report,{axes:[true,true,true,true],front:true,back:[0,0],roll:true,indicators:true});
    }
    await page.waitForFunction(()=>__cv.vehicles.typed.has('suv'),null,{timeout:10000});
    assert.equal(weights,0);
    // Recognition is on by itself, with the finer model, whatever was saved before.
    assert.equal(await page.locator('[data-vision-opt="fine"]').getAttribute("aria-checked"),"true");
    // Outside development the old controls are out of reach and the panel holds a few things.
    assert.equal(await page.locator("#btnSettings").isVisible(), false);
    await page.evaluate(() => window.__cv.panel.open());
    assert.equal(await page.locator("#phonePanel .panel-row").count(), 7);
    await page.locator("#offlinePrefetch").uncheck();
    assert.equal(await page.locator("#offlinePrefetchStatus").textContent(), "");
    await page.locator("#offlinePrefetch").check();
    assert.equal(await page.evaluate(() => window.__cvBack()), true);
    assert.equal(await page.locator("#phonePanel").isVisible(), false);
    await page.locator("#btnSettings").evaluate(b=>b.click());
    const open = name => page.locator('[data-settings-open="' + name + '"]').click();
    const mode = name => page.locator('[data-vision-opt="' + name + '"]');
    const chosen = () => page.evaluate(() => [window.__cv.camera.enabled, window.__cv.camera.personal]);
    assert.deepEqual(await page.locator("#settings-home [role=radiogroup]:visible").evaluateAll(e => e.map(x => x.id)), ["egoSwatches"]);
    // The map is on without touching anything; the rest is folded away.
    assert.equal(await page.locator("#offlinePrefetch").isChecked(), true);
    const links = () => page.locator(".menu-link:visible").evaluateAll(list => list.map(el => el.dataset.settingsOpen));
    assert.deepEqual(await links(), ["connection"]);
    const unfold = () => page.locator("#allSettings").evaluate(e => { e.open = true; });
    await unfold();
    assert.deepEqual(await links(), ["connection","traffic","display"]);
    assert.equal(await page.locator("#mapNetworkMode").inputValue(), "offline");
    assert.equal(await page.locator("#offlineAuto").isChecked(), true);
    await mode("off").click();
    assert.deepEqual(await chosen(), [false,true]);
    await mode("basic").click();
    assert.deepEqual(await chosen(), [true,false]);
    await mode("off").click();
    await open("connection");
    await page.locator('[data-src-opt="replay"]').click();
    assert.ok(await page.locator("#srcReplay").isVisible());
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.settingsOpen), "connection");
    await unfold();
    await open("display");
    assert.equal(await page.locator("#egoModels,[data-ego-model]").count(),0);
    assert.equal(await page.locator("#summary-display").textContent(),"싼타페 TM");
    await page.locator("#vehiclePreview summary").click();
    const preview=page.locator('#vehiclePreview canvas[data-ready=true]');
    await preview.waitFor({state:"visible"});
    assert.equal(await preview.getAttribute("data-model"),"santafe-tm-2021");
    assert.equal(await page.locator("#santaFeCredit").isVisible(),!!packaged);
    const front=await preview.screenshot();
    await page.locator('[data-vehicle-view="rear"]').click();
    assert.notDeepEqual(await preview.screenshot(),front);
    await page.locator('[data-ego="white"]').evaluate(b=>b.click());
    assert.equal(await page.evaluate(()=>__cv.ego.materials.Body.color.getHexString()),"f2f4f6");
    assert.equal(glbs.filter(name=>name==="santafe-tm-2021.glb").length,1);
    assert.ok(!glbs.some(name=>name.startsWith("ego")));
    await page.locator("#vehiclePreview summary").click();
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
    // A sparse frame after a full batch must only upload its visible prefix.
    assert.ok(await page.evaluate(()=>{
      const {vehicles}=window.__cv, bus=vehicles.typeBatch("bus").batch;
      const shadow=bus.meshes.find(m=>m.userData.part==="Shadow");
      const matrix=shadow.instanceMatrix;
      bus.commit(4);
      bus.commit(1);
      const version=matrix.version;
      bus.commit(0);
      return shadow.geometry.parameters.width>3 && shadow.count===0 &&
        version===matrix.version && matrix.updateRanges.length===1 &&
        matrix.updateRanges[0].start===0 && matrix.updateRanges[0].count===16;
    }));
    await page.evaluate(()=>{
      const kinds=["bus","truck","van","suv","heavy","bike","car"];
      window.__cv.tracker.sample=()=>kinds.map((vehicleType,i)=>({
        vehicleType,xf:[21,13,13,31,38,14,8][i],yl:[0,3.5,-3.5,3.5,-3.5,0,7][i],
        opacity:1,vAbs:10,vyl:0,leadBlend:i===0?1:0,id:"typed"+i,lead:i===0?1:0
      }));
    });
    await page.waitForFunction(()=>document.querySelector("#leadTag").getAttribute("aria-label") === "앞차 버스 · 21.0 m");
    assert.deepEqual(await page.evaluate(()=>Array.from(window.__cv.vehicles.typed.values(),i=>i.count)),[1,1,1,1,1,1]);
    assert.ok(await page.evaluate(()=>{
      const {vehicles,ego}=window.__cv;
      const own=new Set(ego.group.children.map(m=>m.geometry));
      const traffic=[vehicles.near,vehicles.far,...Array.from(vehicles.typed.values(),v=>v.batch)];
      const shared=parts=>parts.every(m=>m.instanceMatrix===parts[0].instanceMatrix &&
        m.geometry.attributes.instanceOpacity===parts[0].geometry.attributes.instanceOpacity);
      // The independent upper deck and motorway can enter the near batch
      // while the synthetic radar fixture is active on slower machines.
      const extras=[...vehicles.isFar].filter(([id,far])=>!far && /^(upper|coast)\d+$/.test(id)).length;
      const owners=traffic.flatMap(b=>[b.meshes[0],b.wheelMeshes[0]]).filter(Boolean);
      return new Set(owners.map(m=>m.instanceMatrix)).size===owners.length &&
        traffic.every(b=>shared(b.meshes)&&shared(b.wheelMeshes)) &&
        vehicles.isFar.get("typed6")===false &&
          vehicles.near.meshes.some(m=>m.userData.part==="Body" && m.count===1+extras)
        && traffic.every(batch=>batch.ready && batch.length!==ego.dims.length &&
          [...batch.meshes,...batch.wheelMeshes].every(m=>!own.has(m.geometry)))
        && vehicles.materials.Body!==ego.materials.Body;
    }));
    await page.evaluate(()=>{ window.__cv.tracker.sample=()=>[]; });
    await page.waitForFunction(()=>[...window.__cv.vehicles.typed.values()].every(i=>i.count===0));
    assert.deepEqual(errors,[]);
    console.log("Santa Fe ego, preview, lights, settings migration, WASM, mixed traffic and expiry passed.");
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
