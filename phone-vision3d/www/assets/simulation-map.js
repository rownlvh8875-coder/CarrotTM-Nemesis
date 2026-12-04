import { sceneryObject } from './map-scenery.js';

const sampleStep = 2;
const blockLength = 44;
const chunkLength = blockLength * 4;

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
        for (let offset = 2; offset <= blockLength - 2; offset += 4) {
          pavement.push(this.point(station + offset, sidewalkCenter));
        }
        const sidewalk = sceneryObject('sidewalk', false, [pavement], 0, 2);
        if (sidewalk) features.push(sidewalk);

        const setback = edge + sign * (10.5 + 2.7 * variation(block, sign, 1));
        const farEdge = setback + sign * (8.5 + 7 * variation(block, sign, 2));
        const front = station + 7 + 4 * variation(block, sign, 3);
        const back = front + 13 + 11 * variation(block, sign, 4);
        const height = 4.5 + 8 * variation(block, sign, 5);
        const ring = [
          this.point(front, setback), this.point(back, setback),
          this.point(back, farEdge), this.point(front, farEdge),
        ];
        const building = sceneryObject('building', true, [ring], height, 0);
        if (building) features.push(building);
      }
    }
    return features;
  }

  prepare(station) {
    const chunk = Math.floor(station / chunkLength);
    if (chunk === this.nearbyChunk) return;
    if ((chunk - 1) * chunkLength / sampleStep < this.firstSample) this.reset();

    const first = Math.max(-1, chunk - 1);
    const last = chunk + 1;
    this.fillRoad((last + 1) * chunkLength + sampleStep);
    for (const key of this.chunks.keys()) {
      if (key < first || key > last) this.chunks.delete(key);
    }
    for (let index = first; index <= last; index++) {
      if (!this.chunks.has(index)) this.chunks.set(index, this.buildChunk(index));
    }
    this.map.objects = [...this.chunks.values()].flat();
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
