// Use the packaged app and a synthetic recording, with the Android bridge stubbed.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../www');
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.ndjson': 'application/x-ndjson', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

async function run() {
  const records = (await fs.readFile(path.join(root, 'demo/map-demo.ndjson'), 'utf8'))
    .trim().split('\n').map(line => JSON.parse(line));
  const frames = records.filter(row => row.meta || (row.t < 15 && !['carrotNavi', 'carrotMan', 'radarState'].includes(row.service)));
  for (const row of frames) {
    if (row.service !== 'modelV2') continue;
    const { x, y } = row.decoded.position;
    const line = offset => ({ x, y: y.map(value => value - offset), z: x.map(() => 0) });
    row.decoded.laneLines = [5.25, 1.75, -1.75, -5.25].map(line);
    row.decoded.laneLineProbs = [0.96, 0.96, 0.96, 0.96];
    row.decoded.roadEdges = [5.4, -8.9].map(line);
    row.decoded.roadEdgeStds = [0.24, 0.24];
  }
  for (let i = 0; i < 54; ++i) {
    frames.push({ t: i / 10, service: 'carrotMan', decoded: {
      activeCarrot: 2, xTurnInfo: 2, xDistToTurn: 40,
      naviPaths: '0.00,0.00,0.00;10.00,0.00,10.00;20.00,0.00,20.00;30.00,0.00,30.00;40.00,0.00,40.00;40.00,10.00,50.00;40.00,20.00,60.00;40.00,30.00,70.00',
    } });
  }
  frames.push({ t: 8, service: 'carrotMan', decoded: { naviPaths: 'bad packet' } });
  for(let i=0;i<35;i++) frames.push({ t:i/5, service:'gpsLocationExternal',
    decoded:{latitude:37+i*.000007,longitude:127,speed:4,bearingDeg:0,horizontalAccuracy:1.5,
      bearingAccuracyDeg:2,hasFix:true,unixTimestampMillis:50000+i*200} });
  frames.sort((a,b)=>(a.t??-1)-(b.t??-1));
  const replay = frames.map(row => JSON.stringify(row)).join('\n');
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/route-test.ndjson') return res.end(replay);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    try {
      const data = await fs.readFile(file);
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 860, height: 504 } });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    page.on('console', message => {
      if (message.type() === 'error' && /^(?:\[render\]|THREE\.WebGLProgram)|GL_INVALID/.test(message.text())) errors.push(message.text());
    });
    const external = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin || url.protocol === "blob:") return route.continue();
      external.push(url.hostname);
      return route.abort();
    });
    await page.addInitScript(() => {
      window.CarrotNative = {
        supportsSmallWindow: () => true,
        openSmallWindow: (...args) => {
          (window.pipRequests ??= []).push(args);
          window.__cvPipChanged(true);
        },
        speakNavigation: () => { throw new Error('Legacy settings must not trigger speech'); }
      };
      localStorage.setItem('carrot-vision3d.settings.v1', JSON.stringify({ navVoice: true, navVolume: 75 }));
    });
    await page.goto(origin + '/?src=replay&file=/route-test.ndjson&park=0&scenery=map&glass=0&theme=light');
    await page.waitForFunction(() => window.__cv?.vehicles.far.ready);
    const line = (properties,coords) => ({ type:'Feature', properties,
      geometry:{type:'LineString',coordinates:coords} });
    const data = { type:'FeatureCollection', features:[
      line({highway:'residential'}, [[126.9996,37.0004],[127.0006,37.0004]]),
      line({footway:'crossing',crossing:'zebra'}, [[126.99991,37.0003],[127.00009,37.0003]]),
      {type:'Feature',properties:{building:'office',height:14,'building:levels':3},geometry:{type:'Polygon',
        coordinates:[[[127.0002,37.0001],[127.0004,37.0001],[127.0004,37.00035],
          [127.0002,37.00035],[127.0002,37.0001]]]}}
    ]};
    await page.locator('#mapFile').setInputFiles({name:"street.geojson", mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(data))});
    await page.waitForFunction(() => window.__cv.scenery?.placed.visible, null, {timeout:15000});
    // Drawn nearest first over several frames: wait for the last of the three.
    await page.waitForFunction(() => window.__cv.scenery.meshes.size === 3, null, {timeout:15000});
    const map = await page.evaluate(() => {
      const {scenery,world,config}=window.__cv;
      const points=world.scene.getObjectByName('surroundings-building').geometry.getAttribute('position');
      let top=0;
      for(let i=0;i<points.count;i++) top=Math.max(top,points.getY(i));
      return {source:scenery.pose.source, height:Math.round(top*10)/10, names:[...scenery.meshes.values()].map(m=>m.name).sort(),
        subscribed:[...config.SERVICES,...config.OPTIONAL_SERVICES].includes("carrotNavi"),
        route:!!(world.scene.getObjectByName('navigation-route') || world.scene.getObjectByName('navigation-turn'))};
    });
    // The mapped 14 m and the small house on its roof.
    assert.deepEqual(map, {source:'gpsLocationExternal',height:15.9,
      names:['surroundings-building','surroundings-crossing','surroundings-road'],subscribed:false,route:false});
    assert.equal(await page.locator('#turnProgress,#optNavVoicePip,[data-settings-open="navigation"]').count(),0);
    await page.waitForFunction(() => {
      const lane = window.__cv.laneEstimate;
      return lane?.current_lane === 2 && lane.total_lanes === 4 && lane.confidence >= 0.8
        && /추정 차로 2\/4.*안정 추정 [1-9]/.test(document.querySelector('#laneDiagnostics').textContent);
    }, null, {timeout:15000});
    await page.locator('#btnSettings').evaluate(button => button.click());
    assert.equal(await page.locator('#offlinePrefetch').isChecked(),false,'an opened map file replaces the automatic one');
    await page.locator('[data-settings-open="connection"]').click();
    assert.equal(await page.locator('#optHdLanePaint').isChecked(), true, 'surveyed lanes are on without touching the settings');
    await page.waitForFunction(() => {
      const summary=document.querySelector('#hdLaneTrial');
      return !summary.hidden && /맞춤 0\/[1-9]\d*.*위치 대기 [1-9]/.test(summary.textContent);
    },null,{timeout:8000});
    await page.locator('#optHdLanePaint').evaluate(button => button.click());
    await page.waitForFunction(() => document.querySelector('#hdLaneTrial').hidden, null, {timeout:8000});
    await page.locator('#btnSettingsBack').click();
    assert.equal(await page.locator('#phonePanel #openSmallWindow').count(), 1, 'the button is in the panel a driver can open');
    const wide = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    await page.locator('#openSmallWindow').evaluate(button => button.click());
    assert.ok(await page.locator('html').evaluate(node => node.classList.contains('is-pip')));
    assert.deepEqual(await page.evaluate(() => window.pipRequests), [[]]);
    await page.setViewportSize({ width: 240, height: 135 });
    await page.waitForTimeout(300);
    const small = await page.evaluate(() => {
      const box = id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width > 0, r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight]; };
      return { speed: box('speed'), tools: getComputedStyle(document.querySelector('.hud-tools')).display,
        sheet: getComputedStyle(document.getElementById('sheet')).display, panel: document.getElementById('phonePanel').hidden };
    });
    assert.deepEqual(small, { speed: [true, true], tools: 'none', sheet: 'none', panel: true });
    await page.setViewportSize(wide);
    assert.equal(await page.locator('#view canvas').first().isVisible(), true);
    await page.evaluate(() => window.__cvPipChanged(false));
    await page.waitForFunction(() => window.__cv.source.position > 9 && !window.__cv.scenery.placed.visible,
      null, {timeout:16000});
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log('GNSS map, sensor lanes, legacy route suppression, stale fix expiry and silent PiP passed.');
    // Replay cannot issue map requests. Exercise the real compact GPS
    // decoder, automatic store and live presentation against a mock gateway.
    const boxes=[];
    await page.route('**/__tm/map/offline?*', route => {
      boxes.push(new URL(route.request().url()).searchParams.get('bbox'));
      return route.fulfill({json:{elements:[
        {type:'way',tags:{highway:'residential'},geometry:[{lat:37.00025,lon:126.9997},{lat:37.00025,lon:127.0003}]}
      ]}});
    });
    const asked=[];
    await page.route('https://api.open-meteo.com/**', route => {
      asked.push(new URL(route.request().url()).searchParams);
      return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{current:{time:'2027-01-01T10:15',temperature_2m:3.2,weather_code:63,is_day:1,precipitation:.6,snowfall:0,cloud_cover:100}}});
    });
    await page.addInitScript(()=>{
      window.WebSocket=class {
        static CONNECTING=0;
        static OPEN=1;
        constructor(url){this.url=url;this.readyState=1;queueMicrotask(()=>this.onopen?.());}
        close(){this.readyState=3;}
      };
    });
    await page.goto(origin+'/?src=live&host=192.168.10.10&park=0&scenery=map');
    await page.waitForFunction(()=>window.__cv?.source.ws,null,{timeout:6000});
    await page.evaluate(model=>{
      const {source,recorder,bus}=window.__cv;
      if(!source.ws.url.includes('gpsLocationExternal') || source.ws.url.includes('carrotNavi'))
        throw new Error('unexpected live services '+source.ws.url);
      recorder.start();
      let frame=0, knownFrames=0;
      const tick=()=>{
        const speed=window.speedReady ? (knownFrames++<3 ? 5 : 0) : null;
        const buffer=new ArrayBuffer(65),v=new DataView(buffer);
        new Uint8Array(buffer).set([67,86,83,49,7,0,0,0]);
        v.setFloat64(8,window.jitter ? 37.000035 : 37,true); v.setFloat64(16,127,true);
        v.setFloat32(24,window.jitter ? 5 : speed ?? 0,true);
        v.setFloat32(28,window.jitter ? 170 : 0,true); v.setFloat32(32,1,true);
        v.setUint8(40,1); v.setFloat32(49,2,true);
        v.setFloat64(57,500000+frame*120,true);
        const t=performance.now();
        source.ws.onmessage({data:buffer});
        // Roll in first: a car that never moved has no known direction.
        bus.push({t:t/1000,service:'carState',decoded:{gearShifter:'drive',vEgo:speed}},t);
        bus.push({t:t/1000,service:'modelV2',decoded:{...model,frameId:++frame}},t);
      };
      tick(); window.liveTimer=setInterval(tick,120);
    },frames.find(row=>row.service==='modelV2').decoded);
    await page.waitForFunction(()=>window.__cv.bus.get('modelV2')?.frameId>=8);
    assert.equal(boxes.length,0,'GPS and forward gear without wheel speed must not request a map');
    const start=await page.evaluate(()=>{
      window.speedReady=true;
      return window.__cv.bus.get('modelV2').frameId;
    });
    await page.waitForFunction(frame=>window.__cv.bus.get('modelV2').frameId>=frame+8,start);
    // The map comes up by itself; nothing in the settings was touched.
    await page.waitForFunction(()=>window.__cv.scenery.placed.visible,null,{timeout:12000});
    assert.match(await page.locator('#toastText').textContent(),/100 m 단위.*OpenStreetMap.*5 km 단위.*Open-Meteo.*길게 누르면 끌/);
    await page.locator('#toastOk').evaluate(b=>b.click());
    // Rain of the service falls in the scene; only the rough area was sent, once.
    await page.waitForFunction(()=>window.__cv.falling.kind==='rain' && window.__cv.falling.mesh.visible,null,{timeout:12000});
    assert.equal(asked.length,1);
    assert.deepEqual([asked[0].get('latitude'),asked[0].get('longitude')],['37','127']);
    await page.waitForFunction(()=>/^날씨: 비 3°C · 10:15 기준 · Open-Meteo/.test(document.querySelector('#weatherLine').textContent));
    await page.evaluate(()=>window.__cv.panel.open());
    assert.equal(await page.evaluate(()=>window.__cv.scenery.pose.source),'gpsLocationExternal');
    const before=await page.evaluate(()=>{
      const {lat,heading}=window.__cv.scenery.pose;
      window.jitter=true;
      return {lat,heading,frame:window.__cv.bus.get('modelV2').frameId};
    });
    await page.waitForFunction(frame=>window.__cv.bus.get('modelV2').frameId>=frame+6,before.frame);
    const stopped=await page.evaluate(()=>{
      const {lat,heading}=window.__cv.scenery.pose;
      return {lat,heading};
    });
    // The rolling start can advance the rendered pose. Compare the stopped
    // pose before and after injecting 3.9 m drift and a 170 degree heading flip.
    assert.ok(Math.abs(before.lat-37)<3/111320 && before.heading===0);
    assert.ok(Math.abs(stopped.lat-before.lat)<1e-8 && stopped.heading===before.heading,'stopped car state wins over GNSS drift '+JSON.stringify(stopped));
    assert.equal(boxes.length,1,'stationary with fresh GNSS fetches only the current area');
    const [w,s,e,n]=boxes[0].split(',').map(Number);
    assert.ok(w<127 && e>127 && s<37 && n>37);
    await page.locator('#offlinePrefetch').uncheck();
    assert.equal(await page.evaluate(()=>{
      const saved=JSON.parse(localStorage.getItem('carrot-tm.map-network'));
      return saved.prefetch===false && saved.prefetchChosen===true;
    }),true,'switching it off is remembered');
    await page.waitForFunction(()=>window.__cv.fallingHere().kind===null && document.querySelector('#weatherLine').textContent==='');
    const noCoordinates=await page.evaluate(async()=>{
      clearInterval(window.liveTimer);
      const cv=window.__cv;
      const saved=await cv.recorder.stop().blob.text();
      return saved.includes("modelV2") && !saved.includes("gpsLocationExternal")
        && !cv.rolling.frames.some(frame=>frame.service==="gpsLocationExternal");
    });
    assert.ok(noCoordinates,'do not add GNSS to recording or snapshots');
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('Live GPS decoding, automatic area loading at rest, weather and recording privacy passed.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
