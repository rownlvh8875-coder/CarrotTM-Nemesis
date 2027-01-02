// NODE_PATH must contain playwright. The only server used is bound to loopback.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

async function main() {
  const www = process.env.RELEASE_WWW || path.resolve(__dirname, '../www');
  const server = http.createServer(async (req, res) => {
    try {
      const file = req.url === '/' ? 'index.html' : req.url.slice(1);
      if (file !== 'index.html' && !/^assets\/(?:[\w-]+\/)*[\w-]+\.m?js$/.test(file)) {
        res.writeHead(404).end();
        return;
      }
      let data = await fs.readFile(path.join(www, file), 'utf8');
      if (file === 'index.html') data = data.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      res.setHeader('Content-Type', file !== 'index.html' ? 'application/javascript' : 'text/html; charset=utf-8');
      res.end(data);
    } catch { res.writeHead(500).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--no-sandbox'],
    });
    for (const latency of [2000, 8000, 20000]) {
      const page = await browser.newPage();
      await page.goto(origin);
      const { cold, warm } = await page.evaluate(simulate, latency);
      console.log(JSON.stringify({ serverMs: latency, cold, warm }));
      assert.ok(cold.requests >= 6 && cold.requests <= 24);
      assert.ok(cold.maximumLead > 720 && cold.maximumLead < 920);
      assert.ok(cold.minimumInterval >= 9000, '시속 100 km에서 요청 사이에 최소 9초');
      assert.equal(cold.maximumParallel, 1);
      assert.ok(cold.maximumParsed <= 3);
      assert.ok(cold.firstDisplay >= latency && cold.firstDisplay <= latency + 4000);
      assert.equal(cold.afterFirstBlank, 0);
      assert.equal(warm.requests, 0);
      assert.equal(warm.blankMs, 200);
      await page.close();
    }
    const storage = await browser.newPage();
    await storage.goto(origin);
    await storage.evaluate(checkStorage);
    console.log('이전 DB 마이그레이션, 용량·방문 빈도·보호 구역·취소·동시 저장 확인');
    const failover = await browser.newPage();
    await failover.goto(origin);
    await failover.evaluate(checkFailover);
    console.log('서버 장애 전환·일시 오류·429/Retry-After·수동 요청 제한 확인');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

async function simulate(serverMs) {
  const { connectNetworkMaps } = await import('/assets/map-network.js');
  const { SceneryMapLayer, mapPose } = await import('/assets/map-scenery.js');
  const roadGuide = new (await import('/assets/road-levels.mjs')).RoadGuide();
  const lat = 37.5655, lon = 126.9774;
  const scale = 111320 * Math.cos(lat * Math.PI / 180);
  const speed = 100 / 3.6, step = 200, duration = 240000;
  const startingLon = lon;
  const settings = { mode: 'offline', autoOffline: true, prefetch: true };
  localStorage.setItem('carrot-tm.map-network', JSON.stringify(settings));
  async function drive(warm) {
    let map = null, pending, write, now, visible = false, lastScan = -Infinity;
    let readsDue = 0, maximumParsed = 0, maximumParallel = 0, parallel = 0;
    let maximumLead = 0, firstDisplay = null, blankMs = 0, afterFirstBlank = 0;
    const requests = [];
    const maps = connectNetworkMaps(value => { map = value; lastScan = -Infinity; });
    while (!maps.libraryReady) await new Promise(resolve => setTimeout(resolve, 1));
    const original = maps.fetchAutomaticArea.bind(maps);
    maps.fetchAutomaticArea = (center, radius) => { write = original(center, radius); return write; };
    if (warm) Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.fetch = (url, options) => {
      if (warm) throw Error('오프라인 주행 중 네트워크 요청');
      const box = new URL(url).searchParams.get('bbox').split(',').map(Number);
      const x = now / 1000 * speed;
      maximumLead = Math.max(maximumLead, ((box[0] + box[2]) / 2 - startingLon) * scale - x);
      maximumParallel = Math.max(maximumParallel, ++parallel);
      requests.push(now);
      const elements = [];
      for (let x = Math.ceil((box[0] - lon) * scale / 50) * 50; lon + (x + 5) / scale < box[2]; x += 50) {
        const pt = (dx, dy) => ({ lat: lat + dy / 111320, lon: lon + (x + dx) / scale });
        elements.push({ type: 'way', id: x, tags: { building: 'yes' },
          geometry: [pt(0, 18), pt(5, 18), pt(5, 24), pt(0, 24), pt(0, 18)] });
      }
      return new Promise(resolve => {
        pending = { due: now + serverMs + 1000, done: () => {
          if (options.signal.aborted) throw Error('주행 중 예기치 않은 취소');
          parallel--;
          resolve(new Response(JSON.stringify({ elements })));
        }};
      });
    };
    for (now = 0; now < duration; now += step) {
      const fix = { lat, lon: lon + now / 1000 * speed / scale };
      if (pending && now >= pending.due) {
        pending.done();
        pending = null;
        await write;
      }
      // Cold results are parsed during the last 0.2 s of the modeled 1 s transfer/commit.
      // On reuse, allow one sample (0.2 s) to read and parse an area from IndexedDB.
      if (maps.pendingDisplay && now >= readsDue) {
        while (maps.pendingDisplay) await new Promise(resolve => setTimeout(resolve, 0));
      }
      maps.update({ now, fix, speedMps: speed, enabled: true });
      if (maps.pendingDisplay) readsDue = now + step;
      maximumParsed = Math.max(maximumParsed, maps.parsedAreas.size);
      if (!map) visible = false;
      else if (now - lastScan > 320) {
        const pose = mapPose({ connected: true, vehicle: {
          present: true, headingDeg: 90, latitude: lat, longitude: fix.lon,
        }}, 0, null, 0, speed);
        // Run the actual low-quality visibility/candidate scan, skipping GPU mesh allocation.
        SceneryMapLayer.prototype.scan.call({
          locate: SceneryMapLayer.prototype.locate, levelOf: SceneryMapLayer.prototype.levelOf,
          guide: roadGuide, passage: {state: null, badge: {hidden: true}}, notice: {dataset: {}},
          map, removeMeshes(keep) { visible = keep.size > 0; }, meshes: { has: () => true },
        }, pose, true);
        lastScan = now;
      }
      if (visible && firstDisplay === null) firstDisplay = now;
      if (!visible) {
        blankMs += step;
        if (firstDisplay !== null) afterFirstBlank += step;
      }
    }
    const intervals = requests.slice(1).map((value, index) => value - requests[index]);
    return { requests: requests.length, minimumInterval: intervals.length ? Math.min(...intervals) : null,
      maximumLead: Math.round(maximumLead), maximumParallel, maximumParsed,
      firstDisplay, blankMs, afterFirstBlank };
  }
  const cold = await drive(false);
  const warm = await drive(true);
  return { cold, warm };
}

async function checkStorage() {
  const { areaMetadata, readArea, listAreas, saveArea, visitArea, deleteArea, evictionPlan, automaticByteLimit } =
    await import('/assets/map-store.js');
  const same = (actual, expected, label) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(label);
  };
  const now = Date.now();
  const geometry = { type: 'FeatureCollection', features: [], attribution: '서울' };
  const older = { id: 'legacy', name: '구버전 지도', saved: now, data: geometry };
  await new Promise((resolve, reject) => {
    const open = indexedDB.open('carrot-tm-offline-areas', 2);
    open.onupgradeneeded = () => {
      const areas = open.result.createObjectStore('areas', { keyPath: 'id' });
      areas.createIndex('autoSavedAt', 'autoSavedAt');
      areas.add(older);
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { open.result.close(); resolve(); };
  });
  const [old] = await listAreas();
  same(old.bytes, new TextEncoder().encode(JSON.stringify(geometry)).length, 'UTF-8 용량');
  same(old.data, undefined, '메타데이터 목록에 원본 지형이 포함됨');
  same((await readArea('legacy')).data, geometry, '구버전 데이터 소실');
  const row = (id, visits, age) => ({ id, bytes: 33, autoFetched: true, saved: now - age,
    lastVisit: visits ? now - age : 0, visits });
  const all = [old, row('old', 0, 2000), row('recent', 0, 1000), row('frequent', 3, 4000)];
  same(evictionPlan(all, { bytes: 40 }, ['old'], now, 110), ['recent'], '활성 및 재방문 구역 보호');
  same(evictionPlan(all, { bytes: 40 }, [], now + 16 * 86400000, 110), ['frequent'], '오래된 방문 점수 만료');
  same(evictionPlan(all, { bytes: 40 }, ['old', 'recent', 'frequent'], now, 110), null, '공간 부족 시 보호 구역 유지');
  const tiny = Array.from({ length: 512 }, (_, i) => row('tiny' + i, 0, 2000 - i));
  same(evictionPlan(tiny, { bytes: 1 }, [], now), ['tiny0'], '작은 구역 메타데이터 상한');
  const item = id => ({ ...older, id, autoFetched: true });
  const add = (id, signal) => {
    const entry = item(id);
    return saveArea(entry, areaMetadata(entry), signal);
  };
  await Promise.all(Array.from({ length: 12 }, (_, i) => add('auto' + i)));
  same((await listAreas()).length, 13, '동시 쓰기 및 8개 초과 저장');
  same((await add('legacy')).inserted, false, '자동으로 수동 지도 덮어쓰기');
  const upgraded = {...item('auto3'), data:{...geometry, surfaceRoads:true, roadLevels:2}};
  const upgrade = entry => saveArea(entry, areaMetadata(entry));
  same((await upgrade(upgraded)).inserted, true, '도로 포함 자동 지도 갱신');
  same((await readArea(upgraded.id)).data.roadLevels, 2, '도로 포함 내용 저장');
  same((await upgrade(upgraded)).inserted, false, '동일 지도 반복 다운로드 방지');
  same((await upgrade({...upgraded, id:'legacy'})).inserted, false, '수동 지도 보존');
  const detailed = {...upgraded, data:{...upgraded.data, sceneRevision:1}};
  same((await upgrade(detailed)).inserted, true, '시설 포함 자동 지도 갱신');
  same((await upgrade(detailed)).inserted, false, '같은 시설 지도 유지');
  same((await upgrade(upgraded)).inserted, false, '이전 도로 지도로 회귀 방지');
  same((await upgrade({...detailed, id:'legacy'})).inserted, false, '시설 갱신 시 수동 지도 보존');
  same((await readArea(detailed.id)).data.sceneRevision, 1, '시설 포함 내용 저장');
  const facilities={...detailed,data:{...detailed.data,sceneRevision:2}};
  same((await upgrade(facilities)).inserted,true,'진입로 지도 갱신');
  same((await upgrade(facilities)).inserted,false,'진입로 지도 중복 방지');
  same((await upgrade(detailed)).inserted,false,'이전 시설 지도 덮어쓰기 방지');
  same((await upgrade({...facilities,id:'legacy'})).inserted,false,'수동 지도 보호');
  same((await readArea('legacy')).data, geometry, '이전 수동 지도 유지');
  const before = await listAreas();
  const controller = new AbortController();
  const original = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add = function(value, ...args) {
    const request = original.call(this, value, ...args);
    if (this.name === 'areas') request.onsuccess = () => controller.abort();
    return request;
  };
  try {
    await add('cancelled', controller.signal).then(() => { throw Error('취소 실패'); }, error => same(error.name, 'AbortError', '취소 오류'));
  } finally { IDBObjectStore.prototype.add = original; }
  same(await listAreas(), before, '취소 후 목록 변경');
  same(await readArea('cancelled'), undefined, '취소 후 지형 잔류');
  await visitArea('auto1', now);
  await visitArea('auto1', now + 4000);
  await visitArea('auto1', now + 3600000);
  same((await listAreas()).find(row => row.id === 'auto1').visits, 2, '위치 갱신과 재방문 구분');
  const incoming = item('large');
  const metadata = areaMetadata(incoming);
  const protectedId = 'auto0';
  const oneArea = metadata.bytes;
  metadata.bytes = automaticByteLimit - 2 * oneArea;
  await saveArea(incoming, metadata, undefined, () => [protectedId]);
  const retained = (await listAreas()).map(row => row.id).sort();
  same(retained, ['auto0', 'auto1', 'large', 'legacy'], '용량이 찰 때 수동·활성·자주 방문한 구역 유지');
  await deleteArea('large');
  same(await readArea('large'), undefined, '삭제 후 지형 잔류');
}

async function checkFailover() {
  const { connectNetworkMaps } = await import('/assets/map-network.js');
  const network = connectNetworkMaps(() => {});
  while (!network.libraryReady) await new Promise(resolve => setTimeout(resolve, 1));
  const f = network.fields;
  network.followDownloadPosition = false;
  f.mapDownloadLat.value = '37.5655';
  f.mapDownloadLon.value = '126.9774';
  const sample = { elements: [{ type: 'way', id: 1, tags: { footway: 'sidewalk' },
    geometry: [{ lat: 37.565, lon: 126.977 }, { lat: 37.566, lon: 126.978 }] }] };
  const calls = [];
  let replies = [];
  window.fetch = async url => {
    calls.push(new URL(url).searchParams.get('provider'));
    if (!replies.length) throw Error('예상하지 않은 추가 요청');
    return replies.shift();
  };
  const check = (ok, label) => { if (!ok) throw Error(label); };
  replies = [new Response(JSON.stringify({ remark: 'runtime timeout', elements: [] })), new Response(JSON.stringify(sample))];
  await network.download();
  check(calls.join(',') === 'coffee,asia' && f.mapDownloadStatus.textContent.includes('저장 완료'), '불완전한 200 응답 후 대체 서버');
  replies = [new Response('{}', { status: 503 }), new Response('{}', { status: 504 })];
  await network.fetchAutomaticArea({ lat: 37.56, lon: 126.97 }, 500);
  check(calls.slice(-2).join(',') === 'asia,coffee' && network.prefetchFailures === 1 &&
    network.nextPrefetch >= performance.now() + 59000, '두 서버 실패 후 주행 요청 지수 대기');
  const count = calls.length;
  replies = [new Response('{}', { status: 429, headers: { 'Retry-After': '120' } })];
  await network.download();
  await network.download();
  check(calls.length === count + 1 && calls.at(-1) === 'asia' && f.mapDownloadStatus.textContent.includes('120초'), '429/Retry-After 공동 대기');
  check(Number(localStorage.getItem('carrot-tm.overpass-cooldown')) >= Date.now() + 119000, '재시작 시 대기 기간 유지');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
