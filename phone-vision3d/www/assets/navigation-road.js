const lampKinds = ['red', 'left', 'green', 'right', 'uturn'];
const lampNames = { red: '적색', left: '좌회전', green: '녹색', right: '우회전', uturn: '유턴' };
const maxMarkerDistance = 165;
const maxRibbonRows = 64;

function validDistance(value) {
  return Number.isFinite(value) && value > 0;
}

function readLanes(lane) {
  if (!lane?.present || !lane.visible || !Array.isArray(lane.available)) return null;
  const count = lane.count || lane.available.length;
  if (!Number.isInteger(count) || count < 2 || count > 10 || lane.available.length < count) return null;
  const recommended = lane.available.slice(0, count).map(value => value === true || value === 1);
  return recommended.some(Boolean) ? { count, recommended, distM: validDistance(lane.distanceM) ? lane.distanceM : null } : null;
}

export function readNavigationRoad(nav) {
  if (!nav?.connected || nav.navigationStatus?.offRoute) return null;
  const lanes = readLanes(nav.laneCurrent) ?? (Array.isArray(nav.laneAhead)
    ? nav.laneAhead.map(readLanes).filter(lane => lane && lane.distM !== null).sort((a, b) => a.distM - b.distM)[0] ?? null
    : null);
  const rawSignal = nav.trafficSignal;
  let signal = null;
  if (rawSignal?.visible) {
    const lamps = Object.fromEntries(lampKinds.map(kind => [kind, rawSignal[kind + 'Valid'] ? {
      on: rawSignal[kind + 'On'] === true,
      remainS: Math.max(0, Math.round(rawSignal[kind + 'RemainSec'] || 0)),
    } : null]));
    const known = lampKinds.some(kind => lamps[kind]);
    signal = {
      lamps, known, distM: validDistance(rawSignal.distanceM) ? rawSignal.distanceM : null,
      counterS: rawSignal.uiCounterValid ? Math.max(0, Math.round(rawSignal.uiCounterRemainSec || 0)) : null,
    };
  }
  const crossroad = nav.crossroad;
  return {
    lanes, signal,
    junction: crossroad?.visible && validDistance(crossroad.distanceM)
      ? { title: '교차로', distM: crossroad.distanceM } : null,
  };
}

export function readVehicleJunction(data, ageMs) {
  if (!(ageMs >= 0 && ageMs < 1500) || !validDistance(data?.vehicleNaviJunctionDistance)) return null;
  const title = { 1: '분기점', 2: '합류 지점' }[data.vehicleNaviJunctionType];
  return title ? { title, distM: data.vehicleNaviJunctionDistance } : null;
}

function sample(line, x) {
  const xs = line?.xf;
  const ys = line?.yl;
  if (!xs || xs.length < 2 || ys?.length !== xs.length || x < xs[0] || x > xs.at(-1)) return null;
  let left = 0;
  let right = xs.length - 1;
  while (right - left > 1) {
    const mid = (left + right) >> 1;
    if (x < xs[mid]) right = mid;
    else left = mid;
  }
  const span = xs[right] - xs[left];
  if (!(span > 0) || !Number.isFinite(ys[left]) || !Number.isFinite(ys[right])) return null;
  return ys[left] + (ys[right] - ys[left]) * (x - xs[left]) / span;
}

function roadPath(line) {
  if (!line?.xf || line.xf.length < 3 || line.xf[0] > 1) return [];
  const firstX = Math.max(0, line.xf[0]);
  const firstY = sample(line, firstX);
  if (firstY === null) return [];
  const path = [{ x: firstX, y: firstY, s: firstX }];
  for (let i = 0; i < line.xf.length; i++) {
    const x = line.xf[i];
    const y = line.yl[i];
    const previous = path.at(-1);
    if (!(x > previous.x) || !Number.isFinite(y)) continue;
    path.push({ x, y, s: previous.s + Math.hypot(x - previous.x, y - previous.y) });
  }
  return path;
}

function pointAlong(count, read, distance) {
  if (count < 2 || distance < read(0).s || distance > read(count - 1).s) return null;
  for (let i = 1; i < count; i++) {
    const b = read(i);
    if (distance > b.s) continue;
    const a = read(i - 1);
    const length = b.s - a.s;
    const tangent = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(length > 0 && tangent > 0)) return null;
    const ratio = (distance - a.s) / length;
    return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio,
      dx: (b.x - a.x) / tangent, dy: (b.y - a.y) / tangent };
  }
  return null;
}

function modelPoint(path, distance) {
  return pointAlong(path.length, i => path[i], distance);
}

function routePoint(route, distance) {
  return route?.n >= 3 ? pointAlong(route.n, i => ({ x: route.x[i], y: route.y[i], s: route.s[i] }), distance) : null;
}

function shift(point, distance) {
  return { x: point.x - point.dy * distance, y: point.y + point.dx * distance };
}

function confirmedLanes(geo) {
  return [0, 1, 2, 3].map(i => geo?.lanes?.[i]?.prob >= 0.63 ? geo.lanes[i] : null);
}

function section(lines, x) {
  const left = sample(lines[0], x);
  const right = sample(lines[1], x);
  return left !== null && right !== null && left - right >= 2.4 && left - right <= 4.8 ? [left, right] : null;
}

export function routeContinuation(model, route, width) {
  const end = model.at(-1)?.s;
  if (!(width >= 2.4 && width <= 4.8 && end >= 18) || !(route?.n >= 3)) return [];
  const observed = modelPoint(model, end);
  const mapped = routePoint(route, end);
  const before = modelPoint(model, end - 10);
  const mappedBefore = routePoint(route, end - 10);
  if (!observed || !mapped || !before || !mappedBefore ||
      Math.hypot(before.x - mappedBefore.x, before.y - mappedBefore.y) > 2.0 ||
      Math.hypot(observed.x - mapped.x, observed.y - mapped.y) > 2.4 ||
      observed.dx * mapped.dx + observed.dy * mapped.dy < 0.92) return [];
  const until = Math.min(165, route.s[route.n - 1]);
  const rows = [];
  for (let d = end; d <= until; d += 2.5) {
    const point = routePoint(route, d);
    if (!point) break;
    const fadeIn = Math.min(1, (d - end) / 10);
    const x = point.x + (observed.x - mapped.x) * (1 - fadeIn);
    const y = point.y + (observed.y - mapped.y) * (1 - fadeIn);
    const aligned = { ...point, x, y };
    rows.push([shift(aligned, width / 2), shift(aligned, -width / 2),
      fadeIn * Math.min(1, (until - d) / 13)]);
  }
  return rows;
}

function recommendedLaneSection(lines, edges, x, offset, estimate) {
  if (Math.abs(offset) <= 1) return section(lines.slice(offset + 1, offset + 3), x);

  const own = section(lines.slice(1, 3), x);
  const left = offset < 0;
  const adjoining = section(left ? lines.slice(0, 2) : lines.slice(2), x);
  const edge = sample(edges[left ? 0 : 1], x);
  if (!own || !adjoining || edge === null) return null;

  const width = (own[0] - own[1] + adjoining[0] - adjoining[1]) / 2;
  const farLanes = left ? estimate.position - 2 : estimate.count - estimate.position - 1;
  const boundary = adjoining[left ? 0 : 1];
  const sign = left ? 1 : -1;
  const margin = (edge - boundary) * sign - farLanes * width;
  if (margin < -0.25 || margin > 1.25) return null;

  const inner = boundary + sign * (Math.abs(offset) - 2) * width;
  return left ? [inner + width, inner] : [inner, inner - width];
}

function laneGuideRows(guide, estimate, lines, edges, approach) {
  if (!guide || guide.count !== estimate?.count || !estimate.position || !approach || approach.x > 100) return [];
  const start = Math.max(7, approach.x - 46);
  const end = approach.x - 2;
  const rows = [];
  for (const [index, recommended] of guide.recommended.entries()) {
    if (!recommended) continue;
    const offset = index + 1 - estimate.position;
    const strip = [];
    for (let x = start; x <= end; x += 2) {
      const pair = recommendedLaneSection(lines, edges, x, offset, estimate);
      if (!pair) break;
      const confidence = Math.abs(offset) <= 1 ? 1 : .62;
      strip.push([{ x, y: pair[0] - 0.13 }, { x, y: pair[1] + 0.13 },
        confidence * Math.min(1, (x - start) / 7, (end - x) / 6)]);
    }
    if (strip.length >= 2) rows.push(strip);
  }
  return rows;
}

function roadEdges(geo) {
  return [0, 1].map(i => geo?.edges?.[i]?.std <= 0.85 ? geo.edges[i] : null);
}

function intersectionRows(edges, point) {
  if (!point || point.x < 7 || point.x > 100) return [];
  const rows = [];
  for (const [offset, alpha] of [[-1.75, 0], [-0.6, 0.7], [0.25, 0.9], [1.2, 0]]) {
    const x = point.x + offset;
    const left = sample(edges[0], x);
    const right = sample(edges[1], x);
    if (left === null || right === null || left - right < 3 || left - right > 30) return [];
    rows.push([{ x, y: left - 0.2 }, { x, y: right + 0.2 }, alpha]);
  }
  return rows;
}

class RoadStrip {
  constructor(engine, scene, { color, opacity, height, order }) {
    const { Geometry, Attribute, Material, Mesh, DynamicDraw } = engine;
    this.height = height;
    this.positions = new Float32Array(maxRibbonRows * 2 * 3);
    this.colors = new Float32Array(maxRibbonRows * 2 * 4).fill(1);
    const geometry = new Geometry();
    geometry.setAttribute('position', new Attribute(this.positions, 3).setUsage(DynamicDraw));
    geometry.setAttribute('color', new Attribute(this.colors, 4).setUsage(DynamicDraw));
    const indices = [];
    for (let i = 0; i < maxRibbonRows - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometry.setIndex(indices);
    this.mesh = new Mesh(geometry, new Material({ color, opacity, vertexColors: true,
      transparent: true, depthWrite: false, side: 2 }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  draw(rows, color) {
    const count = Math.min(rows?.length ?? 0, maxRibbonRows);
    this.mesh.visible = count >= 2;
    if (!this.mesh.visible) return;
    if (color) this.mesh.material.color.set(color);
    for (let i = 0; i < count; i++) {
      const [left, right, alpha] = rows[i];
      for (const [column, point] of [[0, left], [1, right]]) {
        const index = i * 2 + column;
        this.positions[index * 3] = -point.y;
        this.positions[index * 3 + 1] = this.height;
        this.positions[index * 3 + 2] = -point.x;
        this.colors[index * 4 + 3] = alpha;
      }
    }
    const geometry = this.mesh.geometry;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
    geometry.setDrawRange(0, (count - 1) * 6);
  }
}

export class NavigationRoadScene {
  constructor(engine, world) {
    this.world = world;
    this.vector = new engine.Vector();
    this.signal = document.getElementById('roadSignal');
    this.signalLamps = [...this.signal.querySelectorAll('[data-signal-lamp]')];
    this.junction = document.getElementById('roadJunction');
    this.junctionText = this.junction.querySelector('span');
    this.continuation = new RoadStrip(engine, world.scene, { color: '#343b46', opacity: 0.8, height: 0.007, order: 1.04 });
    this.guide = Array.from({ length: 7 }, () => new RoadStrip(engine, world.scene,
      { color: '#55dbc9', opacity: 0.31, height: 0.027, order: 1.2 }));
    this.crossroad = new RoadStrip(engine, world.scene, { color: '#f2be69', opacity: 0.40, height: 0.029, order: 1.21 });
  }

  clear() {
    this.signal.hidden = true;
    this.junction.hidden = true;
    this.continuation.draw([]);
    this.crossroad.draw([]);
    for (const lane of this.guide) lane.draw([]);
  }

  project(point, up) {
    const pixel = this.world.project(this.vector.set(-point.y, up, -point.x));
    if (!pixel || pixel.x < 10 || pixel.x > this.world.width - 10 ||
        pixel.y < 88 || pixel.y > this.world.height - 38) return null;
    return pixel;
  }

  showJunction(info, point) {
    const pixel = point && this.project(point, 0.08);
    if (!pixel) {
      this.junction.hidden = true;
      return;
    }
    const text = info.title + ' ' + Math.max(1, Math.round(info.distM)) + ' m';
    if (this.junctionText.textContent !== text) this.junctionText.textContent = text;
    this.junction.style.transform = 'translate3d(' + pixel.x.toFixed(1) + 'px,' +
      pixel.y.toFixed(1) + 'px,0) translate(-88%, -7px)';
    this.junction.hidden = false;
  }

  showSignal(info, point, edges) {
    if (!point) {
      this.signal.hidden = true;
      return;
    }
    const right = sample(edges[1], point.x);
    const offset = right !== null ? Math.max(-9, Math.min(-1.8, right - point.y - 0.4)) : -2.0;
    const anchor = shift(point, offset);
    const head = this.project(anchor, 5.0);
    const foot = this.project(anchor, 0);
    if (!head || !foot || foot.y - head.y < 2) {
      this.signal.hidden = true;
      return;
    }
    const scale = Math.max(.62, Math.min(1.1, 1.14 - info.distM * 0.0042));
    this.signal.style.transform = 'translate3d(' + head.x.toFixed(1) + 'px,' + head.y.toFixed(1) + 'px,0)';
    this.signal.style.setProperty('--road-mast', Math.min(120, foot.y - head.y).toFixed(1) + 'px');
    this.signal.style.setProperty('--road-signal-scale', scale.toFixed(2));
    const active = lampKinds.filter(kind => info.lamps[kind]?.on);
    for (const element of this.signalLamps) {
      const kind = element.dataset.signalLamp;
      element.hidden = info.known ? !info.lamps[kind] : (kind !== 'red' && kind !== 'green' && kind !== 'left');
      element.classList.toggle('is-lit', !!info.lamps[kind]?.on);
    }
    this.signal.dataset.activeLamp = active[0] || 'unknown';
    this.signal.setAttribute('aria-label', '신호등 ' + Math.max(1, Math.round(info.distM)) +
      ' m' + (active.length ? ', ' + active.map(kind => lampNames[kind]).join(', ') : ''));
    this.signal.hidden = false;
  }

  update({ active, geo, route, nav, junction, estimate, theme, navTravel, junctionTravel }) {
    if (!active || !geo || (!nav && !junction && !route)) {
      this.clear();
      return;
    }
    const model = roadPath(geo.path);
    const at = distance => validDistance(distance) && distance <= maxMarkerDistance
      ? modelPoint(model, distance) ?? routePoint(route, distance) : null;
    const lines = confirmedLanes(geo);
    const edges = roadEdges(geo);
    const knownWidth = section(lines.slice(1, 3), 14);
    const ahead = routeContinuation(model, route, knownWidth ? knownWidth[0] - knownWidth[1] : 0);
    this.continuation.draw(ahead, theme === 'light' ? '#a7b1bc' : '#343b46');
    const navLanes = nav?.lanes;
    const rows = laneGuideRows(navLanes, estimate, lines, edges, at(navLanes?.distM - navTravel));
    for (let i = 0; i < this.guide.length; i++) this.guide[i].draw(rows[i]);
    const junctionPoint = at(junction?.distM - junctionTravel);
    this.crossroad.draw(intersectionRows(edges, junctionPoint));
    this.showJunction(junctionPoint ? { ...junction, distM: junction.distM - junctionTravel } : null, junctionPoint);
    const signal = nav?.signal;
    const signalDistance = signal?.distM - navTravel;
    this.showSignal(signal ? { ...signal, distM: signalDistance } : null, at(signalDistance), edges);
  }
}
