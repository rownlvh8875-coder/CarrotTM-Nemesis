// The comma's road picture (H.264, Annex B) as fragments of an MP4 file, so
// that the phone's own video decoder can play it. Nothing is re-encoded.
const TIMESCALE = 90000;
const text = new TextDecoder();

/** 4 bytes of length, a JSON description, then the picture. Null when damaged. */
export function readCameraPacket(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 6) return null;
  const size = new DataView(buffer).getUint32(0);
  if (size < 2 || size > 65536 || 4+size >= buffer.byteLength) return null;
  try {
    const meta = JSON.parse(text.decode(new Uint8Array(buffer,4,size)));
    const stamp = Number(meta.timestampEof) || Number(meta.timestampSof);
    return {
      key: meta.keyFrame === true, width: meta.width|0, height: meta.height|0,
      time: stamp > 0 ? stamp/1e6 : NaN, data: new Uint8Array(buffer,4+size),
    };
  } catch { return null; }
}

export function nalUnits(data) {
  const starts = [];
  for (let i=2; i<data.length; i++) {
    if (data[i] > 1) i += 2;
    else if (data[i] === 1 && !data[i-1] && !data[i-2]) starts.push(i+1);
  }
  return starts.map((from,k) => {
    let to = k+1 < starts.length ? starts[k+1]-3 : data.length;
    while (to > from && !data[to-1]) to--;
    return data.subarray(from,to);
  }).filter(unit => unit.length);
}

const u16 = n => [n>>>8 & 255, n & 255];
const u32 = n => [n>>>24 & 255, n>>>16 & 255, n>>>8 & 255, n & 255];
function join(parts) {
  const out = new Uint8Array(parts.reduce((sum,part) => sum+part.length,0));
  let at = 0;
  for (const part of parts) { out.set(part,at); at += part.length; }
  return out;
}
function box(name, ...parts) {
  const body = join(parts);
  return join([u32(body.length+8),[...name].map(c => c.charCodeAt(0)),body]);
}
const zeros = n => new Uint8Array(n);
const matrix = [1,0,0,0,1,0,0,0,0x4000].flatMap((v,i) => i===8 ? u32(0x40000000) : u32(v*65536));

function initSegment(sps, pps, width, height) {
  const avcC = box("avcC",[1,sps[1],sps[2],sps[3],255,225],u16(sps.length),sps,[1],u16(pps.length),pps);
  const avc1 = box("avc1",zeros(6),u16(1),zeros(16),u16(width),u16(height),u32(0x480000),u32(0x480000),
    zeros(4),u16(1),zeros(32),u16(24),[255,255],avcC);
  const stbl = box("stbl",box("stsd",zeros(4),u32(1),avc1),box("stts",zeros(8)),box("stsc",zeros(8)),
    box("stsz",zeros(12)),box("stco",zeros(8)));
  const minf = box("minf",box("vmhd",u32(1),zeros(8)),
    box("dinf",box("dref",zeros(4),u32(1),box("url ",u32(1)))),stbl);
  const mdia = box("mdia",box("mdhd",zeros(12),u32(TIMESCALE),zeros(4),u16(0x55c4),zeros(2)),
    box("hdlr",zeros(8),[118,105,100,101],zeros(13)),minf);
  const tkhd = box("tkhd",u32(7),zeros(8),u32(1),zeros(24),matrix,u32(width*65536),u32(height*65536));
  // Without a duration the browser treats this as a live picture and keeps no reserve.
  const mvhd = box("mvhd",zeros(12),u32(TIMESCALE),zeros(4),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(2));
  const trex = box("trex",zeros(4),u32(1),u32(1),zeros(12));
  return join([box("ftyp",[105,115,111,53],u32(1),[105,115,111,53,97,118,99,49]),
    box("moov",mvhd,box("trak",tkhd,mdia),box("mvex",trex))]);
}

function fragment(sequence, start, duration, key, units) {
  const data = join(units.flatMap(unit => [u32(unit.length),unit]));
  const moof = offset => box("moof",box("mfhd",zeros(4),u32(sequence)),
    box("traf",box("tfhd",u32(0x020000),u32(1)),
      box("tfdt",u32(0x1000000),u32(Math.floor(start/2**32)),u32(start%2**32)),
      box("trun",u32(0x000701),u32(1),u32(offset),u32(duration),u32(data.length),u32(key ? 0x2000000 : 0x1010000))));
  return join([moof(moof(0).length+8),box("mdat",data)]);
}

export class H264Fragments {
  constructor() {
    this.sps = this.pps = null;
    this.sequence = this.next = 0;
    this.last = NaN;
    this.waiting = true;
    this.shape = "";
  }
  /** Pictures were lost. The following ones cannot be decoded without a key picture. */
  gap() { this.waiting = true; }

  push({key, width, height, time, data}) {
    const picture = [];
    let idr = false;
    for (const unit of nalUnits(data)) {
      const type = unit[0] & 31;
      if (type === 7 && unit.length > 3) this.sps = unit.slice();
      else if (type === 8) this.pps = unit.slice();
      else if (type !== 9) picture.push(unit);
      if (type === 5) idr = true;
    }
    key = key || idr;
    if (!picture.length || (this.waiting && !key) || !this.sps || !this.pps ||
        !(width > 0 && height > 0)) return null;
    // One unbroken timeline. A pause at the comma must not become a hole here.
    const step = Math.round(Math.max(20,Math.min(100,time-this.last || 50))*TIMESCALE/1000);
    const start = this.next;
    this.next += step;
    this.last = time;
    this.waiting = false;
    const out = {start:start/TIMESCALE, fragment:fragment(++this.sequence,start,step,key,picture)};
    const shape = [width,height,this.sps,this.pps].join();
    if (key && shape !== this.shape) {
      this.shape = shape;
      out.codec = "avc1."+Array.from(this.sps.subarray(1,4),n => n.toString(16).padStart(2,"0")).join("");
      out.init = initSegment(this.sps,this.pps,width,height);
    }
    return out;
  }
}

/** When a decoded picture was taken, on this phone's clock. */
export class FrameClock {
  constructor() { this.frames = []; }
  add(start, time, received) {
    this.frames.push({start,time,received});
    if (this.frames.length > 100) this.frames.shift();
  }
  at(start) {
    const frame = this.frames.find(f => Math.abs(f.start-start) < .008);
    if (!frame) return null;
    if (!Number.isFinite(frame.time)) return frame.received;
    // The quickest arrival is the closest to the true distance between the clocks.
    let offset = Infinity;
    for (const f of this.frames) if (f.received-f.time < offset) offset = f.received-f.time;
    return frame.time+offset;
  }
}
