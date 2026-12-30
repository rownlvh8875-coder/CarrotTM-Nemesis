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
      if (message.type() === 'error' && /^\[render\]/.test(message.text())) errors.push(message.text());
    });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.addInitScript(() => {
      window.CarrotNative = {
        supportsSmallWindow: () => true,
        openSmallWindow: withSpeech => {
          (window.pipSpeechRequests ??= []).push(withSpeech);
          window.__cvPipChanged(true);
        },
        speakNavigation: () => { throw new Error('Replay must be silent'); },
        stopNavigationSpeech: () => {},
      };
      localStorage.setItem('carrot-vision3d.settings.v1', JSON.stringify({ navVoice: true, navVolume: 75 }));
    });
    await page.goto(origin + '/?src=replay&file=/route-test.ndjson&weather=0&scenery=off&glass=0&theme=light');
    await page.waitForFunction(() => {
      const scene = window.__cv?.world.scene;
      return scene?.getObjectByName('navigation-route').visible
        && scene.getObjectByName('navigation-turn').visible && !document.getElementById('turnProgress').hidden;
    }, null, { timeout: 20000 });
    await page.waitForFunction(() => {
      const lane = window.__cv.laneEstimate;
      return lane?.current_lane === 2 && lane.total_lanes === 4 && lane.confidence >= 0.8
        && /추정 차로 2\/4.*안정 추정 [1-9]/.test(document.querySelector('#laneDiagnostics').textContent);
    }, null, { timeout: 20000 });
    const curve = await page.evaluate(() => {
      const route = window.__cv.world.scene.getObjectByName('navigation-route');
      return Math.max(...route.geometry.getAttribute('position').array.filter((_, i) => i % 3 === 0));
    });
    assert.ok(curve > 10, 'right turn runs toward positive scene X');
    if (process.env.CARROT_NAV_SCREEN) await page.screenshot({ path: process.env.CARROT_NAV_SCREEN });
    await page.locator('#btnSettings').evaluate(button => button.click());
    await page.locator('[data-settings-open="navigation"]').click();
    assert.equal(await page.locator('#hdLaneTrial').isVisible(), false);
    await page.locator('#optHdLanePaint').evaluate(button => button.click());
    await page.waitForFunction(() => {
      const summary = document.querySelector('#hdLaneTrial');
      return !summary.hidden && /맞춤 0\/[1-9]\d*.*위치 대기 [1-9]/.test(summary.textContent);
    });
    await page.locator('#optHdLanePaint').evaluate(button => button.click());
    await page.locator('#openSmallWindow').evaluate(button => button.click());
    assert.ok(await page.locator('html').evaluate(node => node.classList.contains('is-pip')));
    assert.deepEqual(await page.evaluate(() => window.pipSpeechRequests), [false]);
    assert.equal(await page.locator('.hud').isVisible(), false);
    assert.equal(await page.locator('#view canvas').first().isVisible(), true);
    await page.evaluate(() => window.__cvPipChanged(false));
    await page.locator('#btnSettings').evaluate(button => button.click());
    await page.locator('[data-settings-open="navigation"]').click();
    await page.locator('#optNavVoicePip').check();
    await page.locator('#openSmallWindow').evaluate(button => button.click());
    assert.deepEqual(await page.evaluate(() => window.pipSpeechRequests), [false, true]);
    await page.evaluate(() => window.__cvPipChanged(false));
    await page.waitForFunction(() => {
      const scene = window.__cv.world.scene;
      return window.__cv.source.position > 7
        && !scene.getObjectByName('navigation-route').visible
        && !scene.getObjectByName('navigation-turn').visible && document.getElementById('turnProgress').hidden;
    }, null, { timeout: 20000 });
    await page.waitForFunction(() => {
      const diagnostics = document.querySelector('#routeDiagnostics').textContent;
      return diagnostics.includes('형식 불일치 1 · 만료 1');
    });
    assert.deepEqual(errors, []);
    console.log('Relay route, turn arrow, expiry, lane trial diagnostics and small-window layout passed.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
