// Open a lane file in the settings, drive on it, reopen the app, refuse a bad one, remove it.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(process.env.RELEASE_WWW || path.resolve(__dirname, '../www'));
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

(async () => {
  const load = file => import(pathToFileURL(path.resolve(__dirname, file)).href);
  const { recordedFrames } = await load('fixtures/hd-compact-replay.mjs'), { writePack } = await load('../www/assets/hd-lanes/pack.mjs');
  // No navigation running: the comma's GPS alone has to be enough.
  const drive = (await recordedFrames()).filter(row => row.service !== 'carrotMan').map(row => {
    if (row.service !== 'carrotNavi') return row;
    const v = row.decoded.vehicle;
    return { t: row.t, service: 'gpsLocationExternal', decoded: { latitude: v.latitude, longitude: v.longitude, bearingDeg: v.headingDeg, speed: 2.3,
      horizontalAccuracy: 1.5, bearingAccuracyDeg: 2, hasFix: true, unixTimestampMillis: 1e6 + row.t * 1000 } };
  }).sort((a, b) => a.t - b.t || (b.service === 'gpsLocationExternal') - (a.service === 'gpsLocationExternal')).map(row => JSON.stringify(row)).join('\n');
  // The surveyed road itself as an added file. The built-in copy is kept from the page.
  const own = path.resolve(__dirname, '../www/hdlanes'), manifest = JSON.parse(await fs.readFile(path.join(own, 'manifest.json'), 'utf8'));
  const tiles = new Map(await Promise.all(Object.keys(manifest.tiles).map(async name => [name, await fs.readFile(path.join(own, name))])));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hd-pack-')), good = path.join(dir, 'a.cthd'), bad = path.join(dir, 'b.cthd');
  await fs.writeFile(good, writePack({ ...manifest, name: '시험 구간' }, tiles));
  await fs.writeFile(bad, 'not a lane file');
  let carrying = false; // otherwise the app's own empty list is served
  const server = http.createServer(async (req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    if (name === '/hd-drive.ndjson') return res.end(drive);
    if (carrying && name === '/hdpack/index.json') return res.end(JSON.stringify({ id: 'own-1', file: 'lanes.cthd' }));
    if (carrying && name === '/hdpack/lanes.cthd') return res.end(await fs.readFile(good));
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep) || name.startsWith('/hdlanes/')) return res.writeHead(404).end();
    try {
      const data = await fs.readFile(file);
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 412, height: 860 } }), errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    const open = () => page.goto(`http://127.0.0.1:${server.address().port}/?src=replay&file=/hd-drive.ndjson&park=0`, { waitUntil: 'load' });
    const status = text => page.waitForFunction(t => document.querySelector('#hdPackStatus').textContent.includes(t), text, { timeout: 15000 });
    const matched = () => page.waitForFunction(() => document.querySelector('#hdLaneStatus').dataset.status === 'matched', null, { timeout: 25000 });
    await open();
    await status('추가한 구간 없음');
    assert.equal(await page.locator('#hdPackRemove').isHidden(), true);
    await page.locator('#hdPackFile').setInputFiles(bad);
    await status('.cthd');
    await page.locator('#hdPackFile').setInputFiles(good);
    await status('시험 구간 추가됨');
    assert.equal(await page.locator('#optHdLanePaint').isChecked(), true, 'opening a file switches the lanes on');
    await matched();
    await open();
    await status('추가한 구간 1개');
    await matched();
    if (process.env.SHOT) {
      await page.evaluate(() => { document.querySelector('#btnSettings').click(); });
      await page.evaluate(() => { document.querySelector('#allSettings').open = true; document.querySelector('[data-settings-open="connection"]').click();
        const row = document.querySelector('#hdPackFile'); for (let e = row; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; row.closest('.row').scrollIntoView({ block: 'end' }); });
      await page.waitForTimeout(600);
      await page.screenshot({ path: process.env.SHOT });
    }
    await page.locator('#hdPackRemove').evaluate(button => button.click());
    await status('시험 구간 지움');
    await open();
    await status('추가한 구간 없음');
    await page.waitForTimeout(3000);
    assert.notEqual(await page.locator('#hdLaneStatus').getAttribute('data-status'), 'matched');
    // An app built with a lane file: nothing to open or switch on, even where the switch was off before.
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('carrot-vision3d.settings.v1', JSON.stringify({ hdLanePaint: false })); });
    carrying = true;
    await open();
    await status('시험 구간 자동 적용됨');
    assert.equal(await page.locator('#optHdLanePaint').isChecked(), true);
    await matched();
    // The next, public version carries none: the phone's copy stays.
    carrying = false;
    await open();
    await status('추가한 구간 1개');
    await matched();
    // What the driver removes or switches off stays that way.
    await page.locator('#hdPackRemove').evaluate(button => button.click());
    await status('시험 구간 지움');
    await page.locator('#optHdLanePaint').evaluate(button => button.click());
    carrying = true;
    await open();
    await page.waitForTimeout(1500);
    assert.match(await page.locator('#hdPackStatus').textContent(), /추가한 구간 없음/);
    assert.equal(await page.locator('#optHdLanePaint').isChecked(), false);
    assert.deepEqual(errors, []);
    console.log('Lane file: opened, driven on, kept after a restart, bad file refused, removed; a carried file applies itself once.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, { recursive: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
