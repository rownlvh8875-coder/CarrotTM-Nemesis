import { cellE7, decodeTile } from "./storage.mjs";

// One file with all HLT1 tiles of a stretch of road: "HLP1", the length of the
// manifest, the manifest, then the tiles in the order the manifest lists them.
const magic = 0x484c5031;
export const maxPackBytes = 24 * 1024 * 1024;
const maxManifestBytes = 1024 * 1024;

export function writePack(manifest, tiles) {
  const text = new TextEncoder().encode(JSON.stringify(manifest));
  const names = Object.keys(manifest.tiles);
  const out = new Uint8Array(8 + text.length + names.reduce((sum, name) => sum + tiles.get(name).length, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, magic);
  view.setUint32(4, text.length);
  out.set(text, 8);
  let offset = 8 + text.length;
  for (const name of names) { out.set(tiles.get(name), offset); offset += tiles.get(name).length; }
  return out;
}

export function readPack(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 8 || bytes.length > maxPackBytes) throw Error("24 MB 이하 정밀 차선 파일을 선택하세요.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(4);
  if (view.getUint32(0) !== magic) throw Error("당근 TM용 정밀 차선 파일(.cthd)이 아닙니다.");
  const broken = () => Error("파일이 손상됐습니다. 다시 복사하세요.");
  if (length > maxManifestBytes || 8 + length > bytes.length) throw broken();
  let manifest;
  try { manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, 8 + length))); } catch { throw broken(); }
  const numbers = manifest?.a2LaneNumbers;
  if (manifest?.format !== "HLT1" || manifest.tileSizeE7 !== cellE7 || typeof manifest.tiles !== "object" || !manifest.tiles
      || !Array.isArray(numbers) || numbers.length > 65536 || numbers[0] !== 0
      || !numbers.every(value => Number.isInteger(value) && value >= 0 && value <= 20)) throw broken();
  const tiles = new Map();
  let offset = 8 + length;
  for (const [name, size] of Object.entries(manifest.tiles)) {
    if (!/^-?\d{1,5}_-?\d{1,5}\.hlt$/.test(name) || !Number.isInteger(size) || size < 8 || offset + size > bytes.length) throw broken();
    const tile = bytes.subarray(offset, offset + size);
    // Look at every tile now: a bad file must be refused here, not while driving.
    try { decodeTile(tile); } catch { throw broken(); }
    tiles.set(name, tile);
    offset += size;
  }
  if (!tiles.size || offset !== bytes.length) throw broken();
  return { name: String(manifest.name ?? "이름 없는 구간").slice(0, 60), version: String(manifest.version ?? "").slice(0, 40), laneNumbers: numbers, tiles };
}
