export const cellE7 = 50000;
const maxBytes = 512 * 1024;
const packUrl = new URL("../../hdlanes/", import.meta.url);
const cell = degrees => Math.floor(Math.round(degrees * 1e7) / cellE7);
export const tileName = (lat, lon) => `${cell(lat)}_${cell(lon)}.hlt`;

// HLT1 uses network byte order and signed E7 coordinates.
export function decodeTile(bytes, laneNumbers) {
  if (bytes.byteLength < 8 || bytes.byteLength > maxBytes) throw Error("HLT1 size");
  const data = ArrayBuffer.isView(bytes)
    ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new DataView(bytes);
  if (data.getUint32(0) !== 0x484c5431) throw Error("HLT1 header");
  const count = data.getUint32(4);
  if (count < 1 || count > 2048) throw Error("HLT1 line count");
  let offset = 8;
  const lines = [];
  for (let i = 0; i < count; i++) {
    if (offset + 18 > data.byteLength) throw Error("HLT1 line header");
    const id = data.getInt32(offset), right = data.getInt32(offset + 4), left = data.getInt32(offset + 8);
    const type = data.getUint16(offset + 12), kind = data.getUint16(offset + 14), points = data.getUint16(offset + 16);
    offset += 18;
    if (id <= 0 || right < 0 || left < 0 || points < 2 || offset + 8 * points > data.byteLength) throw Error("HLT1 line");
    const lat = new Int32Array(points), lon = new Int32Array(points);
    let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
    for (let p = 0; p < points; p++, offset += 8) {
      lat[p] = data.getInt32(offset);
      lon[p] = data.getInt32(offset + 4);
      if (Math.abs(lat[p]) > 9e8 || Math.abs(lon[p]) > 18e8) throw Error("HLT1 coordinates");
      south = Math.min(south, lat[p]); north = Math.max(north, lat[p]);
      west = Math.min(west, lon[p]); east = Math.max(east, lon[p]);
    }
    const laneNo = type === 0 && kind === 0 ? laneNumbers?.[id] || null : null;
    lines.push({ id, right, left, type, kind, laneNo, lat, lon, south, north, west, east });
  }
  if (offset !== data.byteLength) throw Error("HLT1 trailing bytes");
  return lines;
}

// Only load on demand. Returning the tile by the current fix's cell also
// prevents a late asynchronous response from painting the preceding cell.
export class TileStore {
  constructor(load = url => fetch(new URL(url, packUrl))) {
    this.load = load;
    this.cache = new Map();
    this.pending = new Set();
    this.retryAt = new Map();
    this.packs = [];
  }
  // Opened files. Where two of them meet, the one with more of the cell is used.
  setPacks(packs) {
    this.packs = packs;
    this.cache.clear();
  }
  fromPacks(name) {
    const key = `pack/${name}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const pack = this.packs.filter(p => p.tiles.has(name)).sort((a, b) => b.tiles.get(name).length - a.tiles.get(name).length)[0];
    if (!pack) return null;
    const tile = decodeTile(pack.tiles.get(name), pack.laneNumbers);
    this.keep(key, tile);
    return tile;
  }
  keep(key, tile) {
    if (this.cache.size >= 4) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(key, tile);
  }
  at(lat, lon, now) {
    const own = this.packs.length ? this.fromPacks(tileName(lat, lon)) : null;
    if (own) return own;
    const key = this.files ? tileName(lat, lon) : "manifest.json";
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.files && !Object.hasOwn(this.files, key)) return null;
    if (!this.pending.has(key) && !(now < this.retryAt.get(key))) {
      this.pending.add(key);
      this.read(key).catch(() => this.retryAt.set(key, now + 5000)).finally(() => this.pending.delete(key));
    }
    return null;
  }
  async read(key) {
    const response = await this.load(key);
    if (!response.ok) throw Error("HD tile load");
    if (key === "manifest.json") {
      const manifest = await response.json();
      if (manifest.format !== "HLT1" || manifest.tileSizeE7 !== cellE7 || !manifest.tiles) throw Error("HD manifest");
      this.files = manifest.tiles;
      const numbers = manifest.a2LaneNumbers;
      if (Array.isArray(numbers) && numbers.length <= 16384 && numbers[0] === 0
          && numbers.every(value => Number.isInteger(value) && value >= 0 && value <= 20)) {
        this.laneNumbers = numbers;
      }
    } else {
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== this.files[key]) throw Error("HD tile length");
      const tile = decodeTile(bytes, this.laneNumbers);
      this.keep(key, tile);
    }
    this.retryAt.delete(key);
  }
}
