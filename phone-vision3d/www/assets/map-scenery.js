import {nearLane, conflictsWithLane, surfaceRoad, roadWidth, roadSections, roadGeometry, markedCrossing, crossingGeometry} from './surface-roads.mjs';
import { passageTags } from './passage-tags.js';
import { PassageLayer } from './passage-layer.js';

const metresPerRadian = 6378137;
const radians = Math.PI / 180;
const maxFileBytes = 20 * 1024 * 1024;
const maxObjects = 18000;
const mapRange = 155;
const maxHeadingAge = 1800;

function validPosition(lon, lat) {
  return Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 &&
    Math.abs(lat) < 85;
}

function mercator(lon, lat) {
  return [metresPerRadian * lon * radians,
    metresPerRadian * Math.log(Math.tan(Math.PI / 4 + lat * radians / 2))];
}

function metres(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  const match = typeof value === 'string' && /^\s*(\d+(?:\.\d+)?)\s*(m|ft)?\s*$/i.exec(value);
  if (!match || !(Number(match[1]) > 0)) return null;
  return Number(match[1]) * (match[2]?.toLowerCase() === 'ft' ? 0.3048 : 1);
}

// Retain only a broad facade class when importing OSM. An open canopy
// or a below-ground structure must not become a wall across the road.
export function buildingFacade(properties) {
  const tag=key=>properties?.[key] ?? properties?.tags?.[key];
  const type=tag('building');
  if ((!type && tag('kind')!=='building') || tag('location')==='underground' ||
      Number(tag('layer'))<0 ||
      ['no','roof','canopy','carport','bridge','gate','underground_parking'].includes(type)) return null;
  if (['apartments','residential','house','detached','terrace','dormitory'].includes(type)) return 'home';
  if (['office','commercial','retail','hotel'].includes(type)) return 'office';
  if (['garage','garages','parking','warehouse','industrial','hangar','storage_tank'].includes(type)) return 'plain';
  return ['home','office','plain'].includes(tag('facade')) ? tag('facade') : 'neutral';
}

function buildingDetails(object,origin,properties,levels) {
  // Anchor tint to the world, not to the order of features within a tile.
  const x=Math.round(object.center[0]+origin[0]), y=Math.round(object.center[1]+origin[1]);
  object.shade=((x*37+y*79)%97+97)%97/97;
  object.levels=Number.isInteger(levels) && levels>=1 && levels<=100 &&
    object.height/levels>=1.6 && object.height/levels<=12 ? levels : Math.max(1,Math.round(object.height/3.3));
  object.facade=buildingFacade(properties);
}

function geometryKind(properties) {
  const p = properties || {};
  const tag = key => p[key] ?? p.tags?.[key];
  const type = tag('kind');
  if (buildingFacade(p)) return 'building';
  if (markedCrossing(p)) return 'crossing';
  if (surfaceRoad(p)) return 'road';
  if (type === 'sidewalk' || tag('footway') === 'sidewalk') return 'sidewalk';
  return null;
}

function pathCoordinates(values, closed) {
  if (!Array.isArray(values)) return null;
  const minimum = closed ? 3 : 2;
  const coordinates = [];
  for (const value of values) {
    if (!Array.isArray(value) || !validPosition(value[0], value[1])) return null;
    const last = coordinates.at(-1);
    if (last && last[0] === value[0] && last[1] === value[1]) continue;
    coordinates.push([value[0], value[1]]);
  }
  if (closed && coordinates.length && coordinates[0][0] === coordinates.at(-1)[0] &&
      coordinates[0][1] === coordinates.at(-1)[1]) coordinates.pop();
  return coordinates.length >= minimum ? coordinates : null;
}

function geometryParts(geometry, kind) {
  if ((kind==='road' || kind==='crossing') && !['MultiLineString','LineString'].includes(geometry?.type)) return [];
  switch (geometry?.type) {
    case 'Polygon': return [{ lines: geometry.coordinates, closed: true }];
    case 'MultiPolygon': return Array.isArray(geometry.coordinates)
      ? geometry.coordinates.map(lines => ({ lines, closed: true })) : [];
    case 'LineString': return kind !== 'building' ? [{ lines: [geometry.coordinates], closed: false }] : [];
    case 'MultiLineString': return kind !== 'building' && Array.isArray(geometry.coordinates)
      ? geometry.coordinates.map(line => ({ lines: [line], closed: false })) : [];
    default: return [];
  }
}

export function sceneryObject(kind, closed, rings, height, width) {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [x, y] of rings[0]) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    south = Math.min(south, y);
    north = Math.max(north, y);
  }
  if (east - west > 20000 || north - south > 20000) return null;
  if (closed && (!(east > west) || !(north > south))) return null;
  return { kind, closed, rings, height, width,
    center: [(west + east) / 2, (south + north) / 2],
    radius: Math.hypot(east - west, north - south) / 2,
  };
}

export function parseSceneryMap(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('GeoJSON FeatureCollection 파일이 필요합니다.');
  }
  const objects = [];
  const passages = [];
  const count = { building: 0, sidewalk: 0, passage: 0, road: 0, crossing: 0 };
  let roadPoints=0;
  let origin = null;
  let passagePoints = 0;
  for (const feature of data.features) {
    if (feature?.type !== 'Feature') continue;
    const p = feature.properties || {};
    const passage = passageTags(p);
    if (passage) {
      const geometry = feature.geometry;
      const parts = geometry?.type === 'LineString' ? [geometry.coordinates]
        : geometry?.type === 'MultiLineString' && Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
      for (const part of parts) {
        const points = pathCoordinates(part, false);
        if (!points) continue;
        passagePoints += points.length;
        if (passages.length >= 1500 || passagePoints > 24000) throw new Error('터널·절개지 좌표가 너무 많습니다. 구역을 나눠 가져오세요.');
        origin ??= mercator(...points[0]);
        passages.push({...passage, points});
        count.passage++;
      }
      continue;
    }
    const kind = geometryKind(p);
    if (!kind) continue;
    const tag = key => p[key] ?? p.tags?.[key];
    const levels = Number(tag('building:levels') ?? tag('levels'));
    const height = Math.min(250, Math.max(2.4,
      metres(tag('height')) ?? (levels > 0 && Number.isFinite(levels) ? levels * 3 : 7)));
    const width = Math.min(8, Math.max(0.65, metres(tag('width')) ?? 1.9));

    for (const { lines, closed } of geometryParts(feature.geometry, kind)) {
      if (!Array.isArray(lines) || !lines.length) continue;
      const paths = lines.map(line => pathCoordinates(line, closed));
      if (!paths[0]) continue;
      const centerLat = paths[0][0][1];
      origin ??= mercator(...paths[0][0]);
      const rings = paths.filter(Boolean).map(path => path.map(([lon, lat]) => {
        const [x, y] = mercator(lon, lat);
        return [x - origin[0], y - origin[1]];
      }));
      if (kind==='crossing') {
        const scale=Math.cos(centerLat*radians), path=rings[0];
        if (path.length>48) continue;
        let length=0;
        for(let i=1;i<path.length;i++) length+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])*scale;
        if (length<1.6 || length>65) continue;
        const span=Math.min(7,Math.max(1.6,metres(tag('width'))??3.4));
        const cross=sceneryObject('crossing',false,[path],0,span/scale);
        if(cross) {
          if (objects.length>=maxObjects) throw new Error('지도 구역을 줄여 주세요.');
          objects.push({...cross,step:.86/scale});
          count.crossing++;
        }
        continue;
      }
      if (kind==='road') {
        const scale=Math.cos(centerLat*radians);
        const width=roadWidth(p)/scale;
        const sections=roadSections(rings[0],scale);
        if(sections.length) count.road++;
        for(const section of sections){
          roadPoints+=section.length;
          if (roadPoints>85000 || objects.length>=maxObjects) throw new Error('도로가 너무 많습니다. 더 작은 구역을 사용하세요.');
          const road=sceneryObject('road',false,[section],0,width);
          if (road) objects.push(road);
        }
        continue;
      }
      const object = sceneryObject(kind, closed, rings, height, width / Math.cos(centerLat * radians));
      if (!object) continue;
      if (kind==='building') buildingDetails(object,origin,p,levels);
      objects.push(object);
      count[kind]++;
      if (objects.length > maxObjects) throw new Error('건물·보도가 너무 많습니다. 주행할 구역을 나눠 가져오세요.');
    }
  }
  if (!objects.length && !passages.length) throw new Error('도로·건물·보도 또는 차량용 터널·절개지 좌표를 찾지 못했습니다.');
  return {
    origin, objects, passages, count,
    attribution: typeof data.attribution === 'string' ? data.attribution.trim().slice(0, 110) : '',
  };
}

function freshPosition(lon, lat, age) {
  return validPosition(lon, lat) && (lat !== 0 || lon !== 0) && age >= 0 && age < maxHeadingAge;
}

export function mapPosition(nav, navAge, vehicle, vehicleAge, independentOnly = false) {
  const v = nav?.vehicle;
  if (nav?.connected && v?.present && freshPosition(v.longitude, v.latitude, navAge)) {
    return { lat: v.latitude, lon: v.longitude };
  }
  if (!independentOnly && freshPosition(vehicle?.xPosLon, vehicle?.xPosLat, vehicleAge)) {
    return { lat: vehicle.xPosLat, lon: vehicle.xPosLon };
  }
  return null;
}

export function mapPose(nav, navAge, vehicle, vehicleAge, speed) {
  const v = nav?.vehicle;
  let lon, lat, heading, age, source;
  if (nav?.connected && v?.present && v.headingValid !== false && Number.isFinite(v.headingDeg) &&
      freshPosition(v.longitude, v.latitude, navAge)) {
    ({ longitude: lon, latitude: lat, headingDeg: heading } = v);
    age = navAge;
    source = 'navigation';
  } else if (Number.isFinite(vehicle?.xPosAngle) && vehicle.positionHeadingValid !== false &&
      freshPosition(vehicle.xPosLon, vehicle.xPosLat, vehicleAge)) {
    ({ xPosLon: lon, xPosLat: lat, xPosAngle: heading } = vehicle);
    age = vehicleAge;
    source = 'carrotMan';
  } else {
    return null;
  }
  if (heading < 0 || heading > 360) return null;
  const course = heading * radians;
  const scale = Math.cos(lat * radians);
  const distance = Math.max(0, Number.isFinite(speed) ? speed : 0) * Math.min(age, 800) / 1000 / scale;
  const [x, y] = mercator(lon, lat);
  return { lat, lon, heading, source,
    x: x + Math.sin(course) * distance, y: y + Math.cos(course) * distance, course, scale };
}

function fillPath(path, points, center) {
  path.moveTo(points[0][0] - center[0], points[0][1] - center[1]);
  for (let i = 1; i < points.length; i++) path.lineTo(points[i][0] - center[0], points[i][1] - center[1]);
  path.closePath();
}

function footprint(engine, item) {
  const shape = new engine.Shape();
  fillPath(shape, item.rings[0], item.center);
  for (const ring of item.rings.slice(1)) {
    const hole = new engine.Path();
    fillPath(hole, ring, item.center);
    shape.holes.push(hole);
  }
  return new engine.ShapeGeometry(shape, 1);
}

// Only footprint and (when supplied) height come from the map. Repeated
// window bays are a distance-faded material, not individual detected windows.
// Keep one draw per building and no third-party textures.
function facadeMaterial(material) {
  const night={value:0};
  material.userData.night=night;
  material.onBeforeCompile=shader=>{
    shader.uniforms.streetNight=night;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 elevation;\nvarying vec4 bay;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nbay=elevation;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec4 bay;\nuniform float streetNight;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 aa = clamp(fwidth(bay.xy)*0.62, 0.006, 0.32);
        vec2 cell = abs(fract(bay.xy) - vec2(.50,.55));
        bool office=abs(bay.z-1.)<.25;
        bool home=abs(bay.z-2.)<.25;
        bool plain=bay.z>2.5;
        vec2 pane=office ? vec2(.453,.37) : (home ? vec2(.31,.27) : vec2(.36,.28));
        vec2 gate=1.0-smoothstep(pane-aa,pane+aa,cell);
        float detail=1.0-smoothstep(.11,.31,max(aa.x,aa.y));
        float panels=plain ? 0. : gate.x*gate.y*detail;
        float lip=(1.0-smoothstep(.03,.06+aa.y,abs(fract(bay.y)-.11)))*detail;
        float trim=(1.0-smoothstep(.012,.022+aa.x,cell.x))*detail;
        float wallMask=step(0.0,bay.y);
        float sheen=.86+.20*fract(bay.y);
        vec3 glazing=office ? vec3(.39,.56,.72) : vec3(.46,.54,.63);
        vec3 tint=mix(vec3(1.), glazing*sheen,panels*(1.-.45*trim));
        diffuseColor.rgb *= mix(vec3(1.), tint*(1.-(home ? .19 : .09)*lip),wallMask);
        float glow=0.;
        if (streetNight>0. && wallMask>0. && panels>0.) {
          // Subdued decorative light. Stable per bay, tile and frame.
          vec2 windowId=floor(bay.xy);
          float key=fract(dot(windowId,vec2(.4173,.6917))+bay.w);
          float lit=step(.75,fract(key*(key+4.13)));
          glow=lit*panels*(1.-.66*trim)*(.54+.46*bay.w);
        }
      `)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(.145,.104,.066)*glow;
      `);
  };
  material.customProgramCacheKey=()=>"surrounding-wall-2";
  return material;
}

function buildingGeometry(engine, item, scale) {
  const positions = [];
  const colors = [], elevation=[];
  const y = item.height;
  const levels=item.levels ?? Math.max(1,Math.round(y/3.3));
  const kind=({office:1,home:2,plain:3})[item.facade] ?? 0;
  const shade=item.shade ?? .5;
  const red=.92+.16*shade, blue=1.05-.14*shade;
  const bayWidth=kind===1 ? 2.3 : kind===2 ? 3.2 : 2.65;
  const cap = footprint(engine, item);
  const capPosition = cap.getAttribute('position');
  const capIndex = cap.getIndex();
  for (let i = 0; i < (capIndex?.count ?? capPosition.count); i++) {
    const index = capIndex ? capIndex.getX(i) : i;
    positions.push(capPosition.getX(index), y, -capPosition.getY(index));
    colors.push(0.86, 0.91, 0.97);
    elevation.push(-1,-1,0,0);
  }
  cap.dispose();

  for (const ring of item.rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      const a = [ax - item.center[0], -(ay - item.center[1])];
      const b = [bx - item.center[0], -(by - item.center[1])];
      const bays=Math.max(1,Math.round(Math.hypot(ax-bx,ay-by)*scale/bayWidth));
      const orientation = 0.82 + 0.18 * Math.abs(ax - bx) / (Math.hypot(ax - bx, ay - by) || 1);
      for (const [point, top] of [[a, false], [b, false], [a, true], [b, false], [b, true], [a, true]]) {
        positions.push(point[0], top ? y : 0.02, point[1]);
        elevation.push(point===a ? 0 : bays,top ? levels : 0,kind,shade);
        const light = orientation * (top ? 1 : 0.73);
        colors.push(light*red, light, light*blue);
      }
    }
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute('position', new engine.Attribute(new Float32Array(positions), 3));
  geometry.setAttribute('elevation',new engine.Attribute(new Float32Array(elevation),4));
  geometry.setAttribute('color', new engine.Attribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

function sidewalkGeometry(engine, item) {
  // A diffuse GPS or an old footway must not cover the observed road.
  if (item.closed) return footprint(engine, item).rotateX(-Math.PI / 2).translate(0, -0.005, 0);
  const positions = [];
  const indices = [];
  const path = item.rings[0];
  const half = item.width / 2;
  for (let i = 0; i < path.length; i++) {
    const before = path[Math.max(0, i - 1)];
    const after = path[Math.min(path.length - 1, i + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy) || 1;
    const x = path[i][0] - item.center[0];
    const y = path[i][1] - item.center[1];
    positions.push(x - dy / length * half, -0.005, -(y + dx / length * half),
      x + dy / length * half, -0.005, -(y - dx / length * half));
    if (i) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute('position', new engine.Attribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
}

// Parsed tile arrays are immutable. Simulation replaces the array on each
// chunk change, so switching tiles also switches the index. Weak keys let
// the existing map cache evict everything without a separate lifecycle.
const grids=new WeakMap();
const cellSize=128;
function nearbyIndices(objects,x,y,radius) {
  if (objects.length<768 || !Number.isFinite(radius) || radius>2000) return null;
  let grid=grids.get(objects);
  if (!grid) {
    grid={cells:new Map(),large:[]};
    for(let i=0;i<objects.length;i++){
      const item=objects[i];
      // Oversized footprints can reach the camera from outside a cell.
      if (item.radius>cellSize) {grid.large.push(i);continue;}
      const [east,north]=item.center;
      const key=Math.floor(east/cellSize)+","+Math.floor(north/cellSize);
      let bucket=grid.cells.get(key);
      if (!bucket) grid.cells.set(key,bucket=[]);
      bucket.push(i);
    }
    grids.set(objects,grid);
  }
  const reach=radius+cellSize;
  const result=grid.large.slice();
  for(let u=Math.floor((x-reach)/cellSize);u<=Math.floor((x+reach)/cellSize);u++){
    for(let v=Math.floor((y-reach)/cellSize);v<=Math.floor((y+reach)/cellSize);v++){
      const bucket=grid.cells.get(u+","+v);
      if (bucket) for (const id of bucket) result.push(id);
    }
  }
  return result;
}

export class SceneryMapLayer {
  constructor(engine, scene) {
    this.engine = engine;
    this.passage = new PassageLayer(engine, scene);
    this.placed = new engine.Group();
    this.origin = new engine.Group();
    this.placed.add(this.origin);
    this.placed.visible = false;
    scene.add(this.placed);
    this.wall = facadeMaterial(new engine.StandardMaterial({ color: '#7a8796', roughness: 0.88,
      vertexColors: true, side: 2 }));
    this.crossing = new engine.BasicMaterial({color:'#ced5dc', side:2, transparent:true, opacity:.76, depthWrite:false});
    this.road = new engine.BasicMaterial({color: '#303943', vertexColors:true, side:2});
    this.sidewalk = new engine.BasicMaterial({color: '#626b75', side: 2});
    this.meshes = new Map();
    this.lastScan = -Infinity;
    this.badge = document.getElementById('mapShown');
  }

  use(map, source) {
    if (this.map === map && this.source === source) {
      this.pendingOfflineMap = null;
      return;
    }
    if (map && source === 'offline' && this.source === source &&
        (this.passage.state?.estimated || this.passage.state?.recovering)) {
      // A prefetch can complete during a loss. Keep the confirmed track and its
      // surroundings until the old map finishes its GPS correction.
      this.pendingOfflineMap = map;
      return;
    }
    this.pendingOfflineMap = null;
    this.map = map;
    this.passage.use(map?.passages);
    this.source = source;
    this.resetPose();
    this.removeMeshes();
  }

  get passageState() { return this.passage.state; }

  resetPose() {
    this.passage.reset();
    this.hidePose();
  }

  hidePose() {
    this.lastScan = -Infinity;
    this.pose = null;
    this.placed.visible = false;
    this.badge.hidden = true;
  }

  removeMeshes(keep = new Set()) {
    for (const [item, mesh] of this.meshes) {
      if (keep.has(item)) continue;
      this.origin.remove(mesh);
      mesh.geometry.dispose();
      this.meshes.delete(item);
    }
  }

  scan(pose, low, observedLeft) {
    const candidates = [];
    const x0 = pose.x - this.map.origin[0];
    const y0 = pose.y - this.map.origin[1];
    const sin = Math.sin(pose.course);
    const cos = Math.cos(pose.course);
    const range = low ? 115 : mapRange;
    const lane=nearLane(x0,y0,pose.course,pose.scale,observedLeft);
    const objects=this.map.objects;
    const nearby=nearbyIndices(objects,x0,y0,range/pose.scale);
    const count=nearby ? nearby.length : objects.length;
    for (let i=0;i<count;i++) {
      const order=nearby ? nearby[i] : i;
      const item=objects[order];
      const dx = (item.center[0] - x0) * pose.scale;
      const dy = (item.center[1] - y0) * pose.scale;
      const radius = item.radius * pose.scale;
      const forward = dx * sin + dy * cos;
      const distance = Math.hypot(dx, dy) - radius;
      if (forward + radius >= -18 && distance <= range) candidates.push({ item, distance, order });
    }
    candidates.sort((a, b) => a.distance - b.distance || a.order - b.order);
    const budget = { crossing:low?6:12, road: low ? 24 : 48, building: low ? 24 : 45, sidewalk: low ? 18 : 32 };
    const keep = new Set();
    for (const { item, distance } of candidates) {
      if (budget[item.kind] <= 0) continue;
      if (item.kind==="building" && distance<42 && conflictsWithLane(item,lane,2.15/pose.scale)) continue;
      budget[item.kind]--;
      keep.add(item);
    }
    this.removeMeshes(keep);
    for (const item of keep) {
      if (this.meshes.has(item)) continue;
      const building = item.kind === 'building';
      const road = item.kind === 'road';
      const crossing=item.kind==='crossing';
      const shape = building ? buildingGeometry : crossing ? crossingGeometry : road ? roadGeometry : sidewalkGeometry;
      const mesh = new this.engine.Mesh(shape(this.engine,item,pose.scale), building ? this.wall : crossing ? this.crossing : road ? this.road : this.sidewalk);
      mesh.name='surroundings-'+item.kind;
      if(road || item.kind==='sidewalk') mesh.renderOrder=-6;
      if(crossing) mesh.renderOrder=-1;
      mesh.position.set(item.center[0], 0, -item.center[1]);
      this.origin.add(mesh);
      this.meshes.set(item, mesh);
    }
  }

  update({ enabled, pose, now, dt, low, theme, trackPassage, motion, yawRate, observedLeft }) {
    if (!enabled || !this.map) {
      if (this.passage.active) this.passage.reset();
      this.hidePose();
      return;
    }
    let state = this.passage.update(trackPassage, pose, motion, yawRate, now, theme);
    if (this.pendingOfflineMap && !state?.estimated && !state?.recovering) {
      this.use(this.pendingOfflineMap, this.source);
      state = this.passage.update(trackPassage, pose, motion, yawRate, now, theme);
    }
    if (state && (state.estimated || state.held || state.recovering)) {
      const [x, y] = mercator(state.lon, state.lat);
      pose = {x, y, course: state.heading * radians, scale: Math.cos(state.lat * radians)};
    }
    if (!pose) {
      this.hidePose();
      return;
    }
    const previous = this.pose;
    const jumped = !previous || Math.hypot(pose.x - previous.x, pose.y - previous.y) * pose.scale > 24;
    if (jumped || state?.estimated || state?.recovering) {
      this.pose = {...pose};
      if (jumped) this.lastScan = -Infinity;
    } else {
      const alpha = 1 - Math.exp(-Math.min(0.12, dt) * 8);
      const turn = Math.atan2(Math.sin(pose.course - previous.course), Math.cos(pose.course - previous.course));
      previous.x += (pose.x - previous.x) * alpha;
      previous.y += (pose.y - previous.y) * alpha;
      previous.course += turn * alpha;
      previous.scale = pose.scale;
      previous.source = pose.source;
      previous.lat = pose.lat;
      previous.lon = pose.lon;
      previous.heading = pose.heading;
    }
    const local = this.pose;
    if (now - this.lastScan > 320) {
      this.scan(local, low, observedLeft);
      this.lastScan = now;
    }
    if (theme !== this.theme) {
      this.theme = theme;
      this.road.color.set(theme === 'light' ? '#77818d' : '#333b46');
      this.wall.userData.night.value=theme==='light' ? 0 : 1;
      this.wall.color.set(theme === 'light' ? '#b7bfcb' : '#647587');
      this.sidewalk.color.set(theme === 'light' ? '#d5d9dd' : '#465260');
    }
    this.placed.rotation.y = local.course;
    this.placed.scale.set(local.scale, 1, local.scale);
    this.origin.position.set(this.map.origin[0] - local.x, 0, local.y - this.map.origin[1]);
    this.placed.visible = this.meshes.size > 0;
    const alpha = state?.alpha ?? 1;
    for (const material of [this.wall, this.sidewalk, this.road]) {
      if (material.transparent !== (alpha < 1)) {
        material.transparent = alpha < 1;
        material.needsUpdate = true;
      }
      material.opacity = alpha;
    }
    this.crossing.opacity=alpha*(theme==='light' ? .78:.49);
    const badgeState = state || this.placed.visible ? this.source : 'empty';
    if (this.badge.dataset.state !== badgeState || this.attribution !== this.map.attribution) {
      this.badge.dataset.state = badgeState;
      this.attribution = this.map.attribution;
      this.badge.textContent = badgeState === 'simulation' ? '시뮬레이션 지도' : badgeState === 'demo' ? '지도 데모' : badgeState === 'empty' ? '이 구간의 지도 요소 없음'
        : this.attribution || '주변 도로·건물';
    }
    this.badge.hidden = false;
  }
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('carrot-tm-scenery', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('maps');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('지도를 저장할 수 없습니다.'));
  });
}

async function storedMap(action, value) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('maps', action === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('maps');
      const result = action === 'get' ? store.get('active') :
        action === 'put' ? store.put(value, 'active') : store.delete('active');
      transaction.oncomplete = () => resolve(result.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export function connectScenerySettings(onUse, onDemo) {
  const file = document.getElementById('mapFile');
  const clear = document.getElementById('clearMap');
  const demo = document.getElementById('mapDemo');
  const status = document.getElementById('mapStatus');
  let selected = null;
  let busy = false;
  let demoMap = null;
  let changed = false;

  function render(message) {
    file.disabled = busy;
    clear.disabled = busy || !selected;
    demo.disabled = busy;
    status.textContent = message ?? (selected
      ? selected.name + ' · 도로 ' + selected.map.count.road + '개 · 건물 ' + selected.map.count.building + '개 · 보도 ' + selected.map.count.sidewalk + '개 · 횡단보도 ' + selected.map.count.crossing + '개 · 터널·절개지 ' + selected.map.count.passage + '개'
      : '선택된 지도 파일 없음');
  }

  storedMap('get').then(value => {
    if (!value || changed) return;
    selected = { name: value.name, map: parseSceneryMap(value.text) };
    onUse(selected.map, false);
    render();
  }).catch(() => render());

  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen || busy) return;
    changed = true;
    busy = true;
    render('지도 파일 읽는 중…');
    let message;
    try {
      if (chosen.size > maxFileBytes) throw new Error('20 MB 이하 지도 파일을 선택하세요.');
      const text = await chosen.text();
      const map = parseSceneryMap(text);
      selected = { name: chosen.name, map };
      onUse(map, true);
      try {
        await storedMap('put', { name: chosen.name, text });
      } catch {
        message = '지도 사용 중 · 기기 저장 공간에 기록할 수 없습니다.';
      }
    } catch (error) {
      message = '지도 파일을 읽을 수 없습니다. ' + (error instanceof SyntaxError ? 'GeoJSON 형식을 확인하세요.' : error.message);
    } finally {
      busy = false;
      render(message);
    }
  });

  clear.addEventListener('click', async () => {
    if (busy || !selected) return;
    changed = true;
    busy = true;
    render('지도 지우는 중…');
    let message;
    try {
      await storedMap('delete');
      selected = null;
      onUse(null, false);
    } catch {
      message = '저장된 지도 파일을 지울 수 없습니다.';
    } finally {
      busy = false;
      render(message);
    }
  });

  demo.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    render('지도 데모 준비 중…');
    let message;
    try {
      if (!demoMap) {
        const response = await fetch('./demo/map-demo.geojson');
        if (!response.ok) throw new Error('demo map unavailable');
        demoMap = parseSceneryMap(await response.text());
      }
      onDemo(demoMap);
    } catch {
      message = '지도 데모를 열 수 없습니다.';
    } finally {
      busy = false;
      render(message);
    }
  });
  render();
}
