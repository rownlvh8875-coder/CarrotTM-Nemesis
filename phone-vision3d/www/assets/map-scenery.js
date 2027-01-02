import { themes } from './fsd-look.mjs';
import {waterGloss} from "./live-road.mjs";
import { structureNotice, RoadNet, RoadGuide, roadWay, signalPoint, deckPath, connectedDeck, deckGeometry, assignPiers, junctionPatches, crossingAcross } from './road-levels.mjs';
import {remainingBuild} from "./live-detail.mjs";
import { shadowDiffusion, glassPanels, frontageCode, wallFields, addWindows, shadeGeometry } from './scene-light.mjs';
import { goreGeometry, hatchGeometry } from './ramp-gore.mjs';
import {nearLane, conflictsWithLane, surfaceRoad, roadWidth, roadSections, roadGeometry, markedCrossing, crossingPoint, crossingGeometry} from './surface-roads.mjs';
import { addStreetLook, streetJoints, streetMouths } from './street-marks.mjs';
import { passageTags } from './passage-tags.js';
import {streetBands,streetHit} from "./live-finish.mjs";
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
  if (type==='water' || tag('natural')==='water') return !tag('tunnel') && !tag('covered') && !tag('indoor') && !tag('intermittent') && String(tag('layer')??0)==='0' ? 'water' : null;
  if (buildingFacade(p)) return 'building';
  if (tag('road_marking')==='stop_line') return !tag('bridge') && !tag('tunnel') &&
      !tag('indoor') && tag('area')!=='yes' && String(tag('layer')??0)==='0' ? 'crossing' : null;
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

// Bridges, the inside of junctions and crossings marked as points. They need the finished road net.
import {boothSite,boothShape,onAccess,garageAhead,facilityVisible} from "./facilities.mjs";
export function addRoadLevels(net, objects, count, crossingPoints = []) {
  streetJoints(net);
  for(const key of net.tolls?.keys()??[]){
    const site=boothSite(net,key);
    if(site && objects.length<maxObjects)objects.push({...sceneryObject("toll",false,[[site.point]],5.74,site.span),...site});
  }
  for (const way of net.ways) {
    if (!way.deck) continue;
    count.bridge++;
    const width = way.width / way.scale;
    for (const {path:section,prior,next,station} of connectedDeck(deckPath(net, way, way.scale), way.scale)) {
      const deck = objects.length < maxObjects && sceneryObject('deck', false, [section], 0, width);
      if (deck) objects.push({...deck, way,prior,next,station});
    }
  }
  for (const { point, radius, way } of junctionPatches(net)) {
    if (objects.length >= maxObjects) break;
    objects.push({ kind: 'patch', closed: false, rings: [[point]], height: 0, width: 0, way,
      center: point, radius: radius / way.scale });
  }
  for (const road of net.ways) for (const { gore, ramp } of road.joints) {
    if (!gore || objects.length + 1 >= maxObjects) continue;
    const ring = [...gore.map(e => e[0]), ...gore.map(e => e[1]).reverse()];
    for (const kind of ['gore', 'hatch']) objects.push({ ...sceneryObject(kind, true, [ring], 0, 0), edges: gore, way: ramp });
  }
  const lines = objects.filter(item => item.kind === 'crossing' && !item.stopLine);
  for (const point of crossingPoints) {
    const at = net.nodes.get(point.join())?.[0];
    const across = at && crossingAcross(net, point.join(), at.way.scale);
    if (!across || objects.length >= maxObjects) continue;
    const [x, y] = at.way.points[at.index], scale = at.way.scale;
    // The same crossing is often mapped both as a line and as a point.
    if (lines.some(item => Math.hypot(item.center[0] - x, item.center[1] - y) * scale < item.radius * scale + 4)) continue;
    const cross = sceneryObject('crossing', false, [across], 0, 3.4 / scale);
    if (!cross) continue;
    lines.push(cross);
    objects.push({...cross, step: .86 / scale, way: at.way});
    count.crossing++;
  }
}

function patchGeometry(engine, item) {
  const vertices = [0, -.0045, 0], colors = [1, 1, 1], lay = [0, 0, 0, 0], indices = [], scale = item.way?.scale ?? 1;
  for (let i = 0; i <= 20; i++) {
    const x = Math.cos(i * Math.PI / 10) * item.radius, y = Math.sin(i * Math.PI / 10) * item.radius;
    vertices.push(x, -.0045, -y);
    lay.push(x * scale, y * scale, 0, 0);
    colors.push(1, 1, 1);
    if (i) indices.push(0, i, i + 1);
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute('position', new engine.Attribute(new Float32Array(vertices), 3));
  geometry.setAttribute('color', new engine.Attribute(new Float32Array(colors), 3));
  geometry.setAttribute('lay', new engine.Attribute(new Float32Array(lay), 4));
  geometry.setAttribute('clear', new engine.Attribute(new Float32Array(lay.length / 4), 1));
  geometry.setIndex(indices);
  return geometry;
}

export function parseSceneryMap(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('GeoJSON FeatureCollection 파일이 필요합니다.');
  }
  const objects = [];
  const passages = [];
  const count = { building: 0, sidewalk: 0, passage: 0, road: 0, crossing: 0, bridge: 0 };
  const net = new RoadNet(), crossingPoints = [], signals = [], piers = [];
  const garageKeys=new Set(),entrances=[];
  const gates=new Set();
  for(const f of data.features)if(f?.properties?.kind==="garage" && f.geometry?.type==="Point" &&
      Array.isArray(f.geometry.coordinates) && garageKeys.size<64)garageKeys.add(f.geometry.coordinates.join());
  for(const f of data.features)if(f?.properties?.kind==="gate" && f.geometry?.type==="Point" &&
      Array.isArray(f.geometry.coordinates) && gates.size<256)gates.add(f.geometry.coordinates.join());
  let roadPoints=0;
  let origin = null;
  let passagePoints = 0, wallSections = 0;
  for (const feature of data.features) {
    if (feature?.type !== 'Feature') continue;
    const p = feature.properties || {};
    if (feature.geometry?.type === 'Point') {
      if(p.kind==="stop" && validPosition(...feature.geometry.coordinates) && (count.stop||0)<64) {
        const pos=mercator(...feature.geometry.coordinates);
        origin??=pos;
        const stop=sceneryObject("stop",false,[[[pos[0]-origin[0],pos[1]-origin[1]]]],3.1,.72);
        if(stop) {
          objects.push({...stop,barrier:"stop"});
          count.stop=(count.stop||0)+1;
        }
      }
      if(p.kind==="lamp" && validPosition(...feature.geometry.coordinates) && (count.lamp||0)<200) {
        const pos=mercator(...feature.geometry.coordinates);
        origin??=pos;
        const lamp=sceneryObject("lamp",false,[[[pos[0]-origin[0],pos[1]-origin[1]]]],
          Math.min(12,Math.max(3,metres(p.height)??7)),.18);
        if(lamp) {
          objects.push({...lamp,barrier:"lamp",lit:p.lit!=="no"});
          count.lamp=(count.lamp||0)+1;
        }
      }
      if(p.kind==="toll" && validPosition(...feature.geometry.coordinates)){
        net.tolls??=new Map();
        if(net.tolls.size<256)net.tolls.set(feature.geometry.coordinates.join(),true);
      }
      if(p.kind==="regulatory" && net.signs.size<512 && validPosition(...feature.geometry.coordinates)) {
        const key=feature.geometry.coordinates.join();
        net.signs.set(key,net.signs.has(key)?null:p);
      }
      if (p.man_made === 'bridge_pier' && piers.length < 128 && validPosition(...feature.geometry.coordinates)) piers.push(feature.geometry.coordinates);
      if (signalPoint(p) && validPosition(...feature.geometry.coordinates)) signals.push(feature.geometry.coordinates);
      if (crossingPoint(p) && validPosition(...feature.geometry.coordinates)) crossingPoints.push(feature.geometry.coordinates);
      continue;
    }
    if(["lot","stall","access","track","bank","island"].includes(p.kind)){
      const area=["lot","stall","island"].includes(p.kind), geo=feature.geometry;
      if((area ? geo.type!=="Polygon" || geo.coordinates?.length!==1 : geo.type!=="LineString") ||
         p.bridge || p.tunnel || Number(p.layer??0)!==0)continue;
      const raw=area ? geo.coordinates[0] : geo.coordinates;
      const points=pathCoordinates(raw,area);
      if(!points || points.length>512 || (area && (points.length>48 || raw[0].join()!==raw.at(-1).join())))continue;
      origin??=mercator(...points[0]);
      const scale=Math.cos(points[0][1]*radians);
      const line=points.map(point=>{const [x,y]=mercator(...point);return [x-origin[0],y-origin[1]]});
      if(p.kind==="access" && garageKeys.size)points.forEach((p,i)=>{
        if(garageKeys.delete(p.join()))entrances.push(line[i]);
      });
      const posts=p.kind==="access"?line.filter((_,i)=>gates.has(points[i].join())):[];
      for(const section of area?[line]:roadSections(line,scale)){
        if((count[p.kind]||0)>=128 || objects.length>=maxObjects)break;
        const item=sceneryObject(p.kind,area,[section],0,1);
        if(item && (!area || item.radius*scale<=(p.kind==="lot"?90:p.kind==="stall"?9:36))){
          if(p.kind==="access"){
            item.width=Math.max(2.5,Math.min(8,metres(p.width)??(p.service==="driveway"?3.8:5)))/scale;
            item.gates=section.filter(p=>posts.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<.001));
          }
          objects.push(item);count[p.kind]=(count[p.kind]||0)+1;
        }
      }
      continue;
    }
    let mappedWay = null;
    const drivable = roadWay(p);
    if (drivable && ['LineString', 'MultiLineString'].includes(feature.geometry?.type)) {
      const lines = feature.geometry.type === 'LineString' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
      for (const line of Array.isArray(lines) ? lines : []) {
        const points = pathCoordinates(line, false);
        if (!points) continue;
        origin ??= mercator(...points[0]);
        const added = net.add({...drivable, scale: Math.cos(points[0][1] * radians)}, points.map(([lon, lat]) => {
          const [x, y] = mercator(lon, lat);
          return [x - origin[0], y - origin[1]];
        }), points.map(point => point.join()));
        mappedWay ??= added;
      }
    }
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
    if (['retaining_wall','noise_barrier','guard_rail','jersey_barrier'].includes(p.barrier) && feature.geometry?.type==='LineString') {
      const path=pathCoordinates(feature.geometry.coordinates,false);
      if(!path || path.length>512 || p.bridge || p.tunnel || Number(p.layer ?? 0)!==0) continue;
      origin ??= mercator(...path[0]);
      const scale=Math.cos(path[0][1]*radians);
      const retaining=p.barrier==='retaining_wall';
      const lowRail=['guard_rail','jersey_barrier'].includes(p.barrier);
      const height=Math.min(lowRail?1.35:4,Math.max(.6,metres(p.height) ?? (lowRail?.86:retaining?1.6:2.7)));
      for(let j=1;j<path.length && wallSections<240 && objects.length<maxObjects;j++) {
        const [x,y]=mercator(...path[j-1]), [u,v]=mercator(...path[j]);
        const length=Math.hypot(u-x,v-y);
        if(length*scale<.4 || length*scale>500) continue;
        const dx=(v-y)*.13/(length*scale), dy=(x-u)*.13/(length*scale);
        const point=(t,k)=>[x-origin[0]+(u-x)*t+k*dx,y-origin[1]+(v-y)*t+k*dy];
        const n=Math.ceil(length*scale/32);
        for(let k=0;k<n && wallSections<240 && objects.length<maxObjects;k++){
          const a=k/n,b=(k+1)/n;
          const wall=sceneryObject('building',true,[[point(a,1),point(b,1),point(b,-1),point(a,-1)]],height,.26);
          if(wall) {
            objects.push({...wall,kind:lowRail?"rail":wall.kind,glazed:p.barrier==="noise_barrier"&&p.material==="glass",barrier:p.barrier,facade:'plain',shade:retaining ? .85:.16});
            wallSections++;
          }
        }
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
      if(kind==='water' && !closed) {
        const span=metres(tag('width'));
        if (!(span>=1 && span<=150 && lines[0]?.length<=512)) continue;
      }
      if(kind==='water' && closed && (lines.length>12 || lines.some(line=>!Array.isArray(line) ||
          line.length<4 || line.length>2048 || line[0]?.[0]!==line.at(-1)?.[0] || line[0]?.[1]!==line.at(-1)?.[1]))) continue;
      const paths = lines.map(line => pathCoordinates(line, closed));
      if(kind==='water' && paths.some(path=>!path)) continue;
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
        const stopLine=tag('road_marking')==='stop_line';
        if (stopLine && (length>35 || Math.hypot(path[0][0]-path.at(-1)[0],path[0][1]-path.at(-1)[1])*scale<length*.85)) continue;
        const span=stopLine ? .38 : Math.min(7,Math.max(1.6,metres(tag('width'))??3.4));
        const cross=sceneryObject('crossing',false,[path],0,span/scale);
        if(cross) {
          if (objects.length>=maxObjects) throw new Error('지도 구역을 줄여 주세요.');
          objects.push({...cross,step:.86/scale,stopLine,ladder:tag('crossing:markings')==='ladder',linesOnly:tag('crossing:markings')==='lines'});
          if(!stopLine) count.crossing++;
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
          if (road) objects.push({...road, way: mappedWay});
        }
        continue;
      }
      const spanWidth=kind==='water'&&!closed ? metres(tag('width')) : width;
      const object = sceneryObject(kind, closed, rings, height, spanWidth / Math.cos(centerLat * radians));
      if (!object) continue;
      if(kind==='water' && tag('marine')) object.marine=true;
      if (kind==='building') buildingDetails(object,origin,p,levels);
      objects.push(object);
      count[kind]=(count[kind]||0)+1;
      if (objects.length > maxObjects) throw new Error('건물·보도가 너무 많습니다. 주행할 구역을 나눠 가져오세요.');
    }
  }
  if (origin) net.signals = signals.map(point => {
    const [x,y]=mercator(...point);
    return [x-origin[0],y-origin[1],point.join()];
  });
  addRoadLevels(net, objects, count, crossingPoints);
  if (origin && piers.length) assignPiers(objects, piers.map(([lon,lat])=>{
    const [x,y]=mercator(lon,lat);
    return [x-origin[0],y-origin[1]];
  }));
  if (!objects.length && !passages.length) throw new Error('도로·건물·보도 또는 차량용 터널·절개지 좌표를 찾지 못했습니다.');
  return {
    origin, objects, passages, count, net, entrances,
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

function insideRing(x, y, ring) {
  let inside = false;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[k];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

const own = (item, salt) => { const v = Math.abs(Math.sin(((item.shade ?? .5) + salt) * 127.1) * 43758.5453); return v - Math.floor(v); };

/** The small house with the stairs on a flat roof: its four corners, or null where it has no room. */
export function roofHouse(item, scale) {
  const ring = item.rings[0];
  if (item.rings.length > 1 || item.height < 9 || item.facade === 'plain' || own(item, 2) > .8) return null;
  let long = 0, along = [1, 0], area = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, by - ay);
    if (l > long) { long = l; along = [(bx - ax) / l, (by - ay) / l]; }
    const cross = (ax - ring[0][0]) * (by - ring[0][1]) - (bx - ring[0][0]) * (ay - ring[0][1]);
    area += cross;
    cx += (ax + bx - 2 * ring[0][0]) * cross;
    cy += (ay + by - 2 * ring[0][1]) * cross;
  }
  // The middle of ring[0] and every edge, weighted: the centre of the area.
  if (Math.abs(area) / 2 * scale * scale < 110) return null;
  cx = ring[0][0] + cx / (3 * area); cy = ring[0][1] + cy / (3 * area);
  const a = (2.4 + 1.6 * own(item, 3)) / scale, b = (1.8 + .8 * own(item, 4)) / scale, shift = (own(item, 5) - .5) * long * .35;
  cx += along[0] * shift; cy += along[1] * shift;
  const corners = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [cx + along[0] * u - along[1] * v, cy + along[1] * u + along[0] * v]);
  return corners.every(([x, y]) => insideRing(x, y, ring)) ? corners : null;
}

/** Shops on the ground floor: in houses of more than one floor that are no flats or stores. */
export const hasShops = item => (item.facade === 'office' || item.facade === 'neutral') && item.height >= 6 && own(item, 1) < .8;

// Grey, the green paint that keeps many Korean roofs dry, concrete.
const roofTones = [[.86, .91, .97], [.55, .77, .62], [.8, .79, .77]];

function buildingGeometry(engine, item, scale) {
  const positions = [];
  const colors = [];
  const facade = [];
  // The wall goes on a little above the roof.
  const rim = item.height > 5 ? .8 : 0, y = item.height - rim;
  const roof = roofTones[item.facade === 'office' || item.height > 24 ? own(item, 6) < .5 ? 0 : 2 : Math.floor(own(item, 6) * 2.99)];
  const shops = hasShops(item), first = Math.floor(own(item, 7) * 40) * 6;

  const shade=item.shade ?? .5;
  const [red, green, blue] = wallTones[Math.min(wallTones.length - 1, Math.floor(shade * wallTones.length))];
  const cap = footprint(engine, item);
  const capPosition = cap.getAttribute('position');
  const capIndex = cap.getIndex();
  for (let i = 0; i < (capIndex?.count ?? capPosition.count); i++) {
    const index = capIndex ? capIndex.getX(i) : i;
    positions.push(capPosition.getX(index), y, -capPosition.getY(index));
    colors.push(...roof);
    facade.push(0, 0, 0);
  }
  cap.dispose();

  for (const ring of item.rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      const a = [ax - item.center[0], -(ay - item.center[1])];
      const b = [bx - item.center[0], -(by - item.center[1])];
      const fields = wallFields(item.facade, Math.hypot(ax - bx, ay - by) * scale);
      const orientation = 0.82 + 0.18 * Math.abs(ax - bx) / (Math.hypot(ax - bx, ay - by) || 1);
      for (const [point, top, along] of [[a, false, 0], [b, false, 1], [a, true, 0], [b, false, 1], [b, true, 1], [a, true, 0]]) {
        positions.push(point[0], top ? y : 0.02, point[1]);
        const light = orientation * (top ? 1 : 0.73);
        colors.push(light*red, light*green, light*blue);
        if(item.barrier==="noise_barrier") facade.push(along*fields.count,top?Math.max(1,Math.round(y/.72)):0,-1);
        else facade.push(first + along * fields.count, top ? item.levels ?? Math.max(1, Math.round(y / 3.3)) : 0, frontageCode(fields.type, shops, item.facade==='home' ? item.levels : 0, fields.count));
      }
      if (rim) for (const [point, top] of [[a, false], [b, false], [a, true], [b, false], [b, true], [a, true]]) {
        positions.push(point[0], top ? item.height : y, point[1]);
        const light = orientation * 1.06;
        colors.push(light*red, light*green, light*blue);
        facade.push(0, 0, 0);
      }
    }
  }
  const house = roofHouse(item, scale);
  if (house) {
    const top = y + 2.7, at = house.map(([x, north]) => [x - item.center[0], -(north - item.center[1])]);
    const add = (corner, height, light) => { positions.push(at[corner][0], height, at[corner][1]); colors.push(light*red, light*green, light*blue); facade.push(0, 0, 0); };
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4, light = i % 2 ? .84 : .95;
      // Split the existing stairwell wall for a dark plinth and roof trim.
      for(const [a,b,shade] of [[y,y+.24,.64],[y+.24,top-.17,1],[top-.17,top,.74]]){
        add(i,a,light*shade);add(k,a,light*shade);add(i,b,light*shade);
        add(k,a,light*shade);add(k,b,light*shade);add(i,b,light*shade);
      }
    }
    for (const corner of [0, 1, 2, 0, 2, 3]) add(corner, top, 1);
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute('position', new engine.Attribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new engine.Attribute(new Float32Array(colors), 3));
  geometry.setAttribute('facade', new engine.Attribute(new Float32Array(facade), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** How much this looks like a town, 0 to 1: the part of the ground ahead that has houses on it. */
export function cityShare(items, scale) {
  let area = 0;
  for (const item of items) {
    if (item.kind !== 'building') continue;
    if (item.area === undefined) {
      const ring = item.rings[0];
      item.area = Math.abs(ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    }
    area += item.area * scale * scale;
  }
  const share = Math.max(0, Math.min(1, (area / (Math.PI * 100 * 100) - .045) / .035));
  return share * share * (3 - 2 * share);
}

// Quiet paints of Korean houses: cream, white, beige, pale blue, light brick.
const wallTones = [[1.03, .99, .90], [1.02, 1.02, 1.01], [1, .93, .82], [.90, .96, 1.03], [.99, .87, .78]];

function sidewalkGeometry(engine, item, scale = 1) {
  // A diffuse GPS or an old footway must not cover the observed road.
  if (item.closed) {
    const plain = footprint(engine, item).rotateX(-Math.PI / 2).translate(0, -0.005, 0), n = plain.getAttribute('position').count;
    plain.setAttribute('lay', new engine.Attribute(new Float32Array(n * 4), 4));
    plain.setAttribute('clear', new engine.Attribute(new Float32Array(n), 1));
    return plain;
  }
  const positions = [];
  const lay = [];
  const indices = [];
  const path = item.rings[0];
  const half = item.width / 2, side = half * scale;
  let along = 0;
  for (let i = 0; i < path.length; i++) {
    const before = path[Math.max(0, i - 1)];
    const after = path[Math.min(path.length - 1, i + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy) || 1;
    const x = path[i][0] - item.center[0];
    const y = path[i][1] - item.center[1];
    const top=item.demoCorner ? .035 : -.005;
    positions.push(x - dy / length * half, top, -(y + dx / length * half),
      x + dy / length * half, top, -(y - dx / length * half));
    if (i) along += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]) * scale;
    lay.push(-side, along, side, -1, side, along, side, -1);
    if (i) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute('position', new engine.Attribute(new Float32Array(positions), 3));
  geometry.setAttribute('lay', new engine.Attribute(new Float32Array(lay), 4));
  geometry.setAttribute('clear', new engine.Attribute(new Float32Array(lay.length / 4), 1));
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

const belowSurface = state => !!(state?.confirmedInside || state?.estimated || state?.held);

export class SceneryMapLayer {
  constructor(engine, scene) {
    this.engine = engine;
    this.passage = new PassageLayer(engine, scene);
    this.placed = new engine.Group();
    this.origin = new engine.Group();
    this.placed.add(this.origin);
    this.placed.visible = false;
    scene.add(this.placed);
    // Quiet masses: only footprint and height come from the map.
    this.furniture = new engine.BasicMaterial({color:0xffffff,vertexColors:true,side:2});
    this.furniture.onBeforeCompile=shader=>{
      shader.uniforms.isDusk=this.night;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float isDusk;')
        .replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb *= mix(1.,.28,isDusk); if(vColor.r>.94) diffuseColor.rgb+=vec3(.81,.7,.4)*isDusk;');
    };
    this.canopy=new engine.BasicMaterial({color:0xffffff,vertexColors:true,side:2,transparent:true,forceSinglePass:true,depthWrite:false});
    const tintFurniture=this.furniture.onBeforeCompile;
    this.canopy.onBeforeCompile=shader=>{
      tintFurniture(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a*=smoothstep(14.,30.,1./gl_FragCoord.w);\n#include <opaque_fragment>');
    };
    this.glassWall = new engine.BasicMaterial({color:0x84b2c6,transparent:true,opacity:.47,depthWrite:false,side:2,forceSinglePass:true});
    this.wall = new engine.StandardMaterial({ roughness: 1, vertexColors: true, side: 2 });
    this.night = { value: 0 };
    this.wallDetail = { value: 1 };
    this.glassWall.onBeforeCompile=glassPanels;
    addWindows(this.wall, this.night, this.wallDetail);
    // Soft shade on the ground, one mesh for everything that stands there.
    this.shade = new engine.BasicMaterial({color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, side: 2, forceSinglePass: true});
    this.shadeMesh = null;
    // Water is part of the ground colour, not a translucent sheet over
    // traffic. Composite immediately after grass, before any road or car.
    // Sparse survey triangles cannot share depth with the bent terrain.
    this.water = new engine.BasicMaterial(waterBase());
    // Water stays between the ground and street mesh. Anchor small ripples
    // to each mapped polygon, and average them away at distance.
    this.waterClock = {value:0};
    this.waterPiers = {value:new Float32Array(8).fill(1e4)};
    this.waterDetail = {value:1};
    this.glossLevel={value:1};
    const waves = marine => shader => {
      // Three sets alpha to one for its opaque queue. Retain map fade.
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.a=opacity;');
      shader.uniforms.swell={value:marine?1:0};
      shader.uniforms.waterTime=this.waterClock;
      shader.uniforms.waterPiers=this.waterPiers;
      shader.uniforms.reflectedSky=this.wetSky;
      shader.uniforms.waterFine=this.waterDetail;
      shader.uniforms.surfaceGloss=this.glossLevel;
      shader.uniforms.waterNight=this.night;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 waterMap; varying vec2 waterXY; varying float waterRange;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwaterXY=waterMap;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nwaterRange=max(0.,-mvPosition.z);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 waterXY; varying float waterRange; uniform vec2 waterPiers[4]; uniform float waterNight, waterFine, waterTime, swell, surfaceGloss; uniform vec3 reflectedSky;')
        .replace('#include <color_fragment>', [
          '#include <color_fragment>',
          'float skyWeight=smoothstep(8.,125.,waterRange);',
          'vec3 lakeSky=mix(vec3(.43,.59,.72),vec3(.018,.038,.068),waterNight);',
          'vec3 reflection=mix(lakeSky,reflectedSky, (.43+.15*swell)*(1.-.28*waterNight));',
          'diffuseColor.rgb=mix(diffuseColor.rgb,reflection,(.10+.90*skyWeight)*(.46+.18*swell));',
          'if(waterFine>.5){',
          'vec2 p=waterXY*mix(1.,.54,swell);',
          'float phase=p.y*5.7+p.x*.21+waterTime*2.+sin(p.x*.63+p.y*.6-waterTime)+.6*sin(p.y*1.1-p.x*.24+waterTime);',
          'float nearWater=1.-smoothstep(.38,2.35,fwidth(phase));',
          'float ripple=.67*sin(phase)+.33*sin(phase*.5+p.x*.63-waterTime*3.);',
          'float glint=smoothstep(.69,.98,ripple);',
          // Water fragments only. No projected support is drawn on dry land.
          'float radius2=100., shadow2=100.;',
          'for(int j=0;j<4;j++){vec2 delta=waterXY-waterPiers[j]; radius2=min(radius2,dot(delta,delta)); delta=(delta-vec2(1.2,-.7))*vec2(.58,.9); shadow2=min(shadow2,dot(delta,delta));}',
          'float radius=sqrt(radius2);',
          'diffuseColor.rgb*=1.-.22*(1.-smoothstep(.4,6.,shadow2))*(1.-.75*waterNight);',
          'float edge=(1.-smoothstep(1.,7.,radius))*smoothstep(.45,1.1,radius);',
          'float ring=sin(6.*radius-waterTime*4.+ripple*.46);',
          'diffuseColor.rgb*=1.-.29*(1.-smoothstep(.4,3.5,radius))+.14*edge*ring*nearWater;',
          'diffuseColor.rgb+=reflection*edge*nearWater*smoothstep(.64,1.,ring)*.054;',
          // Broad, distant wave fronts survive the fine ripple cutoff.
          'float swellPhase=p.y*.84+p.x*.24+waterTime;',
          'float band=(1.-smoothstep(.4,2.2,fwidth(swellPhase)))*sin(swellPhase);',
          'diffuseColor.rgb+=reflection*band*(.014+.024*swell)*(1.-.5*skyWeight);',
          'diffuseColor.rgb*=1.+nearWater*(.07*ripple+.074*glint);',
          'diffuseColor.rgb+=nearWater*glint*(.018+.016*swell)*(.48+reflection)*surfaceGloss;',
          '}'
        ].join('\n'));
    };
    this.sea = this.water.clone();
    this.water.onBeforeCompile = waves(false);
    this.sea.onBeforeCompile = waves(true);
    this.crossing = new engine.BasicMaterial({color:'#ced5dc', side:2, transparent:true, opacity:.76, depthWrite:false});
    this.road = new engine.BasicMaterial({color: '#303943', vertexColors:true, side:2});
    this.sidewalk = new engine.BasicMaterial({color: '#626b75', side: 2});
    this.wet = { value: 0 };
    this.wetSky = { value: [.6, .65, .7] };
    this.ground = engine.ground ?? { ownLamp: { value: 0 }, groundHaze: { value: [.8, .85, .9] } };
    addStreetLook(this.road, this);
    addStreetLook(this.sidewalk, this, { paving: true });
    // A road overhead clears away before it comes between the camera and the car.
    this.deck = new engine.BasicMaterial({color: '#3a434e', vertexColors:true, side:2, transparent:true});
    // Two passes would rebuild both materials in every frame.
    this.deck.forceSinglePass = this.crossing.forceSinglePass = true;
    this.deck.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec2 deckDetail; varying vec2 vDeckDetail; attribute float beamSide; varying float vBeam; varying float vAway, vSide;\nvoid main() { vBeam=beamSide; vDeckDetail=deckDetail;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tvAway = -mvPosition.z; vSide = mvPosition.x;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vDeckDetail; varying float vBeam; varying float vAway, vSide;\nvoid main() {')
        .replace('#include <color_fragment>', '#include <color_fragment>\n\tfloat along=vDeckDetail.x; float underside=smoothstep(.72,.99,vDeckDetail.y); float column=step(vDeckDetail.y,-.5); float aa=max(.001,fwidth(along)); float joint=abs(fract(along/6.+.5)-.5)*6.; float rib=(1.-smoothstep(.08,.16+aa,joint))*(1.-smoothstep(.18,.9,aa)); float course=abs(fract(along/1.25+.5)-.5)*1.25; float seam=(1.-smoothstep(.012,.02+aa,course))*(1.-smoothstep(.04,.26,aa)); diffuseColor.rgb*=1.-.26*underside*rib-column*(.19*seam+.29*smoothstep(4.45,5.6,along)+.23*(1.-smoothstep(0.,.8,along))); float bevel=(1.-smoothstep(.03,.10+aa,abs(joint-.22)))*(1.-smoothstep(.15,.66,aa)); diffuseColor.rgb*=1.+.14*underside*bevel; float soffit = (1.-smoothstep(.025,.14,abs(abs(vBeam)-.45)))*(1.-smoothstep(.04,.2,fwidth(vBeam))); diffuseColor.rgb*=1.-.26*underside*soffit; float band = 1.-smoothstep(.04,.085,abs(abs(vBeam)-.6)); diffuseColor.rgb *= 1.-.34*band*(1.-smoothstep(.02,.15,fwidth(vBeam)))*(1.-smoothstep(.51,.69,vColor.r)); diffuseColor.a *= smoothstep(5.0, 16.0, vAway) * mix(smoothstep(15.0, 36.0, vAway), 1.0, smoothstep(0.20, 0.65, abs(vSide)/max(1.0,vAway)));\n\tif (diffuseColor.a < 0.01) discard;');
    };
    // Empty and unseen: lets the app prepare every material before the first house, crossing or bridge.
    // The same attributes as the real shapes: the shader depends on them.
    for (const [material, ...names] of [[this.canopy,'color'],[this.furniture,'color'], [this.wall, 'color', 'normal', 'facade'], [this.shade, 'color'], [this.road, 'color', 'lay', 'clear'], [this.sidewalk, 'lay', 'clear'], [this.crossing], [this.water,'waterMap'], [this.glassWall,'facade'], [this.sea,'waterMap'], [this.deck, 'color', 'beamSide', 'deckDetail']]) {
      const empty = new engine.Geometry();
      const size = name => name === 'deckDetail' || name === 'waterMap' ? 2 : name === 'lay' || material === this.shade && name === 'color' ? 4 : name === 'clear' || name === 'beamSide' ? 1 : 3;
      for (const name of ['position', ...names]) empty.setAttribute(name, new engine.Attribute(new Float32Array(3 * size(name)), size(name)));
      const ready = new engine.Mesh(empty, material);
      ready.visible = false;
      scene.add(ready);
    }
    this.guide = new RoadGuide();
    this.notice = document.getElementById('roadAhead');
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
    // The replacement can take several frames to build. Do not reproject
    // the old tile's shadow mesh or queued objects at the new origin.
    this.clearShade();
    this.parkedScan = null;
    this.waiting = this.houses = this.ownWays = this.streetIndex = this.streets = this.treeExclusions = null;
  }

  get passageState() { return this.passage.state; }

  resetPose() {
    this.passage.reset();
    this.hidePose();
  }

  hidePose() {
    if (this.pose || this.guide.net) this.guide.reset();
    this.lastScan = -Infinity;
    this.garageDistance=null;
    this.onAccess=false;
    this.pose = null;
    this.placed.visible = false;
    if (!this.badge.hidden) this.badge.hidden = true;
    if (!this.notice.hidden) this.notice.hidden = true;
  }

  clearShade() {
    this.shaded = null;
    this.waterPiers?.value.fill(1e4);
    if (!this.shadeMesh) return;
    this.origin.remove(this.shadeMesh);
    this.shadeMesh.geometry.dispose();
    this.shadeMesh = null;
  }

  // Rebuilt only when a house or a bridge came or went.
  updateShade(scale) {
    const items = [...this.meshes.keys()].filter(item => item.kind === 'building' || item.kind === 'deck' && item.raise > 0);
    if (this.shaded?.length === items.length && items.every((item, i) => item === this.shaded[i])) return;
    this.clearShade();
    this.shaded = items;
    if(this.waterPiers) waterSupports(items,scale,this.waterPiers.value);
    if (!items.length) return;
    this.shadeMesh = new this.engine.Mesh(shadeGeometry(this.engine, items, scale), this.shade);
    this.shadeMesh.name = 'surroundings-shade';
    this.shadeMesh.renderOrder = -2;
    this.shadeMesh.frustumCulled = false;
    this.origin.add(this.shadeMesh);
  }

  removeMeshes(keep = new Set()) {
    for (const [item, mesh] of this.meshes) {
      if (keep.has(item)) continue;
      this.origin.remove(mesh);
      mesh.geometry.dispose();
      this.meshes.delete(item);
    }
  }

  // The place on the net, the line about the road ahead, and what belongs to which height.
  locate(pose, x, y, speed) {
    const state = this.passage.state;
    const covered = belowSurface(state);
    this.guide.update(covered ? null : this.map.net ?? null, x, y, pose.course, pose.scale);
    const notice = this.passage.badge.hidden ? this.guide.notice(speed) ?? structureNotice(this.guide,speed) : null;
    if (notice && this.notice.textContent !== notice.text) this.notice.textContent = notice.text;
    const kind = notice?.type ?? '';
    if (this.notice.dataset.kind !== kind) this.notice.dataset.kind = kind;
    if (this.notice.hidden !== !notice) this.notice.hidden = !notice;
    const place = this.guide.state;
    this.aloft = !!place && !place.unsure && place.level > 0;
    this.underground = !!covered;
  }

  levelOf(item) {
    // Surface markings must not cross the floor of a tunnel. Retain the
    // surrounding skyline for the open cross-section and the exit view.
    if (this.underground) return item.kind === 'building' && !item.barrier ? 'flat' : null;
    if(["lot","stall","access"].includes(item.kind))return this.aloft || this.guide.state?.unsure ? null : 'flat';
    if (["toll","bank","track","island"].includes(item.kind) || item.stopLine || item.barrier)
      return this.aloft || !this.guide.state || this.guide.state.unsure ? null : 'flat';
    if (item.kind === 'water') return 'flat';
    if (item.kind === 'deck') return this.guide.mode(item.way);
    // Paint on a bridge is there for who drives on it, never for the road below.
    if (item.edges && item.way.level > 0) return this.guide.mode(item.way) === 'flat' ? 'flat' : null;
    if (!this.aloft) return 'flat';
    if (item.kind === 'road' || item.kind === 'gore' || item.kind === 'hatch') return this.guide.mode(item.way);
    return item.kind === 'building' ? 'flat' : null;
  }

  scan(pose, low, observedLeft, speed, viewCone) {
    const x0 = pose.x - this.map.origin[0];
    const y0 = pose.y - this.map.origin[1];
    const sin = Math.sin(pose.course);
    const cos = Math.cos(pose.course);
    const range = low ? 115 : mapRange;
    this.locate(pose, x0, y0, speed);
    const lane=nearLane(x0,y0,pose.course,pose.scale,observedLeft);
    const objects=this.map.objects;
    // A pinned pose can reuse the spatial sort. Keep checking lane conflicts,
    // bridge levels and pending geometry even while the car is stopped.
    const prev=this.parkedScan;
    const cone=low && viewCone>0 && viewCone<1 ? viewCone : 0;
    let candidates;
    if (speed===0 && prev && low===prev.low && objects===prev.objects && x0===prev.x0 && y0===prev.y0 &&
        pose.course===prev.course && pose.scale===prev.scale && range===prev.range && cone===prev.cone) {
      candidates=prev.candidates;
    } else {
      candidates=[];
      const nearby=nearbyIndices(objects,x0,y0,range/pose.scale);
      const count=nearby ? nearby.length : objects.length;
      for (let i=0;i<count;i++) {
        const order=nearby ? nearby[i] : i;
        const item=objects[order];
        const center=item.center;
        const dx = (center[0] - x0) * pose.scale;
        const dy = (center[1] - y0) * pose.scale;
        const radius = item.radius * pose.scale;
        const forward = dx * sin + dy * cos;
        if (forward+radius < -18 || Math.abs(dx)>range+radius || Math.abs(dy)>range+radius) continue;
        if (low && item.kind==="building" && !item.barrier &&
            outsideDriveView(forward,dx*cos-dy*sin,radius,viewCone)) continue;
        const distance = Math.hypot(dx, dy) - radius;
        if (!facilityVisible(item.kind,speed,distance,low))continue;
        if (forward + radius >= -18 && distance <= range) candidates.push({ item, distance, order });
      }
      candidates.sort((a, b) => a.distance - b.distance || a.order - b.order);
      this.city = cityShare(candidates.filter(({ distance, item }) => !item.barrier && distance < 100).map(({ item }) => item), pose.scale);
      this.parkedScan=speed===0 ? {objects,x0,y0,course:pose.course,scale:pose.scale,range,cone,candidates,low} : null;
    }
    const budget = { lot:low?2:5, stall:low?6:24, access:low?4:12, toll:low?4:12, track:low?3:7, bank:low?2:6, island:low?3:7, stop:low?2:6, lamp:low?5:14, rail:low?6:16, water:low?2:6, gore:low?1:3, hatch:low?1:3, deck:low?8:16, patch:low?8:16, crossing:low?6:12, road: low ? 24 : 48, building: low ? 24 : 45, sidewalk: low ? 18 : 32 };
    const keep = new Set();
    for (const { item, distance } of candidates) {
      if(this.wideStreet && item.kind==='access' && item.width*pose.scale<8 && onAccess(item,x0,y0,pose.scale))continue;
      if (budget[item.kind] <= 0) continue;
      // Paint on the ground is too flat to be seen from far away.
      if (item.edges && distance > 120) continue;
      const level = this.levelOf(item);
      if (!level) continue;
      if (item.kind === 'deck') {
        const raise = level === 'over' ? item.way.level - this.guide.state.level : 0;
        if (this.meshes.has(item) && item.raise !== raise) this.removeMeshes(new Set([...this.meshes.keys()].filter(k => k !== item)));
        item.raise = raise;
      }
      if (item.barrier) {
        const side=(item.center[0]-x0)*cos-(item.center[1]-y0)*sin;
        if (distance>95 || item.rings[0].some(([x,y])=>{
          const offset=(x-x0)*cos-(y-y0)*sin;
          return side*offset<=0 || Math.abs(offset)*pose.scale<5;
        })) continue;
      }
      if(item.kind==="stall" && conflictsWithLane(item,lane,1.7/pose.scale))continue;
      if(item.kind==="island" && conflictsWithLane(item,lane,1.8/pose.scale))continue;
      if (item.kind==="building" && distance<42 && conflictsWithLane(item,lane,2.15/pose.scale)) continue;
      budget[item.kind]--;
      keep.add(item);
    }
    this.garageDistance=null;
    this.onAccess=false;
    for(const item of keep)if(onAccess(item,x0,y0,pose.scale)){this.onAccess=true;break;}
    if(this.onAccess && speed<6)this.garageDistance=garageAhead(this.map.entrances,x0,y0,pose);
    if(this.garageDistance!=null && this.passage.badge.hidden && this.notice.hidden){
      this.notice.textContent="지하주차장 입구 근처";
      this.notice.dataset.kind="garage";
      this.notice.hidden=false;
    }
    this.removeMeshes(keep);
    this.ownWays = (this.map.net?.ways ?? []).filter(way => way.joints?.length && this.guide.own(way) && !(way.level > 0 && this.guide.state?.unsure));
    // Other mapped roads near the car: no tree may stand on them.
    this.treeExclusions = treeExclusions(keep, pose.scale);
    this.streets = [];
    for (const item of keep) {
      if (item.kind === 'gore') item.edges.slice(1).forEach((b, i) => {
        const a = item.edges[i], middle = e => [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
        this.streets.push([...middle(a), ...middle(b), b[3] / 2 / pose.scale]);
      });
      if (item.kind !== 'access' && item.kind !== 'road' && item.kind !== 'deck' || item.way && this.guide?.own(item.way)) continue;
      const path = item.rings?.[0] ?? [];
      for (let i = 1; i < path.length; i++) this.streets.push([...path[i - 1].slice(0, 2), ...path[i].slice(0, 2), item.width / 2]);
    }
    this.streetIndex=streetBands(this.streets,pose.scale);
    this.houses = [...keep].filter(item => item.kind === 'building');
    // Nearest first, spread over the next frames: a new district must not hold one up.
    this.waiting = [...keep].filter(item => !this.meshes.has(item));
    this.waitingScale = pose.scale;
  }

  // Where streets and ramps meet the own road ahead: there its kerb is open.
  mouths() {
    return this.placed.visible && this.pose && !this.underground && this.ownWays?.length ? streetMouths(this.ownWays, this.pose, this.map.origin, !this.guide.state?.unsure && !this.guide.state?.uncertain && this.source!=="simulation" && this.source!=="demo") : null;
  }

  // Shapes for at most this many milliseconds, but always one.
  buildWaiting(budget = 2.5) {
    if (!this.waiting?.length) return;
    const end = performance.now() + budget;
    const pose = { scale: this.waitingScale };
    let done = 0;
    for (const item of this.waiting) {
      if (done && performance.now() >= end) break;
      done++;
      if(["lot","stall","access","bank","track","island"].includes(item.kind)){
        const mesh=new this.engine.Mesh(groundDetail(this.engine,item,pose.scale),this.furniture);
        mesh.position.set(item.center[0],0,-item.center[1]);
        mesh.renderOrder=-7;
        this.origin.add(mesh);this.meshes.set(item,mesh);
        continue;
      }
      if(item.kind==="toll"||item.kind==="lamp"||item.kind==="rail"||item.kind==="stop"){
        const mesh=new this.engine.Mesh(furnitureGeometry(this.engine,item,pose.scale),item.kind==='toll'?this.canopy:this.furniture);
        mesh.position.set(item.center[0],0,-item.center[1]);
        this.origin.add(mesh);
        this.meshes.set(item,mesh);
        continue;
      }
      const building = item.kind === 'building';
      const road = item.kind === 'road';
      const crossing=item.kind==='crossing';
      const gore = item.kind === 'gore', hatch = item.kind === 'hatch';
      const shape = gore ? goreGeometry : hatch ? hatchGeometry : building ? buildingGeometry : crossing ? crossingGeometry : road ? roadGeometry : sidewalkGeometry;
      if (item.kind === 'deck' || item.kind === 'patch') {
        const mesh = this.levelMesh(item);
        if (!mesh) continue;
        mesh.position.set(item.center[0], 0, -item.center[1]);
        this.origin.add(mesh);
        this.meshes.set(item, mesh);
        continue;
      }
      const mesh = new this.engine.Mesh(shape(this.engine,item,pose.scale), building ? (item.glazed ? this.glassWall : this.wall) : item.kind==='water' ? (item.marine ? this.sea : this.water) : crossing || hatch ? this.crossing : road || gore ? this.road : this.sidewalk);
      mesh.name='surroundings-'+item.kind;
      if(road || item.kind==='sidewalk') mesh.renderOrder=-6;
      if (item.kind==='water') {
        mesh.geometry.translate(0,-.009,0);
        mesh.geometry.setAttribute("waterMap", new this.engine.Attribute(
          waterMetres(mesh.geometry.getAttribute("position"),item.center,pose.scale),2));
        mesh.renderOrder=-9;
      }
      if (gore) mesh.renderOrder = -6.5;
      // Under the road the camera sees: a shifted position never paints the own lane.
      if (hatch) mesh.renderOrder = -5.2;
      if(crossing) mesh.renderOrder=-1;
      mesh.position.set(item.center[0], 0, -item.center[1]);
      this.origin.add(mesh);
      this.meshes.set(item, mesh);
    }
    this.waiting.splice(0, done);
  }

  levelMesh(item) {
    const over = item.kind === 'deck' && item.raise > 0;
    let mesh;
    if (over) mesh = new this.engine.Mesh(deckGeometry(this.engine, item), this.deck);
    else if (item.kind === 'patch') mesh = new this.engine.Mesh(patchGeometry(this.engine, item), this.road);
    else {
      const path = item.rings[0].filter(p => p[2] >= .999);
      if (path.length < 2) return null;
      mesh = new this.engine.Mesh(roadGeometry(this.engine, {...item, rings: [path]}), this.road);
    }
    mesh.name = 'surroundings-' + (over ? 'overpass' : item.kind);
    if (!over) mesh.renderOrder = item.kind === 'patch' ? -5.5 : -6;
    return mesh;
  }

  // Is this place, in metres forward and left of the car, on another mapped road?
  onStreet(forward, left, margin = 2.4) {
    const pose = this.pose;
    if (!this.placed.visible || !pose || (!this.streets?.length && !this.treeExclusions?.length)) return false;
    const sin = Math.sin(pose.course) / pose.scale, cos = Math.cos(pose.course) / pose.scale;
    const x = pose.x - this.map.origin[0] + sin * forward - cos * left, y = pose.y - this.map.origin[1] + cos * forward + sin * left;
    if (this.treeExclusions) {
      for (const box of this.treeExclusions) {
        if (x>=box[0] && x<=box[2] && y>=box[1] && y<=box[3]) return true;
      }
    }
    const pad=margin/pose.scale,index=this.streetIndex;
    if(!index || !(pad>=0 && pad<=index.pad))return streetHit(this.streets,x,y,pad);
    return streetHit(index.bins.get(Math.floor(y*index.unit)),x,y,pad) ||
      streetHit(index.long,x,y,pad);
  }

  // Or in a mapped house, or so close that branches would reach into its wall?
  inHouse(forward, left, margin = 2) {
    const pose = this.pose;
    if (!this.placed.visible || !pose || !this.houses?.length) return false;
    const sin = Math.sin(pose.course) / pose.scale, cos = Math.cos(pose.course) / pose.scale, near = margin / pose.scale;
    const x = pose.x - this.map.origin[0] + sin * forward - cos * left, y = pose.y - this.map.origin[1] + cos * forward + sin * left;
    for (const item of this.houses) {
      if (Math.hypot(x - item.center[0], y - item.center[1]) > item.radius + near) continue;
      if (insideRing(x, y, item.rings[0])) return true;
      const ring = item.rings[0];
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 < near * near) return true;
      }
    }
    return false;
  }

  update({ enabled, speed = 0, pose, now, dt, low, theme, trackPassage, demo, motion, yawRate, observedLeft, viewCone, wideStreet=false, mist, cover, workBudget }) {
    if (!enabled || !this.map) {
      if (this.passage.active) this.passage.reset();
      this.hidePose();
      return;
    }
    if (this.passage.low !== !!low) {
      this.passage.low = !!low;
      this.passage.revision = -1;
    }
    let state = demo && !trackPassage ? this.passage.preview(demo,theme) : this.passage.update(trackPassage, pose, motion, yawRate, now, theme);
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
    if(this.wideStreet!==wideStreet){this.wideStreet=wideStreet;this.lastScan=-Infinity;}
    const narrow=low && viewCone>0 && viewCone<1;
    let scanMs=0;
    if (now - this.lastScan > 320 || (this.narrow && !narrow) || belowSurface(state) !== !!this.underground) {
      this.narrow=narrow;
      const start=performance.now();
      this.scan(local, low, observedLeft, speed,viewCone);
      scanMs=performance.now()-start;
      this.lastScan = now;
    }
    if (this.waiting) {
      this.buildWaiting(remainingBuild(workBudget??(low ? 1.4 : 2.5),scanMs,trackPassage));
      // Everything stands: now the shade around it, once.
      if (!this.waiting.length) {
        this.waiting = null;
        this.updateShade(local.scale);
      }
    }
    this.wallDetail.value = low ? 0 : 1;
    if (theme !== this.theme) {
      this.theme = theme;
      const palette = themes[theme] ?? themes.dark;
      this.road.color.set(palette.mapRoad);
      this.deck.color.set(palette.deck);
      this.wall.color.set(palette.building);
      this.night.value = theme === 'light' ? 0 : 1;
      this.shadeLevel = theme === 'light' ? .8 : 1;
      // Part of the light is even, so no side turns into a dark block.
      this.wall.emissive.set(palette.building).multiplyScalar(theme === 'light' ? 0.24 : 0.2);
      this.sidewalk.color.set(palette.sidewalk);
      this.crossing.color.set(palette.crossing);
      this.sea?.color.set(theme==='light'?'#347e9b':'#112e47');
      this.water?.color.set(theme==='light'?'#6094ac':'#15384b');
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
    this.crossing.opacity=alpha*.8;
    if(this.glassWall)this.glassWall.opacity=alpha*(theme==='light'?.46:.25);
    if(this.waterClock){
      this.waterClock.value=wavePhase(this.waterClock.value,dt,low);
      this.waterDetail.value=low ? 0 : 1;
      if(this.glossLevel)this.glossLevel.value=waterGloss(this.wet?.value,theme!=='light');
    }
    if(this.sea)this.sea.opacity=alpha*.92;
    if(this.water)this.water.opacity=alpha*.86;
    this.deck.opacity=alpha;
    this.diffusion=shadowDiffusion(this.diffusion,mist,this.wet?.value,cover,theme!=="light",dt);
    this.shade.opacity=alpha*this.shadeLevel*this.diffusion;
    const badgeState = state || this.placed.visible ? this.source : 'empty';
    if (this.badge.dataset.state !== badgeState || this.attribution !== this.map.attribution) {
      this.badge.dataset.state = badgeState;
      this.attribution = this.map.attribution;
      this.badge.textContent = badgeState === 'simulation' ? '시뮬레이션 지도' : badgeState === 'demo' ? '지도 데모' : badgeState === 'empty' ? '이 구간의 지도 요소 없음'
        : this.attribution || '주변 도로·건물';
    }
    if (this.badge.hidden) this.badge.hidden = false;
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


export function furnitureGeometry(engine,item,scale) {
  const points=[],colors=[],indices=[];
  function quad(a,b,c,d,color){
    const base=points.length/3;
    for(const [x,y,z] of [a,b,c,d]){
      points.push(x,y,z);
      colors.push(...color);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const h=item.height, steel=[.23,.26,.3], cap=[.61,.65,.68];
  if(item.kind==="toll"){
    boothShape(quad,item,scale);
  }else if(item.kind==="stop"){
    if(item.demoCanopy){
      const dx=item.demoCanopy[0]-item.center[0],dz=item.center[1]-item.demoCanopy[1];
      const n=Math.hypot(dx,dz)||1;
      const p=(u,v,h)=>[(dx*u-dz*v)/n,h,(dz*u+dx*v)/n];
      const blue=[.025,.19,.51];
      for(const u of [2,5,8]){
        quad(p(u,-.10,.15),p(u,.10,.15),p(u,.10,2.7),p(u,-.10,2.7),steel);
        quad(p(u-.08,0,.15),p(u+.08,0,.15),p(u+.08,0,2.7),p(u-.08,0,2.7),steel);
      }
      for(const side of [-.92,.92])
        quad(p(1,side,2.55),p(9,side,2.55),p(9,side,2.78),p(1,side,2.78),blue);
      quad(p(1,-.92,2.78),p(9,-.92,2.78),p(9,.92,2.78),p(1,.92,2.78),cap);
    }
    // A small two-sided bus pictogram at the mapped post, never a stop line.
    for(const [x,z] of [[1/scale,0],[0,1/scale]]){
      const face=(w,a,b,off,c)=>{
        const p=(u,v)=>[x*u-z*off,v,z*u+x*off];
        quad(p(-w,a),p(w,a),p(w,b),p(-w,b),c);
      };
      face(.058,0,2.34,0,steel);
      face(.113,0,.19,0,[.14,.16,.18]);
      // A blank timetable case on the mapped pole, no invented route text.
      for(const s of [-1,1]){
        face(.224,1.04,1.85,s*.045,steel);
        face(.191,1.10,1.78,s*.052,[.60,.66,.69]);
        face(.191,1.64,1.78,s*.06,[.032,.23,.52]);
      }
      face(.39,2.33,3.10,0,[.025,.19,.51]);
      for(const s of [-1,1]){
        face(.23,2.48,2.95,s*.015,[.96,.97,.98]);
        face(.18,2.65,2.895,s*.03,[.04,.13,.23]);
      }
    }
  }else if(item.kind==="lamp"){
    const w=.085/scale,l=.46/scale;
    for(const [x,z] of [[w,0],[0,w]])
      quad([-x,0,-z],[x,0,z],[x,h,z],[-x,h,-z],steel);
    for(const [x,z] of [[l,0],[0,l]])
      quad([-x,h-.17,-z],[x,h-.17,z],[x,h,z],[-x,h,-z],item.lit?[1,.87,.52]:steel);
    quad([-l,h,-l],[l,h,-l],[l,h,l],[-l,h,l],steel);
  }else{
    const at=(i,y)=>{
      const p=item.rings[0][i],other=item.rings[0][3-i];
      const inset=item.barrier==="jersey_barrier" ? .22*Math.max(0,Math.min(1,(y/h-.105)/.325))+.034*Math.max(0,(y/h-.43)/.57) : 0;
      return [p[0]-item.center[0]+(other[0]-p[0])*inset,y,item.center[1]-p[1]-(other[1]-p[1])*inset];
    };
    const rail=item.barrier==="guard_rail";
    for(const [i,j] of [[0,1],[2,3],[1,2],[3,0]])
    {
      if(item.barrier==="jersey_barrier"){
        // Foot, sloping shoulder, and shallow taper to the cap.
        quad(at(i,0),at(j,0),at(j,h*.105),at(i,h*.105),[.12,.135,.15]);
        quad(at(i,h*.105),at(j,h*.105),at(j,h*.43),at(i,h*.43),[.43,.44,.45]);
        quad(at(i,h*.43),at(j,h*.43),at(j,h),at(i,h),[.31,.33,.36]);
        continue;
      }
      const base=rail?h*.55:0, ridge=rail?h*.74:h*.23;
      quad(at(i,base),at(j,base),at(j,ridge),at(i,ridge),[.17,.19,.2]);
      quad(at(i,ridge),at(j,ridge),at(j,h),at(i,h),rail?cap:steel);
    }
    quad(at(0,h),at(1,h),at(2,h),at(3,h),cap);
    if(rail){
      const a=at(0,0),b=at(1,0);
      const length=Math.hypot(b[0]-a[0],b[2]-a[2])*scale;
      const count=Math.min(8,Math.max(1,Math.round(length/3.6)));
      for(let k=0;k<count;k++){
        const t=(k+.5)/count, w=Math.min(.4/count,.09/Math.max(.2,length));
        const post=(u,y)=>{
          const p=at(0,y),q=at(1,y),r=at(3,y),s=at(2,y);
          return [(p[0]+r[0])*(1-u)/2+(q[0]+s[0])*u/2,y,
            (p[2]+r[2])*(1-u)/2+(q[2]+s[2])*u/2];
        };
        quad(post(t-w,0),post(t+w,0),post(t+w,h*.65),post(t-w,h*.65),steel);
        // A small reflective finish on each existing guard rail post.
        if (k%2===0 && length>1) for (const face of [0,3]) {
          const patch=(u,y)=>{
            const v=at(face,y), q=at(3-face,y), other=at(face===0?1:2,y);
            return [v[0]+(other[0]-v[0])*u+.045*(v[0]-q[0]),y,
              v[2]+(other[2]-v[2])*u+.045*(v[2]-q[2])];
          };
          quad(patch(t-w,h*.78),patch(t+w,h*.78),patch(t+w,h*.96),patch(t-w,h*.96),[.96,.91,.72]);
        }
        const cross=(u,y)=>[a[0]+(b[0]-a[0])*t+(b[2]-a[2])*u,y,
          a[2]+(b[2]-a[2])*t-(b[0]-a[0])*u];
        quad(cross(-w,0),cross(w,0),cross(w,h*.65),cross(-w,h*.65),steel);
      }
    }
  }
  const mesh=new engine.Geometry();
  mesh.setAttribute("position",new engine.Attribute(new Float32Array(points),3));
  mesh.setAttribute("color",new engine.Attribute(new Float32Array(colors),3));
  mesh.setIndex(indices);return mesh;
}


export function groundDetail(engine,item,scale) {
  const lot=item.kind==="lot",stall=item.kind==="stall";
  if(lot || stall || item.kind==="island"){
    // Keep the triangulated top (including holes) and add a recessed
    // two-tone curb at its surveyed outline in the same draw.
    const top=footprint(engine,item).rotateX(-Math.PI/2).translate(0,lot?-.016:stall?-.009:.14,0);
    const pos=Array.from(top.getAttribute("position").array);
    const fill=lot?[.115,.122,.13]:stall?[.18,.19,.21]:item.demoGarden?[.14,.255,.09]:[.44,.45,.42];
    const colors=pos.map((_,i)=>fill[i%3]);
    const idx=Array.from(top.index.array);
    top.dispose();
    if(!lot && item.radius>0 && !item.demoGarden && idx.length<=144){
      // Work in triangulated space: each lip stays inside its face,
      // including concave islands. Interior diagonals have two owners.
      const boundary=new Map();
      for(let k=0;k<idx.length;k+=3) for(let j=0;j<3;j++){
        const a=idx[k+j], b=idx[k+(j+1)%3], c=idx[k+(j+2)%3];
        const key=Math.min(a,b)*65536+Math.max(a,b);
        boundary.set(key,boundary.has(key)?null:[a*3,b*3,c*3]);
      }
      for(const face of boundary.values()){
        if(!face)continue;
        const [a,b,c]=face;
        const dx=pos[b]-pos[a], dz=pos[b+2]-pos[a+2];
        const len=Math.hypot(dx,dz);
        if(len*scale<.22)continue;
        const altitude=Math.abs(dx*(pos[c+2]-pos[a+2])-dz*(pos[c]-pos[a]))/len;
        if(altitude*scale<.08)continue;
        const fraction=Math.min(.28,(stall?.085:.145)/(scale*altitude)), base=pos.length/3;
        for(const v of [a,b])for(const f of [0,fraction]){
          pos.push(pos[v]+f*(pos[c]-pos[v]),stall?-.005:f?.15:.164,pos[v+2]+f*(pos[c+2]-pos[v+2]));
          const light=stall ? (f?.63:.84) : f?.39:.83;
          colors.push(light,light,light*.96);
        }
        idx.push(base,base+1,base+2,base+1,base+3,base+2);
      }
    }
    if(!lot && !stall)for(const ring of item.rings) for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];
      if(a[0]===b[0] && a[1]===b[1]) continue;
      const k=pos.length/3;
      for(const p of [a,b]) for(const h of [0,.14]){
        pos.push(p[0]-item.center[0],h,item.center[1]-p[1]);
        const tone=h ? .61 : .16;
        colors.push(tone,tone,tone*.97);
      }
      idx.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    const mesh=new engine.Geometry();
    mesh.setAttribute("position",new engine.Attribute(new Float32Array(pos),3));
    mesh.setAttribute("color",new engine.Attribute(new Float32Array(colors),3));
    mesh.setIndex(idx);
    return mesh;
  }
  const path=item.rings[0],vertices=[],colors=[],indices=[];
  for(let i=1;i<path.length;i++){
    const [x,y]=path[i-1], [u,v]=path[i], len=Math.hypot(u-x,v-y);
    if(len<.01)continue;
    const nx=(y-v)/(len*scale),ny=(u-x)/(len*scale);
    const band=(a,b,level,color)=>{
      const start=vertices.length/3;
      for(const [e,n] of [[x,y],[u,v]])for(const width of [a,b]){
        vertices.push(e+nx*width-item.center[0],level,item.center[1]-n-ny*width);
        colors.push(...color);
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3);
    };
    if(item.kind==="access"){
      const r=item.width*scale/2;
      band(-r,r,-.015,[.22,.24,.26]);
      for(const side of [-1,1]){
        const w=r*side;
        band(w-.06,w+.06,-.01,[.51,.53,.54]);
        const inner=w-side*.19;
        band(inner-.07,inner+.07,-.011,[.145,.154,.165]);
        for(const at of [i-1,i]){
          if(!item.gates.includes(item.rings[0][at]) || at===i-1 && i>1)continue;
          const [e,n]=item.rings[0][at],base=vertices.length/3;
          for(const j of [-.11,.11])for(const h of [0,1]){
            vertices.push(e+nx*(w+j)-item.center[0],h,item.center[1]-n-ny*(w+j));
            colors.push(...(h?[.89,.54,.06]:[.16,.17,.19]));
          }
          indices.push(base,base+1,base+2,base+1,base+2,base+3);
        }
      }
    }else if(item.kind==="bank"){
      // Keep the two shoulders inside the measured bank strip.
      band(-.58,-.42,-.009,[.18,.24,.128]);
      band(-.42,.12,-.008,[.25,.32,.19]);
      band(.12,.38,-.009,[.19,.25,.144]);
      band(.38,.58,-.009,[.135,.186,.105]);
    }else{
      band(-1.28,1.28,-.011,[.16,.15,.14]);
      for(const rail of [-.72,.72])band(rail-.08,rail+.08,-.006,[.5,.51,.52]);
    }
  }
  const shape=new engine.Geometry();
  shape.setAttribute("position",new engine.Attribute(new Float32Array(vertices),3));
  shape.setAttribute("color",new engine.Attribute(new Float32Array(colors),3));
  shape.setIndex(indices);return shape;
}

// Decorative trees are optional. Conservatively omit them around water and
// tracks, including islands within a water polygon. Bound per-frame work even
// for a coastline with thousands of vertices by preparing boxes on selection.
export function treeExclusions(items, scale) {
  const boxes=[];
  for (const item of items) {
    if (item.kind!=="water" && item.kind!=="track" && item.kind!=="lot") continue;
    const line=item.rings[0];
    const pad=(item.kind==="track" ? 3.5 : 2)/scale + (item.closed ? 0 : (item.width || 0)*.5);
    const stride=item.closed ? line.length : Math.max(4,Math.ceil(line.length/8));
    for(let start=0;start<line.length-1;start+=stride) {
      let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
      for(let i=start;i<line.length && i<=start+stride;i++) {
        const [x,y]=line[i];
        west=Math.min(west,x);east=Math.max(east,x);
        south=Math.min(south,y);north=Math.max(north,y);
      }
      boxes.push([west-pad,south-pad,east+pad,north+pad]);
    }
  }
  return boxes;
}

// A common metric origin keeps waves continuous across adjacent polygons.
export function waterMetres(position,center,scale) {
  const xy=new Float32Array(position.count*2);
  for(let i=0;i<position.count;i++){
    xy[2*i]=(center[0]+position.getX(i))*scale;
    xy[2*i+1]=(position.getZ(i)-center[1])*scale;
  }
  return xy;
}

// Map meshes arrive nearest first. Only use supports the deck actually draws.
export function waterSupports(items,scale,out) {
  out.fill(1e4);
  let i=0;
  for(const item of items) if(item.kind==="deck" && item.raise===1 && item.piers && !item.rings?.[0]?.some(p=>p[4]>0)){
    for(const [x,y] of item.piers){
      if(i>=out.length)return;
      if(!Number.isFinite(x+y))continue;
      out[i++]=x*scale; out[i++]=-y*scale;
    }
  }
}

// All animated terms have integer phase multipliers, including the half wave.
export function waterBase() {
  // Three.js CustomBlending, SrcAlphaFactor and OneMinusSrcAlphaFactor.
  return {color:'#52788c',side:2,transparent:false,opacity:.86,depthWrite:false,
    depthTest:false,blending:5,blendSrc:204,blendDst:205};
}
export function wavePhase(phase,dt,low=false) {
  if (low) return phase;
  return (phase+(dt>0 ? Math.min(.1,dt) : 0)*.62)%(2*Math.PI);
}

// Conservative low-detail culling for a fixed forward view only. Preserve
// nearby scenery and a margin for steering between map scans.
export function outsideDriveView(forward,side,radius,cone) {
  return cone>0 && cone<1 && Math.abs(side)-radius>54 &&
    Math.abs(side)-radius>24+(Math.max(0,forward+radius)+30)*(cone+.42);
}
