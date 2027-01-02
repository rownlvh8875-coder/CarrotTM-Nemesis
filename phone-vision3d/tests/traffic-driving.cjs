// Run with Playwright and CHROMIUM set to a local Chromium executable.
// The page and replay both come from local files. No vehicle or network is needed.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(process.env.RELEASE_WWW || path.resolve(__dirname, "../www"));
const origin = "http://127.0.0.1:8176";
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css",
  ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2" };

function recording() {
  const rows = [];
  for (let i = 0; i < 240; i++) {
    const t = i / 20;
    const radar = t >= 4;
    const leadOne = { dRel: 22, yRel: 0.1, vRel: 0, vLead: 0, status: t < 8,
      radar, radarTrackId: radar ? 12 : -1, modelProb: radar ? 0.95 : 0.42 };
    rows.push({ t, service: "carState", decoded: { gearShifter: "drive", vEgo: 0 } });
    rows.push({ t, service: "radarState", decoded: { leadOne } });
  }
  return rows.map(row => JSON.stringify(row)).join("\n");
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 860, height: 504 } });
    const errors = [];
    page.on("pageerror", error => errors.push(String(error)));
    page.on("console", message => {
      if (message.text().startsWith("[render]")) errors.push(message.text());
    });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/traffic.ndjson") {
        return route.fulfill({ contentType: "application/x-ndjson", body: recording() });
      }
      const file = path.resolve(root, "." + url.pathname);
      if (!file.startsWith(root + path.sep)) return route.abort();
      return route.fulfill({ path: file, contentType: types[path.extname(file)] });
    });
    await page.goto(origin + "/index.html?src=replay&file=/traffic.ndjson&park=0&weather=0&scenery=off");
    const tag = page.locator("#leadTag");
    await page.waitForFunction(() => window.__cv?.vehicles.lead?.rangeOnly && !document.querySelector("#leadTag").hidden);
    assert.equal(await tag.getAttribute("aria-label"), "앞차 추정 22.0 m");
    const id = await page.evaluate(() => window.__cv.vehicles.lead.id);
    await page.waitForFunction(() => window.__cv.vehicles.lead?.source === "fusion");
    assert.equal(await page.evaluate(() => window.__cv.vehicles.lead.id), id);
    assert.equal(await tag.getAttribute("aria-label"), "앞차 22.0 m");
    await page.waitForFunction(() => window.__cv.source.position > 8.8 && window.__cv.tracker.stats.total === 0);
    assert.equal(await tag.isHidden(), true);
    // Freeze the first output frame of a closer confirmed handoff so
    // software rendering speed cannot hide an opacity regression.
    await page.evaluate(async () => {
      const {TrafficTracker} = await import("/assets/traffic-tracker.mjs");
      const tracker = new TrafficTracker();
      function frame(t, id, xf) {
        tracker.ingest([{id, xf, yl:0, lead:1, radar:true, vision:true,
          vRel:0, source:"fusion"}], t, 10);
        return tracker.sample(t);
      }
      for (let t=0; t<=800; t+=50) frame(t,"far",40);
      const first = frame(850,"near",18);
      window.__cv.tracker.sample = () => first;
    });
    await page.waitForFunction(() => document.querySelector("#leadTag").getAttribute("aria-label") === "앞차 18.0 m");
    assert.equal(await tag.evaluate(e => Number(e.style.opacity)), .7);
    assert.equal(await page.evaluate(() => window.__cv.vehicles.lead.bodyBlend), .12);
    // A tag in the old screen position would incorrectly label scenery
    // when a manual orbit moves the actual car behind the camera.
    const orbit=await page.evaluate(async()=>{
      const {world}=window.__cv, tag=document.querySelector("#leadTag");
      const camera=world.driveOrbit, old=camera.yaw, until=camera.manualUntil;
      camera.manualUntil=performance.now()+5000;
      const visible=[];
      try {
        for(const yaw of [90,180,0]){
          camera.yaw=yaw;
          const frame=world.info.frame;
          while(world.info.frame<frame+3)await new Promise(requestAnimationFrame);
          visible.push(!tag.hidden);
        }
      }finally{camera.yaw=old;camera.manualUntil=until}
      return visible;
    });
    assert.deepEqual(orbit,[false,false,true]);
    // A short dip on a confirmed stopped lead may fade the mesh. It must
    // not turn a numeric estimate into a confirmed range or hide the text.
    await page.evaluate(async () => {
      const {TrafficTracker}=await import("/assets/traffic-tracker.mjs");
      const tr=new TrafficTracker();
      function optical(t,prob) {
        tr.ingest([{id:null,lead:1,xf:8,yl:0,vRel:0,vLead:0,radar:false,
          vision:true,prob,source:"vision"}],t,0);
        return tr.sample(t);
      }
      for(let t=0;t<=1000;t+=50)optical(t,.9);
      optical(1250,.58);
      const fading=optical(1350,.58);
      window.__cv.tracker.sample=()=>fading;
    });
    await page.waitForFunction(()=>document.querySelector("#leadTag").getAttribute("aria-label") === "앞차 추정 8.0 m");
    assert.equal(await tag.evaluate(e=>Number(e.style.opacity)),1);
    const view=await page.evaluate(()=>{
      const v=window.__cv.vehicles;
      const mesh=v.near.meshes.find(m=>m.userData.part==="Body");
      return [mesh.count,mesh.geometry.attributes.instanceOpacity.array[0]];
    });
    assert.equal(view[0],1);
    assert.ok(view[1]>.35 && view[1]<1);
    // The held estimate widens near the right edge. Exercise the real
    // no-lead path (placeLeadTag(null) has no current opacity argument).
    const held=await page.evaluate(async()=>{
      const {world,tracker}=window.__cv, tag=document.querySelector("#leadTag");
      const project=world.project,bus=window.__cv.bus,age=bus.age;
      bus.age=function(k,t){return k==="modelV2"?0:age.call(this,k,t)};
      const frame=()=>new Promise(requestAnimationFrame);
      world.project=function(point,out){
        return point.z < -5 ? {x:innerWidth-1,y:200} : project.call(this,point,out);
      };
      for(let i=0;i<4;i++)await frame();
      const visibleSample=tracker.sample;
      tracker.sample=()=>[];
      const start=performance.now(), samples=[];
      while(performance.now()-start<650){
        await frame();
        if(tag.hidden)break;
        if(tag.textContent.includes("이전 추정"))
          samples.push([Number(tag.style.opacity),tag.getBoundingClientRect().right-innerWidth]);
      }
      const hidden=tag.hidden;
      world.project=project;
      tracker.sample=visibleSample;
      const camera=world.driveOrbit, yaw=camera.yaw, until=camera.manualUntil;
      camera.manualUntil=performance.now()+2000;
      for(let i=0;i<4;i++)await frame();
      const seen=!tag.hidden;
      tracker.sample=()=>[];
      while(!tag.hidden && !tag.textContent.includes("이전 추정"))await frame();
      const heldBeforeTurn=!tag.hidden;
      const rendered=world.info.frame;
      camera.yaw=180;
      while(world.info.frame<rendered+2)await frame();
      const turnedHidden=tag.hidden;
      camera.yaw=yaw;camera.manualUntil=until;bus.age=age;
      return {samples,hidden,seen,heldBeforeTurn,turnedHidden};
    });
    assert.ok(held.hidden,JSON.stringify(held.samples.slice(-2)));
    assert.ok(held.seen && held.heldBeforeTurn);
    assert.ok(held.turnedHidden,"held estimate must not stick to the screen on a rear view");
    assert.ok(held.samples.length>0 && held.samples.every(([a])=>a<=.75));
    assert.ok(held.samples.slice(1).every(([,overflow])=>overflow<=0));
    // Exercise the actual 3D mesh and label after a close passenger
    // van crosses the compact-size boundary at a 2 Hz camera cadence.
    await page.evaluate(async () => {
      const {CameraFusion}=await import("/assets/camera-fusion.mjs");
      const fusion=new CameraFusion();
      const c={id:"close",lead:1,xf:4.2,yl:0,opacity:1,leadBlend:1,vAbs:0,vyl:0};
      const scale=.77*526/(c.xf+1.5);
      for (const [i,w] of [2.12,2.08,2.04,1.98,1.96,1.97].entries()) {
        const at=500*i,b=330*.445+1.4*scale;
        const box={id:2,x:268-w*scale/2,r:268+w*scale/2,y:b-1.73*scale,b,
          type:"van",score:.78,appearance:[.1,.08,.80,.02],bodyReview:[.08,.07,.85],
          rear:{scores:[.09,.01,.89,.01],lowLight:true}};
        fusion.observe([c],[box],526,330,at,at+390);
        fusion.apply([c],at+390);
      }
      window.__cv.tracker.sample=()=>[{...c}];
    });
    await page.waitForFunction(()=>window.__cv.vehicles.typed.get("van")?.count===1);
    assert.match(await tag.getAttribute("aria-label"),/승합 추정.*4\.2 m/);
    assert.equal(await page.evaluate(()=>window.__cv.vehicles.typed.get("suv")?.count || 0),0);
    // The simulation in the left lane: posts beside the road are never cars, also not for a moment.
    // The first left-lane run is after the rotary. At 71.5 s the new
    // course is between two turns and distance along the road is not x.
    await page.goto(origin + "/index.html?src=sim&simStart=205&weather=0");
    await page.waitForFunction(() => window.__cv?.source?.time > 205);
    await page.evaluate(()=>{
      const sim=__cv.source;
      while(sim.ego.s<3760 && sim.time<320)sim.step(.01);
      sim.wall=performance.now();
    });
    await page.waitForFunction(()=>__cv.source.ego.s>3780);
    assert.ok(await page.evaluate(()=>__cv.source.ego.d>3.4));
    const roadside = await page.evaluate(async () => {
      const { tracker, source } = window.__cv, real = tracker.sample, seen = new Set(); let pictures = 0, posts = 0;
      tracker.sample = function (...args) {
        const cars = real.apply(this, args); pictures++;
        posts += source.radarTargets(false).filter(t => !t.moving && Math.abs(t.yl - source.toEgo(source.ego.s + t.xf, 0).yl) > 6).length;
        for (const car of cars) if (!car.marker && Math.abs(car.yl - source.toEgo(source.ego.s + Math.max(0, car.xf), 0).yl) > 5.9) seen.add(car.sensorId);
        return cars;
      };
      await new Promise(done => setTimeout(done, 5000));
      return { pictures, posts, seen: [...seen] };
    });
    assert.ok(roadside.pictures > 30 && roadside.posts > 30, JSON.stringify(roadside));
    assert.deepEqual(roadside.seen, []);
    // In a turn, compare against actual post IDs, not a straight-line
    // approximation of the centre of the road.
    await page.goto(origin + "/index.html?src=sim&simStart=71.5&weather=0");
    await page.waitForFunction(() => window.__cv?.source?.time > 71.5);
    const corner=await page.evaluate(async()=>{
      const {source,tracker}=__cv, sample=tracker.sample;
      const posts=new Set(), cars=new Set();let frames=0;
      tracker.sample=function(...args){
        frames++;
        for(const t of source.radarTargets(false))if(!t.moving)posts.add("r"+t.trackId);
        const current=sample.apply(this,args);
        for(const c of current)if(!c.marker)cars.add(c.sensorId);
        return current;
      };
      await new Promise(resolve=>setTimeout(resolve,5000));
      return {frames,posts:posts.size,cars:cars.size,ghosts:[...cars].filter(id=>posts.has(id))};
    });
    assert.ok(corner.frames>30 && corner.posts>0 && corner.cars>0,JSON.stringify(corner));
    assert.deepEqual(corner.ghosts,[]);
    assert.deepEqual(errors, []);
    console.log("Range-only lead, radar handoff, stationary estimate fade, expiry and a jittering close van passed.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
