import { parseSceneryMap } from './map-scenery.js';

const settingsKey = 'carrot-tm.map-network';
const initialCenter = { lat: 37.5655, lon: 126.9774 };
const radiusOptions = [250, 500, 800];
const liveBounds = 500;
const refreshDistance = 200;
const refreshInterval = 10000;
const downloadPositionHelp = '실시간 모드에서 콤마 위치를 받거나 위도와 경도를 직접 입력하세요.';
const areaCheckInterval = 320;
const savedAreaEdge = 80;
const switchMargin = 35;
const edgeTolerance = 20;
const parsedAreaLimit = 2;
const automaticAreaLimit = 8;
const automaticAreaRadius = 500;
const prefetchInterval = 20000;

function normalCenter(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 84 &&
    Math.abs(lon) <= 179.9 && (lat !== 0 || lon !== 0) ? { lat, lon } : null;
}

function range(center, metres) {
  const dy = metres / 111320;
  const dx = dy / Math.cos(center.lat * Math.PI / 180);
  return [center.lon - dx, center.lat - dy, center.lon + dx, center.lat + dy];
}

function metresBetween(a, b) {
  return 111320 * Math.hypot(a.lat - b.lat,
    (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
}

const areaDateFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric',
});

function areaDates(entry) {
  const labels = [];
  const base = entry.data?.osmBase;
  const sourceTime = typeof base === 'string' ? Date.parse(base) : NaN;
  if (Number.isFinite(sourceTime)) labels.push('OSM 기준일 ' + areaDateFormat.format(sourceTime));
  if (Number.isFinite(entry.saved) && entry.saved > 0) labels.push('저장일 ' + areaDateFormat.format(entry.saved));
  return labels.join(' · ');
}

function indexArea(entry) {
  const bounds = entry.id.split(',').map(Number);
  return { ...entry, dateLabel: areaDates(entry), bounds: bounds.length === 4 && bounds.every(Number.isFinite) ? bounds : null };
}

function areaDepth(area, fix, longitudeScale) {
  if (!area?.bounds) return -Infinity;
  const [west, south, east, north] = area.bounds;
  return Math.min((fix.lon - west) * longitudeScale, (east - fix.lon) * longitudeScale,
    (fix.lat - south) * 111320, (north - fix.lat) * 111320);
}

function areaAt(downloads, current, fix) {
  const longitudeScale = 111320 * Math.cos(fix.lat * Math.PI / 180);
  const currentDepth = areaDepth(current, fix, longitudeScale);
  if (currentDepth >= savedAreaEdge) return current;
  let next = null;
  let bestDepth = -Infinity;
  for (const area of downloads) {
    const depth = areaDepth(area, fix, longitudeScale);
    if (depth >= 0 && depth > bestDepth) {
      bestDepth = depth;
      next = area;
    }
  }
  // Keep the active area through small GPS fluctuations at a border.
  if (next && (currentDepth < -edgeTolerance || bestDepth - currentDepth >= switchMargin)) return next;
  return currentDepth >= -edgeTolerance ? current : null;
}

function offsetPosition(fix, east, north) {
  return normalCenter(fix.lat + north / 111320,
    fix.lon + east / (111320 * Math.cos(fix.lat * Math.PI / 180)));
}

function snapPosition(fix) {
  const latitude = Math.round(fix.lat * 111320 / 100) * 100 / 111320;
  const longitudeScale = 111320 * Math.cos(latitude * Math.PI / 180);
  return normalCenter(latitude, Math.round(fix.lon * longitudeScale / 100) * 100 / longitudeScale);
}

function storedSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || '{}');
    return {
      key: typeof saved.key === 'string' ? saved.key : '',
      domain: typeof saved.domain === 'string' ? saved.domain : '',
      mode: ['live', 'offline'].includes(saved.mode) ? saved.mode : 'file',
      area: typeof saved.area === 'string' ? saved.area : '',
      autoOffline: saved.autoOffline !== false,
      prefetch: saved.prefetch === true,
    };
  } catch {
    return { key: '', domain: '', mode: 'file', area: '', autoOffline: true, prefetch: false };
  }
}

function boundsText(box) {
  return box.map(n => n.toFixed(6)).join(',');
}

function reason(code) {
  if (/AUTH|KEY|DOMAIN|UNAUTHORIZED|FORBIDDEN/.test(code)) return '브이월드 인증키와 등록 서비스 URL을 확인하세요.';
  if (code === 'RATE_LIMIT') return '지도 서비스 요청이 많습니다. 잠시 뒤 다시 시도하세요.';
  if (code === 'SIZE_LIMIT') return '이 구역의 지도 용량이 큽니다. 더 작은 범위를 선택하세요.';
  if (code === 'INVALID_REQUEST') return '지도 요청 범위와 설정을 확인하세요.';
  return '지도 서버에 연결하거나 데이터를 읽을 수 없습니다.';
}

async function gateway(path, box, extra = {}, signal) {
  const url = new URL('/__tm/map/' + path, location.origin);
  url.search = new URLSearchParams({ bbox: boundsText(box), ...extra }).toString();
  const response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit' });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.gatewayError) {
    const code = data?.gatewayError || (response.status === 401 || response.status === 403
      ? (path === 'vworld' ? 'AUTH_ERROR' : 'UPSTREAM_ERROR') : 'UPSTREAM_ERROR');
    throw new Error(path === 'offline' && code === 'AUTH_ERROR' ? reason('UPSTREAM_ERROR') : reason(code));
  }
  return data;
}

function pack(features, attribution) {
  return { type: 'FeatureCollection', features, attribution };
}

function building(feature) {
  if (!['Polygon', 'MultiPolygon'].includes(feature?.geometry?.type)) return null;
  const p = feature.properties ?? {};
  const height = p.height ?? p.buld_hg ?? p.buldhg ?? p.heit;
  const levels = p['building:levels'] ?? p.grnd_flr_cnt ?? p.grndflrcnt ?? p.grndFlrCnt;
  return { type: 'Feature', geometry: feature.geometry,
    properties: { kind: 'building', height, 'building:levels': levels } };
}

export function vworldPage(data) {
  const result = data?.response;
  if (result?.status === 'NOT_FOUND') return { features: [], pages: 0 };
  if (result?.status !== 'OK') throw new Error(reason(String(result?.error?.code ?? '').toUpperCase()));
  const features = result.result?.featureCollection?.features;
  if (!Array.isArray(features)) throw new Error(reason('UPSTREAM_ERROR'));
  return { features, pages: Number(result.page?.total) || 1 };
}

async function liveFeatures(config, box, signal, check = false) {
  const features = [];
  for (let page = 1; page <= 4; page++) {
    const input = await gateway('vworld', box, {
      key: config.key, domain: config.domain, page, check: String(check),
    }, signal);
    const result = vworldPage(input);
    if (check) break;
    features.push(...result.features.map(building).filter(Boolean));
    if (page >= result.pages || !result.features.length) break;
  }
  return pack(features, '브이월드(VWorld)');
}

function osmPoints(input) {
  if (!Array.isArray(input)) return [];
  return input.map(point => normalCenter(point?.lat, point?.lon)).filter(Boolean)
    .map(point => [point.lon, point.lat]);
}

function identical(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}

function closed(points) {
  return points.length >= 4 && identical(points[0], points.at(-1));
}

function rings(lines) {
  const remaining = lines.filter(line => line.length >= 2);
  const result = [];
  while (remaining.length) {
    let path = remaining.shift();
    while (!closed(path)) {
      const end = path.at(-1);
      const index = remaining.findIndex(line => identical(line[0], end) || identical(line.at(-1), end));
      if (index === -1) break;
      const [line] = remaining.splice(index, 1);
      const next = identical(line[0], end) ? line : line.slice().reverse();
      path = path.concat(next.slice(1));
    }
    if (closed(path)) result.push(path);
  }
  return result;
}

function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function osmKind(tags) {
  if (tags?.building && tags.building !== 'no') return 'building';
  return tags?.footway === 'sidewalk' ? 'sidewalk' : null;
}

function osmFeature(kind, tags, type, coordinates) {
  return { type: 'Feature', geometry: { type, coordinates }, properties: {
    kind, height: tags.height, 'building:levels': tags['building:levels'], width: tags.width,
  }};
}

export function overpassFeatures(data) {
  if (!Array.isArray(data?.elements) || data.remark) throw new Error(reason('UPSTREAM_ERROR'));
  const features = [];
  const used = new Set();
  for (const element of data.elements) {
    const kind = osmKind(element.tags);
    if (element.type !== 'relation' || !kind || !Array.isArray(element.members)) continue;
    const outer = rings(element.members.filter(member => member.role === 'outer').map(member => osmPoints(member.geometry)));
    const inner = rings(element.members.filter(member => member.role === 'inner').map(member => osmPoints(member.geometry)));
    if (!outer.length) continue;
    const polygons = outer.map(ring => [ring, ...inner.filter(hole => contains(ring, hole[0]))]);
    features.push(osmFeature(kind, element.tags, 'MultiPolygon', polygons));
    for (const member of element.members) if (member.type === 'way') used.add(kind + '/' + member.ref);
  }
  for (const element of data.elements) {
    const kind = osmKind(element.tags);
    if (element.type !== 'way' || !kind || used.has(kind + '/' + element.id)) continue;
    const points = osmPoints(element.geometry);
    if (kind === 'building' || element.tags.area === 'yes') {
      if (closed(points)) features.push(osmFeature(kind, element.tags, 'Polygon', [points]));
    } else if (points.length >= 2) {
      features.push(osmFeature(kind, element.tags, 'LineString', points));
    }
  }
  const result = pack(features, '© OpenStreetMap contributors');
  const base = data.osm3s?.timestamp_osm_base;
  if (typeof base === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(base) && Number.isFinite(Date.parse(base))) {
    result.osmBase = new Date(base).toISOString();
  }
  return result;
}

function offlineDatabase() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('carrot-tm-offline-areas', 2);
    open.onupgradeneeded = event => {
      const store = event.oldVersion < 1 ? open.result.createObjectStore('areas', { keyPath: 'id' })
        : open.transaction.objectStore('areas');
      store.createIndex('autoSavedAt', 'autoSavedAt');
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('지도 파일 저장소를 열 수 없습니다.'));
  });
}

async function areas(action, value) {
  const db = await offlineDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const txn = db.transaction('areas', action === 'list' ? 'readonly' : 'readwrite');
      const store = txn.objectStore('areas');
      const request = action === 'list' ? store.getAll() : action === 'save' ? store.put(value) : store.delete(value);
      txn.oncomplete = () => resolve(request.result);
      txn.onabort = txn.onerror = () => reject(txn.error);
    });
  } finally {
    db.close();
  }
}

// Adding a downloaded area and expiring older automatic entries are one operation.
async function saveAutomaticArea(entry, signal, protectedIds) {
  const db = await offlineDatabase();
  try {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    return await new Promise((resolve, reject) => {
      const txn = db.transaction('areas', 'readwrite');
      const store = txn.objectStore('areas');
      const removed = [];
      let inserted = false;
      const abort = () => { try { txn.abort(); } catch {} };
      signal.addEventListener('abort', abort, { once: true });
      const existing = store.getKey(entry.id);
      existing.onsuccess = () => {
        if (existing.result !== undefined) return;
        store.add(entry);
        inserted = true;
        const keys = store.index('autoSavedAt').getAllKeys();
        keys.onsuccess = () => {
          const count = keys.result.length - automaticAreaLimit;
          if (count <= 0) return;
          for (const id of keys.result) {
            if (id === entry.id || protectedIds.includes(id)) continue;
            store.delete(id);
            removed.push(id);
            if (removed.length >= count) break;
          }
        };
      };
      txn.oncomplete = () => {
        signal.removeEventListener('abort', abort);
        resolve({ inserted, removed });
      };
      txn.onabort = () => {
        signal.removeEventListener('abort', abort);
        reject(txn.error ?? new DOMException('Cancelled', 'AbortError'));
      };
    });
  } finally {
    db.close();
  }
}

function uiCenter(lat, lon) {
  return lat.trim() && lon.trim() ? normalCenter(Number(lat), Number(lon)) : null;
}

class NetworkMaps {
  constructor(onMap) {
    this.onMap = onMap;
    this.options = storedSettings();
    this.downloads = [];
    this.libraryReady = false;
    this.prefetchRequest = null;
    this.nextPrefetch = -Infinity;
    this.prefetchFailures = 0;
    this.motionOrigin = null;
    this.direction = null;
    this.skippedAreas = [];
    this.nextPrefetchCheck = -Infinity;
    this.fix = null;
    this.followDownloadPosition = true;
    this.shownDownloadFix = null;
    this.live = null;
    this.manualArea = null;
    this.autoArea = null;
    this.parsedAreas = new Map();
    this.nextAreaCheck = -Infinity;
    this.lastRequested = null;
    this.lastAt = -Infinity;
    this.failures = 0;
    this.fields = Object.fromEntries([
      'vworldKey', 'vworldDomain', 'vworldCheck', 'vworldStatus', 'vworldLiveStatus',
      'mapDownloadLat', 'mapDownloadLon', 'mapDownloadSize', 'mapDownloadStatus', 'mapDownloadSource',
      'offlineAreaDates', 'mapNetworkMode', 'mapDownloadHere', 'mapDownload', 'offlineMaps', 'offlineMapDelete',
      'offlineAuto', 'offlineActiveStatus', 'offlinePrefetch', 'offlinePrefetchStatus',
    ].map(id => [id, document.getElementById(id)]));
    const f = this.fields;
    f.vworldKey.value = this.options.key;
    f.vworldDomain.value = this.options.domain;
    f.mapNetworkMode.value = this.options.mode;
    f.offlineAuto.checked = this.options.autoOffline;
    f.offlinePrefetch.checked = this.options.prefetch;
    f.offlinePrefetch.addEventListener('change', () => {
      this.options.prefetch = f.offlinePrefetch.checked;
      this.cancelPrefetch();
      if (this.options.prefetch) {
        this.skippedAreas = [];
        this.options.autoOffline = true;
        f.offlineAuto.checked = true;
        this.selectMode('offline');
      } else {
        this.setText(f.offlinePrefetchStatus, '');
        this.persist();
      }
    });
    f.vworldCheck.addEventListener('click', () => this.check());
    f.mapNetworkMode.addEventListener('change', () => this.selectMode(f.mapNetworkMode.value));
    for (const field of [f.mapDownloadLat, f.mapDownloadLon]) {
      field.addEventListener('input', () => {
        this.followDownloadPosition = false;
        this.setText(f.mapDownloadSource, '직접 입력한 좌표로 받습니다.');
        if (f.mapDownloadStatus.textContent === downloadPositionHelp) this.setText(f.mapDownloadStatus, '');
      });
    }
    f.mapDownloadHere.addEventListener('click', () => this.usePosition());
    f.mapDownload.addEventListener('click', () => this.download());
    f.offlineMaps.addEventListener('change', () => this.selectArea(f.offlineMaps.value, { manual: true }));
    f.offlineAuto.addEventListener('change', () => {
      const automatic = f.offlineAuto.checked;
      if (!automatic) this.cancelPrefetch();
      if (!automatic && this.autoArea) {
        this.manualArea = this.autoArea;
        this.options.area = this.manualArea.id;
        this.drawDownloads();
      }
      this.options.autoOffline = automatic;
      this.autoArea = null;
      this.nextAreaCheck = -Infinity;
      this.persist();
      this.apply();
    });
    f.offlineMapDelete.addEventListener('click', () => this.deleteArea());
    this.refreshDownloads();
  }

  persist() {
    try { localStorage.setItem(settingsKey, JSON.stringify(this.options)); } catch {}
  }

  setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  keyOptions() {
    const key = this.fields.vworldKey.value.trim();
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) throw new Error('발급받은 브이월드 인증키를 입력하세요.');
    const input = this.fields.vworldDomain.value.trim();
    let domain = '';
    if (input) {
      let url;
      try { url = new URL(input); } catch {}
      if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash || input.length > 256) {
        throw new Error('등록 서비스 URL에 http:// 또는 https:// 주소를 입력하세요.');
      }
      domain = input;
    }
    const changed = this.options.key !== key || this.options.domain !== domain;
    if (changed) this.clearLive();
    Object.assign(this.options, { key, domain });
    if (changed) this.apply();
    this.persist();
    return { key, domain };
  }

  async check() {
    const f = this.fields;
    f.vworldCheck.disabled = true;
    try {
      const config = this.keyOptions();
      this.setText(f.vworldStatus, '브이월드 연결 확인 중…');
      const center = uiCenter(f.mapDownloadLat.value, f.mapDownloadLon.value) ?? initialCenter;
      await liveFeatures(config, range(center, 120), undefined, true);
      this.setText(f.vworldStatus, '브이월드 연결 확인 완료');
    } catch (error) {
      this.setText(f.vworldStatus, error instanceof Error ? error.message : reason('NETWORK_ERROR'));
    } finally {
      f.vworldCheck.disabled = false;
    }
  }

  clearLive() {
    this.request?.abort();
    this.request = null;
    this.live = null;
    this.lastRequested = null;
    this.lastAt = -Infinity;
    this.failures = 0;
    this.setText(this.fields.vworldLiveStatus, '');
  }

  selectMode(mode, activate = true) {
    const f = this.fields;
    if (mode === 'live') {
      try { this.keyOptions(); } catch (error) {
        f.mapNetworkMode.value = this.options.mode;
        this.setText(f.vworldStatus, error.message);
        return;
      }
    } else this.clearLive();
    if (mode !== 'offline') this.cancelPrefetch();
    this.options.mode = mode;
    this.autoArea = null;
    this.nextAreaCheck = -Infinity;
    f.mapNetworkMode.value = mode;
    this.persist();
    this.apply(activate);
  }

  mapForArea(area) {
    if (!area) return null;
    const map = this.parsedAreas.has(area) ? this.parsedAreas.get(area) : parseSceneryMap(area.data);
    this.parsedAreas.delete(area);
    this.parsedAreas.set(area, map);
    if (this.parsedAreas.size > parsedAreaLimit) this.parsedAreas.delete(this.parsedAreas.keys().next().value);
    return map;
  }

  showOfflineStatus() {
    const automatic = this.options.autoOffline;
    const area = automatic ? this.autoArea : this.manualArea;
    let text = '';
    if (this.options.mode === 'offline') {
      if (!this.downloads.length) text = '구역을 미리 받으면 저장한 지도를 표시할 수 있습니다.';
      else if (automatic && !this.fix) text = '콤마 위치 수신 대기 중';
      else if (area) text = (automatic ? '자동 표시 · ' : '수동 선택 · ') + area.name;
      else text = automatic ? '현재 위치에 저장한 지도가 없습니다.' : '표시할 구역을 선택하세요.';
    }
    this.setText(this.fields.offlineActiveStatus, text);
    const record = this.manualArea ?? (this.options.mode === 'offline' && automatic ? this.autoArea : null);
    const label = this.manualArea ? '선택한 구역' : '표시 중인 구역';
    this.setText(this.fields.offlineAreaDates, record?.dateLabel ? label + ' · ' + record.dateLabel : '');
  }

  apply(activate = false) {
    const mode = this.options.mode;
    this.showOfflineStatus();
    if (mode === 'file') {
      this.onMap(null, 'map', activate);
      return;
    }
    if (mode === 'live' && this.live) {
      this.onMap(this.live, 'vworld', activate);
      return;
    }
    const area = mode === 'offline' && this.options.autoOffline ? this.autoArea : this.manualArea;
    this.onMap(this.mapForArea(area), 'offline', activate);
  }

  updateOffline(now) {
    if (now < this.nextAreaCheck) return;
    this.nextAreaCheck = now + areaCheckInterval;
    const area = this.fix ? areaAt(this.downloads, this.autoArea, this.fix) : this.autoArea;
    if (area === this.autoArea) {
      this.showOfflineStatus();
      return;
    }
    this.autoArea = area;
    this.apply();
  }

  cancelPrefetch() {
    this.prefetchRequest?.abort();
    this.prefetchRequest = null;
    this.motionOrigin = null;
    this.direction = null;
  }

  observeMovement(fix, now) {
    const origin = this.motionOrigin;
    if (!origin || now - origin.at > 10000 || metresBetween(fix, origin) > 450) {
      this.motionOrigin = { ...fix, at: now };
      this.direction = null;
      return;
    }
    const distance = metresBetween(fix, origin);
    if (distance < 20) return;
    this.direction = {
      east: (fix.lon - origin.lon) * 111320 * Math.cos(fix.lat * Math.PI / 180) / distance,
      north: (fix.lat - origin.lat) * 111320 / distance,
    };
    this.motionOrigin = { ...fix, at: now };
  }

  prefetchCenter(fix) {
    const current = areaAt(this.downloads, null, fix);
    if (!this.direction) return current ? null : snapPosition(fix);
    const ahead = distance => offsetPosition(fix, this.direction.east * distance, this.direction.north * distance);
    const probe = ahead(300);
    if (!probe || (current && areaAt(this.downloads, null, probe))) return null;
    const target = ahead(current ? 450 : 250);
    return target ? snapPosition(target) : null;
  }

  updatePrefetch({ fix, enabled, speedMps, now }) {
    const status = this.fields.offlinePrefetchStatus;
    if (!this.options.prefetch) return;
    const savedMode = this.options.mode === 'offline' && this.options.autoOffline;
    if (!enabled || !savedMode || !fix || navigator.onLine === false) {
      this.cancelPrefetch();
      const message = navigator.onLine === false ? '인터넷 연결 대기 중' : !savedMode
        ? '저장한 지도의 자동 전환을 켜면 다음 구역을 받습니다.' : '실시간 주행 위치 대기 중';
      this.setText(status, message);
      return;
    }
    if (now < this.nextPrefetchCheck) return;
    this.nextPrefetchCheck = now + areaCheckInterval;
    if (!(speedMps >= 2)) {
      this.motionOrigin = null;
      this.direction = null;
      if (!this.prefetchRequest) this.setText(status, '주행 시작 대기 중');
      return;
    }
    this.observeMovement(fix, now);
    if (!this.libraryReady || this.prefetchRequest || this.fields.mapDownload.disabled || now < this.nextPrefetch) return;
    const center = this.prefetchCenter(fix);
    if (!center || areaAt(this.skippedAreas, null, center)) {
      this.setText(status, '주행 방향의 저장 구역을 확인하고 있습니다.');
      return;
    }
    this.nextPrefetch = now + prefetchInterval;
    this.fetchAutomaticArea(center);
  }

  skipArea(id, bounds) {
    this.skippedAreas = [{ id, bounds }, ...this.skippedAreas.filter(area => area.id !== id)].slice(0, 8);
  }

  async fetchAutomaticArea(center) {
    const request = new AbortController();
    this.prefetchRequest = request;
    const status = this.fields.offlinePrefetchStatus;
    this.setText(status, '주행 구역의 OpenStreetMap 지도 받는 중…');
    try {
      const box = range(center, automaticAreaRadius);
      const data = overpassFeatures(await gateway('offline', box, {}, request.signal));
      if (request.signal.aborted) return;
      const id = boundsText(box);
      if (!data.features.length) {
        this.skipArea(id, box);
        this.prefetchFailures = 0;
        this.setText(status, '이 구역에는 등록된 건물·보도가 없습니다.');
        return;
      }
      const saved = Date.now();
      const entry = { id, saved, autoSavedAt: saved, autoFetched: true, data,
        name: '자동 · ' + center.lat.toFixed(4) + ', ' + center.lon.toFixed(4) + ' · 500 m' };
      const indexed = indexArea(entry);
      this.mapForArea(indexed);
      const { inserted, removed } = await saveAutomaticArea(entry, request.signal,
        [this.autoArea?.id, this.manualArea?.id]);
      if (inserted) {
        for (const area of this.parsedAreas.keys()) {
          if (removed.includes(area.id)) this.parsedAreas.delete(area);
        }
        this.downloads = [indexed, ...this.downloads.filter(area => area.id !== entry.id && !removed.includes(area.id))];
        this.nextAreaCheck = -Infinity;
        this.drawDownloads();
      }
      if (request.signal.aborted) return;
      this.prefetchFailures = 0;
      this.setText(status, '주행 구역의 지도를 저장했습니다.');
    } catch (error) {
      if (request.signal.aborted) return;
      this.prefetchFailures = Math.min(4, this.prefetchFailures + 1);
      const delay = 30000 * 2 ** this.prefetchFailures;
      this.nextPrefetch = performance.now() + delay;
      this.setText(status, (error?.message || '지도를 받지 못했습니다.') + ' ' + Math.round(delay / 1000) + '초 뒤 다시 시도합니다.');
    } finally {
      if (this.prefetchRequest === request) this.prefetchRequest = null;
    }
  }

  update({ fix, enabled, now, speedMps }) {
    this.updatePrefetch({ fix, enabled, speedMps, now });
    this.fix = fix;
    this.syncDownloadPosition();
    if (enabled && this.options.mode === 'offline' && this.options.autoOffline) this.updateOffline(now);
    if (!enabled || this.options.mode !== 'live' || !this.options.key) {
      if (this.live || this.request) {
        this.clearLive();
        this.apply();
      }
      return;
    }
    if (!fix) {
      this.setText(this.fields.vworldLiveStatus, '콤마 위치 수신 대기 중');
      return;
    }
    const interval = Math.min(60000, refreshInterval * 2 ** this.failures);
    if (this.request || now - this.lastAt < interval ||
        (this.lastRequested && metresBetween(fix, this.lastRequested) < refreshDistance)) return;
    this.lastAt = now;
    const request = new AbortController();
    this.request = request;
    const { key, domain } = this.options;
    this.setText(this.fields.vworldLiveStatus, '브이월드 주변 지도 받는 중…');
    liveFeatures({ key, domain }, range(fix, liveBounds), request.signal).then(data => {
      if (this.request !== request) return;
      this.live = data.features.length ? parseSceneryMap(data) : null;
      this.lastRequested = fix;
      this.failures = 0;
      this.apply();
      this.setText(this.fields.vworldLiveStatus, this.live ? '브이월드 건물 ' + this.live.count.building + '개'
        : '이 구역에 브이월드 건물 데이터가 없습니다.');
    }).catch(error => {
      if (this.request !== request) return;
      this.live = null;
      this.failures = Math.min(3, this.failures + 1);
      this.apply();
      this.setText(this.fields.vworldLiveStatus, error.message);
    }).finally(() => {
      if (this.request === request) this.request = null;
    });
  }

  syncDownloadPosition(force = false) {
    if (!this.followDownloadPosition) return;
    const fix = this.fix;
    if (!force && fix?.lat === this.shownDownloadFix?.lat && fix?.lon === this.shownDownloadFix?.lon) return;
    const f = this.fields;
    const active = document.activeElement;
    if (!force && (active === f.mapDownloadLat || active === f.mapDownloadLon)) return;
    this.shownDownloadFix = fix;
    f.mapDownloadLat.value = fix ? fix.lat.toFixed(6) : '';
    f.mapDownloadLon.value = fix ? fix.lon.toFixed(6) : '';
    this.setText(f.mapDownloadSource, fix ? '콤마 현재 위치 · 자동 갱신' : '콤마 위치를 기다리는 중입니다.');
    if (fix && f.mapDownloadStatus.textContent === downloadPositionHelp) this.setText(f.mapDownloadStatus, '');
  }

  usePosition() {
    this.followDownloadPosition = true;
    this.syncDownloadPosition(true);
    if (!this.fields.mapDownload.disabled) this.setText(this.fields.mapDownloadStatus, '');
  }

  drawDownloads() {
    const f = this.fields;
    const placeholder = new Option('저장한 지도 선택', '');
    f.offlineMaps.replaceChildren(placeholder, ...this.downloads.map(entry => new Option(entry.name, entry.id)));
    f.offlineMaps.value = this.options.area;
    f.offlineMapDelete.disabled = !f.offlineMaps.value;
  }

  async refreshDownloads() {
    try {
      this.downloads = (await areas('list')).map(indexArea).sort((a, b) => b.saved - a.saved);
      this.libraryReady = true;
      this.selectArea(this.options.area, { activate: false });
    } catch {
      this.setText(this.fields.mapDownloadStatus, '저장한 지도 목록을 읽을 수 없습니다.');
    }
  }

  selectArea(id, { activate = true, manual = false } = {}) {
    const selected = this.downloads.find(entry => entry.id === id) ?? null;
    this.manualArea = selected;
    this.options.area = selected?.id ?? '';
    if (manual && selected) {
      this.cancelPrefetch();
      this.options.autoOffline = false;
      this.fields.offlineAuto.checked = false;
    }
    this.nextAreaCheck = -Infinity;
    this.drawDownloads();
    this.persist();
    if (selected && activate) this.selectMode('offline');
    else this.apply();
  }

  async download() {
    const f = this.fields;
    const center = this.followDownloadPosition
      ? normalCenter(this.fix?.lat, this.fix?.lon)
      : uiCenter(f.mapDownloadLat.value, f.mapDownloadLon.value);
    if (!center) {
      const message = this.followDownloadPosition
        ? downloadPositionHelp
        : '유효한 위도와 경도를 입력하세요.';
      this.setText(f.mapDownloadStatus, message);
      return;
    }
    const metres = Number(f.mapDownloadSize.value);
    if (!radiusOptions.includes(metres)) return;
    this.cancelPrefetch();
    f.mapDownload.disabled = true;
    this.setText(f.mapDownloadStatus, 'OpenStreetMap 주변 지도 받는 중…');
    try {
      const box = range(center, metres);
      const data = overpassFeatures(await gateway('offline', box));
      const id = boundsText(box);
      const entry = { id, saved: Date.now(), data, name: center.lat.toFixed(4) + ', ' +
        center.lon.toFixed(4) + ' · ' + metres + ' m' };
      const indexed = indexArea(entry);
      const map = this.mapForArea(indexed);
      await areas('save', entry);
      this.downloads = [indexed, ...this.downloads.filter(item => item.id !== id)];
      this.selectArea(id);
      this.setText(f.mapDownloadStatus, '저장 완료 · 건물 ' + map.count.building + '개 · 보도 ' + map.count.sidewalk + '개');
    } catch (error) {
      this.setText(f.mapDownloadStatus, error?.message || '지도를 저장할 수 없습니다.');
    } finally {
      f.mapDownload.disabled = false;
    }
  }

  async deleteArea() {
    const id = this.options.area;
    if (!id) return;
    this.cancelPrefetch();
    const selected = this.downloads.find(area => area.id === id);
    if (selected) this.skipArea(id, selected.bounds);
    this.fields.offlineMapDelete.disabled = true;
    try {
      await areas('delete', id);
      this.parsedAreas.delete(selected);
      this.downloads = this.downloads.filter(entry => entry.id !== id);
      if (this.autoArea?.id === id) this.autoArea = null;
      this.selectArea('', { activate: false });
      this.setText(this.fields.mapDownloadStatus, '저장한 지도를 지웠습니다.');
    } catch {
      this.drawDownloads();
      this.setText(this.fields.mapDownloadStatus, '저장한 지도를 지울 수 없습니다.');
    }
  }
}

export function connectNetworkMaps(onMap) {
  return new NetworkMaps(onMap);
}
