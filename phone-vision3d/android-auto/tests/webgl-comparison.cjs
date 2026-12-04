// Run with Playwright and Chromium: CHROMIUM=/usr/bin/chromium node webgl-comparison.cjs [output-dir]
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const www = path.resolve(__dirname, '../../www');
const output = path.resolve(process.argv[2] || '/tmp/carrot-aa-evidence');
const viewport = { width: 800, height: 480 };
const durationMs = 8000;
const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  geojson: 'application/geo+json', ndjson: 'application/x-ndjson', woff2: 'font/woff2',
  glb: 'model/gltf-binary', svg: 'image/svg+xml', png: 'image/png' };
const fixtureNames = ['/demo/map-demo.geojson', '/demo/map-demo.ndjson'];
const hash = data => createHash('sha256').update(data).digest('hex');

async function localOrigin() {
  const servedFixtures = [];
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(www, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(www + path.sep)) return res.writeHead(403).end();
    try {
      const data = await fs.readFile(file);
      if (fixtureNames.includes(pathname)) servedFixtures.push([pathname, hash(data)]);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file).slice(1)] || 'application/octet-stream' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, servedFixtures, origin: 'http://127.0.0.1:' + server.address().port };
}

function hostState(dark, inset = false) {
  const scale = inset ? 2 : 1;
  const full = { left: 0, top: 0, right: 800, bottom: 480 };
  return {
    widthPx: viewport.width * scale, heightPx: viewport.height * scale, dpi: 160 * scale, dark,
    visible: inset ? { left: 104, top: 20, right: 1592, bottom: 900 } : full,
    stable: inset ? { left: 144, top: 10, right: 1580, bottom: 956 } : full,
  };
}

async function setHost(page, state) {
  const before = await page.evaluate(state => {
    const before = window.__carProjection.snapshot().frame;
    window.__carProjection.update(state);
    return before;
  }, state);
  await page.waitForFunction(({expected, before}) => {
    const s = window.__carProjection.snapshot();
    const scale = innerWidth / expected.widthPx;
    return s.frame > before && s.dark === expected.dark && document.documentElement.dataset.theme === (expected.dark ? 'dark' : 'light') &&
      s.widthPx === expected.widthPx && s.heightPx === expected.heightPx && ['visible', 'stable'].every(key =>
      ['left', 'top', 'right', 'bottom'].every(side => s[key]?.[side] === expected[key][side] * scale));
  }, { expected: state, before });
}

async function run(browser, mode, iteration, { origin, servedFixtures }, hashes) {
  const projected = mode === 'projection';
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await context.newPage();
  const remoteRequests = [], webSockets = [], errors = [];
  const loadedPaths = new Set();
  const firstRequest = servedFixtures.length;
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      remoteRequests.push(url.href);
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => {
      webSockets.push(socket.url());
      socket.close();
    });
    page.on('response', response => { if (response.ok()) loadedPaths.add(new URL(response.url()).pathname); });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error' && /^\[(render|projection)\]/.test(msg.text())) errors.push(msg.text()); });
    await page.addInitScript(() => {
      localStorage.setItem('carrot-vision3d.settings.v1', JSON.stringify({ automaticCamera: false, roadFlow: false, egoColor: 'white' }));
      localStorage.setItem('carrot-vision3d.wakeNotice', '1');
    });
    const params = new URLSearchParams({ src: 'replay', theme: 'light', quality: 'low', rate: '1',
      scenery: 'map', ego: 'santafe-tm-2021', glass: '0', refract: '0', weather: '0' });
    if (projected) params.set('projection', '1');
    await page.goto(origin + '/index.html?' + params, { waitUntil: 'domcontentloaded' });
    if (projected) {
      await page.waitForFunction(() => !!window.__carProjection?.update);
      await setHost(page, hostState(false));
    } else {
      await page.waitForFunction(() => !!window.__cv?.world);
      // Use the same listener as the phone settings button with the built-in map and recording.
      await page.locator('#mapDemo').evaluate(button => button.click());
    }

    await page.evaluate(projected => {
      window.readComparison = projected ? () => window.__carProjection.snapshot() : () => {
        const cv = window.__cv;
        return { frame: cv.world.renderer.info.render.frame, replayTimeMs: cv.source.position * 1000,
          modelFrameId: cv.bus.get('modelV2')?.frameId, source: cv.source.connection.state,
          mapVisible: !document.getElementById('mapShown').hidden && document.getElementById('mapShown').dataset.state === 'demo',
          drawCalls: cv.world.renderer.info.render.calls, triangles: cv.world.renderer.info.render.triangles };
      };
    }, projected);
    await page.waitForFunction(projected => {
      const s = window.readComparison();
      return s.source === 'replay' && s.frame > 0 && s.triangles > 0 &&
        (projected ? s.ready && s.replayId === 'map-demo' && s.mapMeshes > 0 : s.mapVisible);
    }, projected, { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    const graphics = await page.evaluate(() => {
      const canvas = [...document.querySelectorAll('canvas')].find(c => c.getBoundingClientRect().width > 0);
      const gl = canvas.getContext('webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
        devicePixelRatio, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
    });
    assert.equal(graphics.width, viewport.width);
    assert.equal(graphics.height, viewport.height);
    assert.equal(graphics.devicePixelRatio, 1);
    assert.match(graphics.renderer, /swiftshader/i);
    // Each run warms shaders/models, then measures the same segment of the next 18 s loop.
    await page.waitForFunction(() => window.readComparison().replayTimeMs >= 3500);
    await page.waitForFunction(() => {
      const t = window.readComparison().replayTimeMs;
      return t >= 1500 && t < 2300;
    }, null, { timeout: 50000 });
    const timing = await page.evaluate(async duration => {
      const start = performance.now();
      const initial = window.readComparison();
      let end, last;
      do {
        await new Promise(requestAnimationFrame);
        end = performance.now();
        last = window.readComparison();
      } while (end - start < duration);
      const elapsedMs = end - start;
      const frames = last.frame - initial.frame;
      return { frames, elapsedMs, fps: frames * 1000 / elapsedMs,
        replayStartMs: initial.replayTimeMs, replayEndMs: last.replayTimeMs,
        firstModelId: initial.modelFrameId, lastModelId: last.modelFrameId, drawCallsAtEnd: last.drawCalls, trianglesAtEnd: last.triangles };
    }, durationMs);
    assert.ok(timing.frames > 1 && timing.lastModelId > timing.firstModelId);
    assert.ok(timing.replayEndMs > timing.replayStartMs);
    const loaded = Object.fromEntries(servedFixtures.slice(firstRequest));
    assert.deepEqual(loaded, hashes);

    let nativeViewport;
    if (projected) {
      const mobileUI = '#hud, .hud, #btnSettings, #sheet, #debug, #btnSnap, #connect, #speed, #cardNav';
      assert.equal(await page.locator(mobileUI).filter({ visible: true }).count(), 0);
      await setHost(page, hostState(false, true));
      nativeViewport = await page.evaluate(() => {
        const { visible, stable, safe } = window.readComparison();
        return { visible, stable, safe };
      });
      assert.deepEqual(nativeViewport.safe, { left: 72, top: 10, right: 790, bottom: 450 });
    } else {
      assert.ok(await page.locator('#speed').isVisible());
    }
    const capture = async filename => {
      await page.waitForFunction(() => {
        const t = window.readComparison().replayTimeMs;
        return t >= 3400 && t < 4300;
      }, null, { timeout: 50000 });
      await page.screenshot({ path: path.join(output, filename) });
    };
    if (iteration === 1) {
      await capture(projected ? 'projection-day.png' : 'phone-day.png');
      if (projected) {
        await setHost(page, hostState(true, true));
        await capture('projection-night.png');
      }
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteRequests, []);
    assert.deepEqual(webSockets, []);
    const result = { mode, iteration, ...timing, graphics, fixtures: loaded,
      nativeViewport, projectionResources: projected ? [...loadedPaths].sort() : undefined, remoteRequests: remoteRequests.length, webSockets: webSockets.length, pageErrors: errors.length };
    console.log(mode, iteration, timing.frames, 'frames in', timing.elapsedMs.toFixed(0), 'ms,', timing.fps.toFixed(2), 'FPS');
    return result;
  } finally { await context.close(); }
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const hashes = Object.fromEntries(await Promise.all(fixtureNames.map(async name =>
    [name, hash(await fs.readFile(path.join(www, name)))])));
  const local = await localOrigin();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
    const runs = [];
    for (const [mode, iteration] of [['phone', 1], ['projection', 1], ['projection', 2], ['phone', 2]]) {
      runs.push(await run(browser, mode, iteration, local, hashes));
    }
    const meanFps = {};
    for (const mode of ['phone', 'projection']) {
      const group = runs.filter(r => r.mode === mode);
      meanFps[mode] = group.reduce((n, r) => n + r.frames, 0) * 1000 / group.reduce((n, r) => n + r.elapsedMs, 0);
    }
    const report = { platform: os.platform(), architecture: os.arch(), chromium: browser.version(),
      renderer: 'Desktop Chromium, ANGLE SwiftShader, headless', durationMs, viewport, dpr: 1,
      theme: 'day', replayRate: 1, targetFps: 30, automaticOrbit: false, roadFlow: false,
      workload: '8 s foreground WebGL submission windows from the same 1.5–2.3 s replay phase; fresh contexts in phone, projected, projected, phone order',
      meanFps, runs };
    await fs.writeFile(path.join(output, 'render-comparison.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('Pooled FPS', meanFps, 'Evidence', output);
  } finally {
    await browser?.close();
    await new Promise(resolve => local.server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
