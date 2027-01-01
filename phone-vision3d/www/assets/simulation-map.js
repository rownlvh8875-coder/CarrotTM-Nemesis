import { sceneryObject, addRoadLevels } from './map-scenery.js';
import { RoadNet, roadWay, assignPiers } from './road-levels.mjs';

const sampleStep = 2;
const blockLength = 44;
const chunkLength = blockLength * 4;
// A loop of road features to look at: a junction, an overpass, a way out and a way in.
const circuit = chunkLength * 6;
const places = { junction: 220, overpass: 400, exit: 590, merge: 960 };

/** Metres to the next way out of the loop. */
export const nextExit = s => ((places.exit - s) % circuit + circuit) % circuit;

function variation(block, side, salt) {
  let value = Math.imul(block * 2 + (side > 0 ? 1 : 0) + salt * 923, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

export class SimulationMap {
  constructor(roadHeading, roadEdges) {
    this.roadHeading = roadHeading;
    this.roadEdges = roadEdges;
    this.map = { origin: [0, 0], objects: [], attribution: '' };
    this.reset();
  }

  reset() {
    this.firstSample = -chunkLength / sampleStep;
    this.road = [[0, 0]];
    this.chunks = new Map();
    this.nearbyChunk = null;
    this.map.objects = [];
    this.map.net = null;
  }

  fillRoad(until) {
    let index = this.firstSample + this.road.length - 1;
    while (index * sampleStep < until) {
      const [east, north] = this.road.at(-1);
      const angle = this.roadHeading((index + 0.5) * sampleStep);
      this.road.push([east + Math.cos(angle) * sampleStep, north + Math.sin(angle) * sampleStep]);
      index++;
    }
  }

  point(station, lateral) {
    const step = station / sampleStep;
    const index = Math.floor(step);
    const [eastA, northA] = this.road[index - this.firstSample];
    const [eastB, northB] = this.road[index + 1 - this.firstSample];
    const weight = step - index;
    const angle = this.roadHeading(station);
    return [eastA + (eastB - eastA) * weight - Math.sin(angle) * lateral,
      northA + (northB - northA) * weight + Math.cos(angle) * lateral];
  }

  buildChunk(chunk) {
    const features = [];
    const start = chunk * chunkLength;
    for (let block = start / blockLength; block < (start + chunkLength) / blockLength; block++) {
      const station = block * blockLength;
      for (const edge of this.roadEdges) {
        const sign = Math.sign(edge);
        const sidewalkCenter = edge + sign * 1.9;
        const pavement = [];
        for (let offset = 0; offset <= blockLength; offset += 4) {
          if (this.paved(station + offset, sign)) pavement.push(this.point(station + offset, sidewalkCenter));
        }
        const taken = this.taken(station, sign);
        const sidewalk = pavement.length > 1 && sceneryObject('sidewalk', false, [pavement], 0, 2);
        if (sidewalk) features.push(sidewalk);

        // A town around the junction, scattered houses elsewhere.
        const town = this.town(station);
        const setback = edge + sign * (10.5 + 2.7 * variation(block, sign, 1));
        const farEdge = setback + sign * ((town ? 15 : 8.5) + 7 * variation(block, sign, 2));
        const front = station + (town ? 2 : 7) + 4 * variation(block, sign, 3);
        const back = front + (town ? 30 : 13) + (town ? 7 : 11) * variation(block, sign, 4);
        const height = town ? 11 + 26 * variation(block, sign, 5) : 4.5 + 8 * variation(block, sign, 5);
        const ring = [
          this.point(front, setback), this.point(back, setback),
          this.point(back, farEdge), this.point(front, farEdge),
        ];
        const building = !taken && sceneryObject('building', true, [ring], height, 0);
        if (building) features.push({...building, shade: variation(block, sign, 6), facade: town && variation(block, sign, 7) > .5 ? 'office' : town ? 'neutral' : 'home'});
      }
    }
    return features;
  }

  town(station) { return ((station % circuit) + circuit) % circuit < 360; }

  // The sidewalk ends at the corner of a street and leaves room for a ramp.
  paved(station, sign) {
    const at = ((station % circuit) + circuit) % circuit;
    if (this.structures && at>=675 && at<=886) return false;
    return Math.abs(at - places.junction) > 15 && !(sign < 0 && (at > places.exit - 4 && at < places.exit + 150 || at > places.merge - 150 && at < places.merge + 4));
  }

  // Blocks that a side road or a ramp runs through stay free of houses.
  taken(station, sign) {
    const at = ((station % circuit) + circuit) % circuit, near = (from, to) => at + blockLength > from && at < to;
    return (this.structures && (near(48,202) || near(665,891))) || near(places.junction - 12, places.junction + 12) || near(places.overpass - 16, places.overpass + 16) ||
      sign < 0 && (near(places.exit - 10, places.exit + 150) || near(places.merge - 150, places.merge + 10));
  }

  // The same road net a downloaded map gives, for the stretch in memory.
  roads(first, last) {
    const net = new RoadNet(), objects = [], from = first * chunkLength, to = (last + 3) * chunkLength;
    const lane = -this.roadEdges[0] > 0 ? this.roadEdges[0] : this.roadEdges[1];
    const piers = [];
    const middle = (this.roadEdges[0] + this.roadEdges[1]) / 2, crossings = [];
    const add = (tags, points, keys) => {
      const way = net.add({...roadWay(tags), scale: 1}, points, keys.map((k, i) => k ?? `${tags.id}/${i}`));
      if (way.deck) return;
      if (tags.id !== 'main') objects.push({...sceneryObject('road', false, [points], 0, way.width), way});
    };
    const main = [], mainKeys = [], joints = new Map();
    for (let loop = Math.floor(from / circuit) - 1; loop <= Math.ceil(to / circuit); loop++) {
      // The demonstration route alone has a synthetic river crossing.
      const bank = loop*circuit+705;
      if(this.structures && bank>=from && bank+144<to) {
        const ring=[];
        for(const side of [1,-1]) for(let k=0;k<=12;k++) {
          const t=side>0?k:12-k;
          ring.push(this.point(bank+t*12,side*(112+5*Math.sin(.6*t))));
        }
        const river=sceneryObject('water',true,[ring],0,0);
        if (river) objects.push(river);
      }
      for (const [name, at] of Object.entries(places)) {
        const s = loop * circuit + at;
        if (s < from + 170 && name === 'merge' || s < from + 30 || s > to - 190) continue;
        if (name !== 'overpass') joints.set(s, name + s);
        const line = (list) => list.map(([ds, d]) => this.point(s + ds, d));
        if (name === 'junction') {
          add({id: name + s, highway: 'secondary', lanes: '4'}, line([[0, 120], [0, 60], [0, middle], [0, -60], [0, -120]]), [null, null, name + s, null, null]);
          for (const ds of [-11, 11]) crossings.push([this.point(s + ds, this.roadEdges[0]), this.point(s + ds, this.roadEdges[1])]);
          // Across the side street too, in line with the pavement.
          for (const edge of this.roadEdges) {
            const d = edge + Math.sign(edge) * 4.2;
            crossings.push([this.point(s - 6.4, d), this.point(s + 6.4, d)]);
          }
        } else if (name === 'overpass') {
          if(this.structures) piers.push(...line([[6,30],[2.2,11],[-2.2,-11],[-6,-30]]));
          add({id: 'west' + s, highway: 'primary', lanes: '4'}, line([[24, 150], [18, 90]]), [null, 'west' + s]);
          add({id: name + s, highway: 'primary', lanes: '4', bridge: 'yes', layer: '1'}, line([[18, 90], [6, 30], [-6, -30], [-18, -90]]), ['west' + s, null, null, 'east' + s]);
          add({id: 'east' + s, highway: 'primary', lanes: '4'}, line([[-18, -90], [-24, -150]]), ['east' + s, null]);
        } else {
          const out = [[0, middle], ...Array.from({length: 16}, (_, i) => [18 + i * (this.structures ? 5.5 : 10), lane + 1.4 - 54 * (i / 15) ** 2.4])];
          const path = name === 'exit' ? out : out.map(([ds, d]) => [-ds, d]).reverse();
          add({id: name + s, highway: 'trunk_link', destination: this.structures && name==='exit' ? '모의 분기' : '', oneway: 'yes'}, line(path),
            path.map((_, i) => i === (name === 'exit' ? 0 : path.length - 1) ? name + s : null));
        }
      }
    }
    const stops = new Set(joints.keys());
    for (let s = from; s <= to - sampleStep; s += 22) stops.add(s);
    for (const s of [...stops].sort((a, b) => a - b)) { main.push(this.point(s, middle)); mainKeys.push(joints.get(s) ?? 'm' + s); }
    add({id: 'main', highway: 'trunk', oneway: 'yes', lanes: '3'}, main, mainKeys);
    addRoadLevels(net, objects, { bridge: 0, crossing: 0 });
    if(piers.length) assignPiers(objects,piers);
    for (const line of crossings) objects.push({...sceneryObject('crossing', false, [line], 0, 3.4), step: .86});
    this.map.net = net;
    return objects.filter(item => item.kind !== 'patch');
  }

  prepare(station) {
    const chunk = Math.floor(station / chunkLength);
    if (chunk === this.nearbyChunk) return;
    if ((chunk - 1) * chunkLength / sampleStep < this.firstSample) this.reset();

    const first = Math.max(-1, chunk - 1);
    const last = chunk + 1;
    this.fillRoad((last + 3) * chunkLength + sampleStep);
    for (const key of this.chunks.keys()) {
      if (key < first || key > last) this.chunks.delete(key);
    }
    for (let index = first; index <= last; index++) {
      if (!this.chunks.has(index)) this.chunks.set(index, this.buildChunk(index));
    }
    this.map.objects = [...this.chunks.values()].flat().concat(this.roads(first, last));
    this.nearbyChunk = chunk;

    const cutoff = first * chunkLength / sampleStep;
    if (cutoff > this.firstSample) {
      this.road.splice(0, cutoff - this.firstSample);
      this.firstSample = cutoff;
    }
  }

  pose(ego) {
    if (!Number.isFinite(ego?.s) || ego.s < 0) return null;
    this.prepare(ego.s);
    const [x, y] = this.point(ego.s, ego.d);
    const course = Math.PI / 2 - this.roadHeading(ego.s) - Math.atan2(ego.vd, Math.max(1, ego.v));
    return { x, y, course, scale: 1 };
  }
}


export function structurePreview(source) {
  const at = source.ego.s % circuit;
  const bridge = at >= 675 && at < 886 ? 886-at : 0;
  const entry = 65-at, exit = 196-at;
  const tunnel = exit > -24 ? {entry, exit,
    center: x => -source.toEgo(source.ego.s+x,0).yl} : null;
  return {bridge,tunnel};
}

export function structureZone(s) {
  const at = ((s % circuit) + circuit) % circuit;
  return (at>=48 && at<=202) || (at>=379 && at<=421) || (at>=665 && at<=891);
}
