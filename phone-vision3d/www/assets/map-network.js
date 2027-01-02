import { surfaceRoad, markedCrossing, crossingPoint } from './surface-roads.mjs';
import { elevatedRoad, signalPoint } from './road-levels.mjs';
import { passageTags } from './passage-tags.js';
import { parseSceneryMap, buildingFacade } from './map-scenery.js';
import { sceneRank, areaMetadata, listAreas, readArea, saveArea, visitArea, deleteArea } from './map-store.js';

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
const parsedAreaLimit = 3;
function automaticAreaRadius(speedMps) {
  return speedMps >= 20 ? 700 : 500;
}
const cooldownKey = 'carrot-tm.overpass-cooldown';
let pauseUntil = 0;
let preferAsiaUntil = 0;

function prefetchDistance(speedMps) {
  return Math.max(250, Math.min(1400, speedMps * 30));
}

function prefetchInterval(speedMps) {
  return Math.max(8000, Math.min(20000, 250000 / speedMps));
}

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
  const base = entry.osmBase;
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
  // A cached pre-road area stays usable until a new one covers this fix.
  if (currentDepth >= savedAreaEdge && (sceneRank(current) === 2 || !current?.autoFetched)) return current;
  let next = null;
  let bestDepth = -Infinity;
  for (const area of downloads) {
    const depth = areaDepth(area, fix, longitudeScale);
    if (depth >= savedAreaEdge && current?.autoFetched && sceneRank(area) > sceneRank(current)) return area;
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
    // The 3D map is on unless its owner has said otherwise or uses another map.
    const chosen = saved.prefetchChosen === true || saved.mode === 'live' || saved.prefetch === true;
    if (!chosen) Object.assign(saved, { mode: 'offline', autoOffline: true, prefetch: true });
    return {
      prefetchChosen: chosen,
      key: typeof saved.key === 'string' ? saved.key : '',
      domain: typeof saved.domain === 'string' ? saved.domain : '',
      mode: ['live', 'offline'].includes(saved.mode) ? saved.mode : 'file',
      area: typeof saved.area === 'string' ? saved.area : '',
      autoOffline: saved.autoOffline !== false,
      prefetch: saved.prefetch === true,
    };
  } catch {
    return { key: '', domain: '', mode: 'offline', area: '', autoOffline: true, prefetch: true, prefetchChosen: false };
  }
}

function boundsText(box) {
  return box.map(n => n.toFixed(6)).join(',');
}

function reason(code) {
  if (/AUTH|KEY|DOMAIN|UNAUTHORIZED|FORBIDDEN/.test(code)) return '브이월드 인증키와 등록 서비스 URL을 확인하세요.';
  if (code === 'LOCAL_BUSY') return '이전 지도 요청을 마치는 중입니다. 잠시 후 다시 시도하세요.';
  if (code === 'RATE_LIMIT') return '지도 서비스 요청이 많습니다. 잠시 뒤 다시 시도하세요.';
  if (code === 'SIZE_LIMIT') return '이 구역의 지도 용량이 큽니다. 더 작은 범위를 선택하세요.';
  if (code === 'INVALID_REQUEST') return '지도 요청 범위와 설정을 확인하세요.';
  return '지도 서버에 연결하거나 데이터를 읽을 수 없습니다.';
}

async function gateway(path, box, extra = {}, signal) {
  const url = new URL('/__tm/map/' + path, location.origin);
  url.search = new URLSearchParams({ bbox: boundsText(box), ...extra }).toString();
  let response;
  try {
    response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit' });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    const error = new Error(reason('NETWORK_ERROR'));
    error.code = 'NETWORK_ERROR';
    throw error;
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.gatewayError) {
    let code = data?.gatewayError;
    if (!code) {
      if (response.status === 429) code = 'RATE_LIMIT';
      else if (path === 'vworld' && [401, 403].includes(response.status)) code = 'AUTH_ERROR';
      else code = response.status >= 500 || response.ok ? 'TEMPORARY' : 'UPSTREAM_ERROR';
    }
    const error = new Error(reason(path === 'offline' && code === 'AUTH_ERROR' ? 'UPSTREAM_ERROR' : code));
    error.code = code;
    const header = response.headers.get('Retry-After')?.trim();
    if (header) {
      const until = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
      if (Number.isFinite(until)) error.retryAt = until;
    }
    throw error;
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
  const points=[];
  for (const point of input) {
    if (!normalCenter(point?.lat,point?.lon)) return [];
    points.push([point.lon,point.lat]);
  }
  return points;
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

function waterTags(tags) {
  return tags && (tags.natural==="water" || tags.waterway==="riverbank" || tags.landuse==="reservoir") &&
    !tags.tunnel && !tags.indoor && !tags.covered && !tags.intermittent && Number(tags.layer??0)===0;
}

function osmKind(tags) {
  if (waterTags(tags)) return "water";
  if (buildingFacade(tags)) return 'building';
  return tags?.footway === 'sidewalk' ? 'sidewalk' : null;
}

function osmFeature(kind, tags, type, coordinates) {
  return { type: 'Feature', geometry: { type, coordinates }, properties: {
    kind, ...(kind==='building' ? {facade:buildingFacade(tags)} : {}),
    height: tags.height, 'building:levels': tags['building:levels'], width: tags.width,
  }};
}

const validPoint = p => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) < 85 && Math.abs(p.lon) <= 180;

import {accessPath,parkingKind} from "./facilities.mjs";
export function overpassFeatures(data,box) {
  const coast=[];
  if (!Array.isArray(data?.elements) || data.remark) throw new Error(reason('UPSTREAM_ERROR'));
  const features = [];
  const used = new Set();
  for (const element of data.elements) {
    const kind = osmKind(element.tags);
    if (element.type !== 'relation' || !kind || !Array.isArray(element.members)) continue;
    if (kind==="water" && (element.members.length>256 || element.members.some(m=>
      !["outer","inner"].includes(m.role) || !Array.isArray(m.geometry) || m.geometry.length<2 ||
      m.geometry.length>2048 || m.geometry.some(p=>!p || !validPoint(p))))) continue;
    const outer = rings(element.members.filter(member => member.role === 'outer').map(member => osmPoints(member.geometry)));
    const inner = rings(element.members.filter(member => member.role === 'inner').map(member => osmPoints(member.geometry)));
    if (!outer.length) continue;
    if(kind==="water" && [...outer,...inner].reduce((n,r)=>n+r.length-1,0)!==
        element.members.reduce((n,m)=>n+m.geometry.length-1,0)) continue;
    const polygons = outer.map(ring => [ring, ...inner.filter(hole => contains(ring, hole[0]))]);
    const visible = kind==="water" && box ? polygons.map(p=>localWater(p,box)).filter(Boolean) : polygons;
    if (visible.length) features.push(osmFeature(kind, element.tags, 'MultiPolygon', visible));
    for (const member of element.members) if (member.type === 'way') used.add(kind + '/' + member.ref);
  }
  for (const element of data.elements) {
    if(element.type==="node" && validPoint(element) && element.tags &&
        (element.tags.traffic_sign || element.tags["traffic_sign:forward"] || element.tags["traffic_sign:backward"])) {
      const tags=element.tags;
      const p={kind:"regulatory"};
      for(const key of ["traffic_sign","traffic_sign:forward","traffic_sign:backward","direction","maxspeed","maxspeed:conditional","access:conditional"])
        if(tags[key]!=null)p[key]=tags[key];
      features.push({type:"Feature",geometry:{type:"Point",coordinates:[element.lon,element.lat]},properties:p});
    }
    if(element.type==="node" && element.tags?.amenity==="parking_entrance" && validPoint(element) &&
       (element.tags.parking==="underground" || element.tags.location==="underground") &&
       element.tags.entrance!=="exit" && element.tags.parking_entrance!=="exit"){
      features.push({type:"Feature",geometry:{type:"Point",coordinates:[element.lon,element.lat]},properties:{kind:"garage"}});
      continue;
    }
    if(element.type==="node" && ["gate","lift_gate"].includes(element.tags?.barrier) && validPoint(element) &&
        !element.tags.indoor && !element.tags.tunnel && Number(element.tags.layer??0)===0 && Number(element.tags.level??0)===0){
      features.push({type:"Feature",geometry:{type:"Point",coordinates:[element.lon,element.lat]},properties:{kind:"gate"}});
      continue;
    }
    if(element.type==="node" && element.tags?.barrier==="toll_booth" && validPoint(element) &&
        !element.tags.tunnel && !element.tags.bridge && Number(element.tags.layer??0)===0){
      features.push({type:"Feature",geometry:{type:"Point",coordinates:[element.lon,element.lat]},properties:{kind:"toll"}});
      continue;
    }
    if(element.type==="node" && ["street_lamp","bus_stop"].includes(element.tags?.highway) && validPoint(element) &&
        !element.tags.tunnel && !element.tags.bridge && Number(element.tags.layer??0)===0){
      features.push({type:"Feature",geometry:{type:"Point",coordinates:[element.lon,element.lat]},
        properties:{kind:element.tags.highway==="bus_stop" ? "stop" : "lamp",height:element.tags.height,lit:element.tags.lit}});
      continue;
    }
    if (element.type === 'node' && element.tags?.man_made === 'bridge_pier' && validPoint(element)) {
      features.push({type:'Feature',geometry:{type:'Point',coordinates:[element.lon,element.lat]},properties:{man_made:'bridge_pier'}});
      continue;
    }
    if (element.type === 'node' && (crossingPoint(element.tags) || signalPoint(element.tags)) && validPoint(element)) {
      const properties = { highway: element.tags.highway };
      for (const key of ['crossing', 'crossing:markings', 'crossing:signals']) if (element.tags[key] != null) properties[key] = element.tags[key];
      features.push({type: 'Feature', geometry: {type: 'Point', coordinates: [element.lon, element.lat]}, properties});
      continue;
    }
    if (element.type !== 'way') continue;
    const tags=element.tags ?? {};
    const parking=parkingKind(tags);
    if(parking){
      const pts=osmPoints(element.geometry);
      if(pts.length<=48 && pts.length===element.geometry.length && closed(pts))
        features.push({type:"Feature",properties:{kind:parking},geometry:{type:"Polygon",coordinates:[pts]}});
      continue;
    }
    if(accessPath(tags)){
      const pts=osmPoints(element.geometry);
      if(pts.length>=2 && pts.length<=512 && pts.length===element.geometry.length)
        features.push({type:"Feature",properties:{kind:"access",width:tags.width,service:tags.service},
          geometry:{type:"LineString",coordinates:pts}});
      continue;
    }
    const detail=tags["area:highway"]==="traffic_island" ? "island" :
      tags.man_made==="embankment" ? "bank" : ["rail","light_rail","tram"].includes(tags.railway) ? "track" : "";
    if(detail){
      const pts=osmPoints(element.geometry);
      if(!tags.tunnel && !tags.bridge && !tags.covered && !tags.disused && !tags.construction &&
         Number(tags.layer??0)===0 && pts.length>=2 && pts.length<=512 && pts.length===element.geometry.length &&
         (detail!=="island" || closed(pts))) features.push({type:"Feature",properties:{kind:detail},
        geometry:detail==="island"?{type:"Polygon",coordinates:[pts]}:{type:"LineString",coordinates:pts}});
      continue;
    }
    if(tags.natural==='coastline') { coast.push(element.geometry); continue; }
    if (element.id!=null && used.has('water/'+element.id)) continue;
    if (waterTags(tags)) {
      const points=osmPoints(element.geometry);
      if (points.length<=2048 && points.length>=4 && points.length===element.geometry.length && closed(points))
        features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[points]},properties:{kind:'water'}});
      continue;
    }
    if (["river","stream","canal"].includes(tags.waterway)) {
      const width=Number(String(tags.width??"").replace(/\s*m$/,""));
      const points=osmPoints(element.geometry);
      if (width>=1 && width<=150 && !tags.tunnel && !tags.covered && !tags.intermittent &&
          !tags.bridge && !tags.indoor && Number(tags.layer??0)===0 && points.length>=2 &&
          points.length<=512 && points.length===element.geometry.length)
        features.push({type:"Feature",geometry:{type:"LineString",coordinates:points},
          properties:{kind:"water",width}});
      continue;
    }
    if (tags.road_marking==='stop_line') {
      const points=osmPoints(element.geometry);
      if (points.length>=2 && points.length===element.geometry.length && !tags.bridge && !tags.tunnel &&
          !tags.indoor && tags.area!=='yes' && String(tags.layer??0)==='0')
        features.push({type:'Feature',geometry:{type:'LineString',coordinates:points},
          properties:{road_marking:'stop_line'}});
      continue;
    }
    if (["guard_rail","jersey_barrier"].includes(tags.barrier) || tags.barrier==='retaining_wall' || tags.barrier==='noise_barrier' ||
        (tags.barrier==='wall' && tags.wall==='noise_barrier')) {
      const points=osmPoints(element.geometry);
      if (points.length>=2 && points.length===element.geometry.length && !tags.bridge && !tags.tunnel &&
          !tags.indoor && (tags.layer==null || String(tags.layer)==='0'))
        features.push({type:'Feature',geometry:{type:'LineString',coordinates:points},properties:{
          barrier:tags.barrier==='wall'?'noise_barrier':tags.barrier,height:tags.height,material:tags.material}});
      continue;
    }
    const passage = passageTags(element.tags);
    const deck = !passage && elevatedRoad(element.tags);
    if (passage || deck || surfaceRoad(element.tags) || markedCrossing(element.tags)) {
      const points = osmPoints(element.geometry);
      // Dropping an invalid vertex would manufacture a road linking both sides.
      if (points.length >= 2 && points.length === element.geometry.length) {
        const properties = {};
        const allowed = passage
          ? ['highway', 'tunnel', 'cutting', 'tunnel:name:ko', 'tunnel:name', 'name:ko', 'name', 'width', 'lanes', 'layer', 'oneway']
          : markedCrossing(element.tags) ? ['footway','crossing','crossing:markings','width']
          : ['highway','width','lanes','oneway','lanes:forward','lanes:backward','lanes:both_ways',
            'bus:lanes','bus:lanes:forward','bus:lanes:backward','bus:lanes:conditional',
            'bus:lanes:forward:conditional','bus:lanes:backward:conditional',
            'ref','destination:ref','turn:lanes','turn:lanes:forward','turn:lanes:backward',
            ...(deck ? ['bridge','layer','bridge:name:ko','bridge:name','name:ko','name'] : []),
            ...(element.tags.highway.endsWith('_link') ? ['destination:ko','destination'] : [])];
        for(const key of allowed) {
          if (element.tags[key] != null) properties[key] = element.tags[key];
        }
        features.push({type: 'Feature', geometry: {type: 'LineString', coordinates: points}, properties});
      }
      continue;
    }
    const kind = osmKind(element.tags);
    if (!kind || used.has(kind + '/' + element.id)) continue;
    const points = osmPoints(element.geometry);
    if (kind === 'building' || element.tags.area === 'yes') {
      if (closed(points)) features.push(osmFeature(kind, element.tags, 'Polygon', [points]));
    } else if (points.length >= 2) {
      features.push(osmFeature(kind, element.tags, 'LineString', points));
    }
  }
  const result = pack(features, '© OpenStreetMap contributors');
  result.surfaceRoads=true;
  for (const sea of coastPolygon(coast,box,true) ?? []) features.push({type:"Feature",properties:{kind:"water",marine:true},geometry:{type:"Polygon",coordinates:[sea]}});
  result.roadLevels=2;
  result.sceneRevision=1;
  const base = data.osm3s?.timestamp_osm_base;
  if (typeof base === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(base) && Number.isFinite(Date.parse(base))) {
    result.osmBase = new Date(base).toISOString();
  }
  return result;
}

function pauseForRetry(signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, 2000);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

function pausedError(until) {
  const seconds = Math.max(1, Math.ceil((until - Date.now()) / 1000));
  const error = new Error('지도 서버 요청을 잠시 쉽니다. ' + seconds + '초 후에 다시 받을 수 있습니다.');
  error.retryAt = until;
  return error;
}

async function offlineFeatures(box, signal, onRetry) {
  // The regional fallback has an Asia extract. Use it only within the Korean service area.
  const inKorea = box[0] >= 124 && box[2] <= 132.1 && box[1] >= 32.5 && box[3] <= 43.2;
  const providers = inKorea ? (Date.now() < preferAsiaUntil ? ['asia', 'coffee'] : ['coffee', 'asia']) : ['coffee'];
  for (const [i, provider] of providers.entries()) {
    try { pauseUntil = Math.max(pauseUntil, Number(localStorage.getItem(cooldownKey)) || 0); } catch {}
    if (Date.now() < pauseUntil) throw pausedError(pauseUntil);
    try {
      const raw = await gateway('offline', box, { provider }, signal);
      if (raw.remark || !Array.isArray(raw.elements)) {
        const error = new Error(reason('UPSTREAM_ERROR'));
        error.code = /rate.?limit|too many requests/i.test(raw.remark) ? 'RATE_LIMIT' : 'TEMPORARY';
        throw error;
      }
      const data = overpassFeatures(raw,box);
      preferAsiaUntil = provider === 'asia' ? Date.now() + 10 * 60 * 1000 : 0;
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error.code === 'RATE_LIMIT' || error.retryAt > Date.now()) {
        pauseUntil = Math.max(error.retryAt || 0, Date.now() + 60000);
        try { localStorage.setItem(cooldownKey, String(pauseUntil)); } catch {}
        throw pausedError(pauseUntil);
      }
      const transient = ['NETWORK_ERROR', 'TEMPORARY'].includes(error.code);
      if (!transient || i + 1 >= providers.length) throw error;
      onRetry();
      await pauseForRetry(signal);
    }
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
    this.lastPrefetch = -Infinity;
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
    this.pendingDisplay = null;
    this.readingDisplay = false;
    this.displayedArea = null;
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
    if(this.options.mode!=='offline'||!this.options.autoOffline) this.options.prefetch=false;
    f.offlinePrefetch.checked = this.options.prefetch;
    f.offlinePrefetch.addEventListener('change', () => {
      this.options.prefetch = f.offlinePrefetch.checked;
      this.options.prefetchChosen = true;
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
    // Opening a map file replaces the map for now. Only a deliberate choice of
    // source or a switch turned off keeps the automatic map away next time.
    f.mapNetworkMode.addEventListener('change', () => {
      this.options.prefetchChosen = true;
      this.selectMode(f.mapNetworkMode.value);
    });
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
      this.options.prefetchChosen = true;
      if (!automatic) this.stopAutomaticMaps();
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
    if (mode !== 'offline') this.stopAutomaticMaps();
    this.options.mode = mode;
    this.autoArea = null;
    this.nextAreaCheck = -Infinity;
    f.mapNetworkMode.value = mode;
    this.persist();
    this.apply(activate);
  }

  cacheMap(id, map) {
    this.parsedAreas.delete(id);
    this.parsedAreas.set(id, map);
    if (this.parsedAreas.size > parsedAreaLimit) {
      const oldest = [...this.parsedAreas.keys()].find(key => key !== id && key !== this.displayedArea?.id);
      this.parsedAreas.delete(oldest);
    }
    return map;
  }

  displayArea(area, activate) {
    const cached = this.parsedAreas.get(area?.id);
    if (cached || !area) {
      this.pendingDisplay = null;
      this.displayedArea = area;
      this.onMap(cached ? this.cacheMap(area.id, cached) : null, 'offline', activate);
      return;
    }
    if (this.pendingDisplay?.area === area) {
      this.pendingDisplay.activate ||= activate;
      return;
    }
    this.pendingDisplay = { area, activate };
    this.loadDisplay();
  }

  async loadDisplay() {
    if (this.readingDisplay) return;
    this.readingDisplay = true;
    try {
      while (this.pendingDisplay) {
        const pending = this.pendingDisplay;
        const { area } = pending;
        try {
          const entry = await readArea(area.id);
          if (this.pendingDisplay !== pending) continue;
          const map = parseSceneryMap(entry?.data);
          this.displayedArea = area;
          this.onMap(this.cacheMap(area.id, map), 'offline', pending.activate);
        } catch {
          if (this.pendingDisplay !== pending) continue;
          this.displayedArea = null;
          this.onMap(null, 'offline', pending.activate);
          this.setText(this.fields.mapDownloadStatus, '저장한 구역을 읽을 수 없습니다. 이 구역을 다시 받아 주세요.');
        }
        if (this.pendingDisplay === pending) this.pendingDisplay = null;
      }
    } finally {
      this.readingDisplay = false;
    }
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
    if (mode === 'file' || (mode === 'live' && this.live)) {
      this.pendingDisplay = null;
      this.displayedArea = null;
    }
    if (mode === 'file') {
      this.onMap(null, 'map', activate);
      return;
    }
    if (mode === 'live' && this.live) {
      this.onMap(this.live, 'vworld', activate);
      return;
    }
    const area = mode === 'offline' && this.options.autoOffline ? this.autoArea : this.manualArea;
    this.displayArea(area, activate);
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
    if (area?.autoFetched) visitArea(area.id, Date.now()).catch(() => {});
    this.apply();
  }

  stopAutomaticMaps() {
    this.cancelPrefetch();
    this.options.prefetch=false;
    this.fields.offlinePrefetch.checked=false;
    this.setText(this.fields.offlinePrefetchStatus,'');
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

  prefetchCenter(fix, speedMps) {
    const available=this.downloads.filter(a => sceneRank(a) === 2 || !a.autoFetched);
    const current = areaAt(available, null, fix);
    if (!this.direction) return current ? null : snapPosition(fix);
    const ahead = distance => offsetPosition(fix, this.direction.east * distance, this.direction.north * distance);
    if (!current) {
      const target = ahead(Math.min(automaticAreaRadius(speedMps) - 160, prefetchDistance(speedMps)));
      return target ? snapPosition(target) : null;
    }
    const lookahead = prefetchDistance(speedMps);
    const scale = 111320 * Math.cos(fix.lat * Math.PI / 180);
    // Start at the first uncovered section. A long lookahead must not jump across a short tile.
    for (let distance = 100; distance < lookahead + 100; distance += 100) {
      const probeDistance = Math.min(distance, lookahead);
      const probe = ahead(probeDistance);
      if (!probe) return null;
      if (available.some(area => areaDepth(area, probe, scale) >= savedAreaEdge)) continue;
      const target = ahead(Math.min(lookahead, probeDistance + automaticAreaRadius(speedMps) - 220));
      return target ? snapPosition(target) : null;
    }
    return null;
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
    if (!Number.isFinite(speedMps) || speedMps < 2) {
      this.motionOrigin = null;
      this.direction = null;
      // While stopped in drive, allow only the missing current area.
      // Unknown gear/speed must never start a request.
      if (!Number.isFinite(speedMps) || speedMps < 0) {
        if (!this.prefetchRequest) this.setText(status, '주행 시작 대기 중');
        return;
      }
    } else this.observeMovement(fix, now);
    if (!this.libraryReady || this.prefetchRequest || this.fields.mapDownload.disabled ||
        now < this.nextPrefetch || now - this.lastPrefetch < prefetchInterval(speedMps)) return;
    // At highway speeds two fixes usually establish heading before the first second has elapsed.
    if (!this.direction && speedMps >= 10 && now - this.motionOrigin.at < 1500) return;
    const center = this.prefetchCenter(fix, speedMps);
    if (!center) {
      this.setText(status, this.direction ? '앞쪽 구역은 이미 저장되어 있습니다.' :
        speedMps < 2 ? '현재 구역이 저장되어 있습니다.' : '주행 방향을 확인하고 있습니다.');
      return;
    }
    if (areaAt(this.skippedAreas, null, center)) {
      this.setText(status, '최근 조회했거나 지운 구역을 지나면 다음 지도를 받습니다.');
      return;
    }
    this.lastPrefetch = now;
    this.fetchAutomaticArea(center, automaticAreaRadius(speedMps));
  }

  skipArea(id, bounds) {
    this.skippedAreas = [{ id, bounds }, ...this.skippedAreas.filter(area => area.id !== id)].slice(0, 8);
  }

  async fetchAutomaticArea(center, radius) {
    const request = new AbortController();
    this.prefetchRequest = request;
    const status = this.fields.offlinePrefetchStatus;
    this.setText(status, '주변 지도를 받는 중…');
    const box = range(center, radius);
    try {
      const data = await offlineFeatures(box, request.signal, () =>
        this.setText(status, '지도 서버 응답이 늦어 다른 서버로 다시 요청합니다.'));
      if (request.signal.aborted) return;
      const id = boundsText(box);
      if (!data.features.length) {
        this.skipArea(id, box);
        this.prefetchFailures = 0;
        this.setText(status, '이 구역에는 등록된 도로·건물·보도가 없습니다.');
        return;
      }
      const saved = Date.now();
      const entry = { id, saved, autoSavedAt: saved, autoFetched: true, data,
        name: '자동 · ' + center.lat.toFixed(4) + ', ' + center.lon.toFixed(4) + ' · ' + radius + ' m' };
      const metadata = areaMetadata(entry);
      const indexed = indexArea(metadata);
      const map = parseSceneryMap(data);
      const { inserted, removed, full } = await saveArea(entry, metadata, request.signal, () =>
        [this.autoArea?.id, this.manualArea?.id, this.displayedArea?.id]);
      if (full) {
        this.skipArea(id, box);
        this.setText(status, '자동 저장 공간이 부족해 이 구역을 건너뜁니다.');
        return;
      }
      if (inserted) {
        for (const id of removed) this.parsedAreas.delete(id);
        this.cacheMap(entry.id, map);
        if(this.autoArea?.id===entry.id) this.autoArea=null;
        this.downloads = [indexed, ...this.downloads.filter(area => area.id !== entry.id && !removed.includes(area.id))];
        this.nextAreaCheck = -Infinity;
        this.drawDownloads();
      }
      if (request.signal.aborted) return;
      this.prefetchFailures = 0;
      this.setText(status, '주변 지도를 저장했습니다.');
    } catch (error) {
      if (request.signal.aborted) return;
      if (error?.name === 'QuotaExceededError') {
        this.skipArea(boundsText(box), box);
        this.setText(status, '휴대폰 저장 공간이 부족해 이 구역을 건너뜁니다.');
        return;
      }
      this.prefetchFailures = Math.min(4, this.prefetchFailures + 1);
      const delay = Math.max(30000 * 2 ** this.prefetchFailures, (error?.retryAt || 0) - Date.now());
      this.nextPrefetch = performance.now() + delay;
      this.setText(status, (error?.retryAt ? '지도 서버의 대기 시간입니다.' : error?.message || '지도를 받지 못했습니다.')
        + ' ' + Math.ceil(delay / 1000) + '초 뒤에 다시 시도합니다.');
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
      this.downloads = (await listAreas()).map(indexArea).sort((a, b) => b.saved - a.saved);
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
      this.stopAutomaticMaps();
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
      const data = await offlineFeatures(box, undefined, () =>
        this.setText(f.mapDownloadStatus, '지도 서버 응답이 늦어 다른 서버로 다시 요청합니다.'));
      const id = boundsText(box);
      const entry = { id, saved: Date.now(), data, name: center.lat.toFixed(4) + ', ' +
        center.lon.toFixed(4) + ' · ' + metres + ' m' };
      const metadata = areaMetadata(entry);
      const indexed = indexArea(metadata);
      const map = parseSceneryMap(data);
      await saveArea(entry, metadata);
      this.cacheMap(id, map);
      if (this.autoArea?.id === id) this.autoArea = indexed;
      this.downloads = [indexed, ...this.downloads.filter(item => item.id !== id)];
      this.selectArea(id);
      this.setText(f.mapDownloadStatus, '저장 완료 · 도로 ' + map.count.road + '개 · 건물 ' + map.count.building + '개 · 보도 ' + map.count.sidewalk + '개 · 횡단보도 ' + map.count.crossing + '개');
    } catch (error) {
      this.setText(f.mapDownloadStatus, error?.name === 'QuotaExceededError' ? '휴대폰 저장 공간이 부족합니다.'
        : error?.message || '지도를 저장할 수 없습니다.');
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
      await deleteArea(id);
      this.parsedAreas.delete(id);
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


// OSM coastline has water on its right. Close unambiguous directed
// shorelines along the clockwise edges of the requested map, never across land.
export function coastPolygon(lines,box,all=false) {
  if (!lines.length || lines.length>128 || !box?.every(Number.isFinite)) return null;
  const [w,s,e,n]=box;
  if (!(w<e && s<n)) return null;
  const parts=[];
  let total=0;
  const same=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-9;
  for(const raw of lines){
    if(!Array.isArray(raw) || (total+=raw.length)>6000 || raw.some(p=>!p||!validPoint(p)))return null;
    let current;
    for(let i=1;i<raw.length;i++){
      const x=raw[i-1].lon,y=raw[i-1].lat, dx=raw[i].lon-x,dy=raw[i].lat-y;
      let lo=0,hi=1;
      for(const [v,d,min,max] of [[x,dx,w,e],[y,dy,s,n]]){
        if(!d){if(v<min||v>max)hi=-1;continue;}
        const a=(min-v)/d,b=(max-v)/d;
        lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
      }
      if(lo>=hi)continue;
      const a=[x+lo*dx,y+lo*dy],b=[x+hi*dx,y+hi*dy];
      if(same(a,b))continue;
      if(!current || !same(current.at(-1),a)){
        if(parts.length>=128)return null;
        parts.push(current=[a]);
      }
      current.push(b);
    }
  }
  if(!parts.length)return null;
  const chains=[];
  while(parts.length){
    const path=parts.pop();
    for(;;){
      const i=parts.findIndex(p=>same(p[0],path.at(-1))||same(p.at(-1),path[0]));
      if(i<0)break;
      const next=parts.splice(i,1)[0];
      if(same(next[0],path.at(-1))) path.push(...next.slice(1));
      else path.unshift(...next.slice(0,-1));
    }
    if(path.length>2040||same(path[0],path.at(-1)))return null;
    chains.push(path);
  }
  const perimeter=([x,y])=>{
    const u=(x-w)/(e-w),v=(y-s)/(n-s);
    return v>1-1e-8?u:u>1-1e-8?2-v:v<1e-8?3-u:u<1e-8?3+v:NaN;
  };
  // Each outgoing shoreline must meet an incoming shoreline clockwise.
  // Multiple independent bays can enter the same tile.
  const ends=chains.flatMap(path=>[
    {path,start:true,d:perimeter(path[0])},{path,start:false,d:perimeter(path.at(-1))}
  ]).sort((a,b)=>a.d-b.d);
  const next=new Map();
  for(let i=0;i<ends.length;i++){
    const a=ends[i],b=ends[(i+1)%ends.length];
    if(!Number.isFinite(a.d)||a.start===b.start||(b.d-a.d+4)%4<1e-8)return null;
    if(!a.start)next.set(a.path,b.path);
  }
  const polygons=[],corners=[[w,n],[e,n],[e,s],[w,s]];
  while(next.size){
    const first=next.keys().next().value,ring=[];
    let path=first;
    do{
      ring.push(...path);
      const after=next.get(path);
      next.delete(path);
      const from=perimeter(path.at(-1)),to=perimeter(after[0]);
      for(let j=Math.floor(from)+1;j<(to<from?to+4:to);j++)ring.push(corners[j%4]);
      path=after;
    }while(path!==first);
    if(ring.length<3 || ring.length>2047)return null;
    ring.push(ring[0]);
    polygons.push(ring);
  }
  return all?polygons:polygons.length===1?polygons[0]:null;
}

// Clip large river relations before saving the automatic area. Apply the
// same rectangle to island holes and leave the original survey unchanged.
export function localWater(rings,box){
  const [w,s,e,n]=box;
  if(!(w<e&&s<n))return null;
  function clip(ring){
    let points=ring.slice(0,-1);
    for(const [axis,edge,sign] of [[0,w,1],[0,e,-1],[1,s,1],[1,n,-1]]){
      if(points.length<3)return null;
      const out=[];
      let a=points.at(-1);
      for(const b of points){
        const u=(a[axis]-edge)*sign,v=(b[axis]-edge)*sign;
        if((u<0&&v>0)||(u>0&&v<0)){
          const j=1-axis,hit=[];
          hit[axis]=edge;
          hit[j]=a[j]+(b[j]-a[j])*u/(u-v);
          out.push(hit);
        }
        if(v>=0)out.push(b);
        a=b;
      }
      points=out;
    }
    return points.length>=3?[...points,points[0]]:null;
  }
  const outer=clip(rings[0]);
  if(!outer)return null;
  return [outer,...rings.slice(1).map(clip).filter(Boolean)];
}
