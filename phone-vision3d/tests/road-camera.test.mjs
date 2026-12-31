import test from "node:test";
import assert from "node:assert/strict";
import {readCameraPacket,nalUnits,H264Fragments,FrameClock} from "../www/assets/h264-fragments.mjs";

const sps=[0x67,0x64,0,0x28,1,2,3], pps=[0x68,9,8];
const annexB=(...units)=>Uint8Array.from(units.flatMap((u,i)=>i ? [0,0,1,...u] : [0,0,0,1,...u]));
function packet(meta,body) {
  const head=new TextEncoder().encode(JSON.stringify(meta)), out=new Uint8Array(4+head.length+body.length);
  new DataView(out.buffer).setUint32(0,head.length);
  out.set(head,4); out.set(body,4+head.length);
  return out.buffer;
}
const boxes=(bytes,from=0,to=bytes.length)=>{
  const view=new DataView(bytes.buffer,bytes.byteOffset), out={};
  for(let at=from;at<to;){
    const size=view.getUint32(at);
    assert.ok(size>=8 && at+size<=to,"box size");
    out[String.fromCharCode(...bytes.subarray(at+4,at+8))]=[at+8,at+size];
    at+=size;
  }
  return out;
};

test("a camera message is split into its description and its picture",()=>{
  const p=readCameraPacket(packet({frameId:7,width:1344,height:760,keyFrame:true,timestampEof:5e9},[1,2,3]));
  assert.deepEqual([p.key,p.width,p.height,p.time,[...p.data]],[true,1344,760,5000,[1,2,3]]);
  assert.equal(readCameraPacket(new ArrayBuffer(3)),null);
  assert.equal(readCameraPacket(Uint8Array.from([0,0,0,99,1]).buffer),null);
  assert.equal(readCameraPacket(packet({keyFrame:true},[])),null);
  assert.equal(readCameraPacket(Uint8Array.from([0,0,0,2,1,2,3]).buffer),null);
});

test("units are found behind short and long start codes",()=>{
  assert.deepEqual(nalUnits(annexB(sps,pps,[0x65,5,0])).map(u=>[...u]),[sps,pps,[0x65,5]]);
  assert.deepEqual(nalUnits(Uint8Array.from([1,2,3])),[]);
});

test("nothing is emitted before a key picture, then one init and valid fragments",()=>{
  const f=new H264Fragments(), size={width:1344,height:760};
  assert.equal(f.push({...size,key:false,time:0,data:annexB([0x41,1])}),null);
  assert.equal(f.push({...size,key:true,time:0,data:annexB([0x65,1])}),null,"no parameters yet");
  const first=f.push({...size,key:true,time:50,data:annexB([9,16],sps,pps,[0x65,7,7])});
  assert.equal(first.codec,"avc1.640028");
  assert.deepEqual(Object.keys(boxes(first.init)),["ftyp","moov"]);
  const top=boxes(first.fragment);
  assert.deepEqual(Object.keys(top),["moof","mdat"]);
  assert.deepEqual([...first.fragment.subarray(...top.mdat)],[0,0,0,3,0x65,7,7],"length prefixed, without parameters");
  // The data offset in the fragment header points at the picture.
  const traf=boxes(first.fragment,...boxes(first.fragment,...top.moof).traf);
  assert.equal(new DataView(first.fragment.buffer).getUint32(traf.trun[0]+8),top.mdat[0]);
  const next=f.push({...size,key:false,time:100,data:annexB([0x41,1])});
  assert.equal(next.init,undefined);
  assert.ok(Math.abs(next.start-first.start-.05)<.001);
});

test("after a gap the stream waits for a key picture and leaves no hole in time",()=>{
  const f=new H264Fragments(), size={width:640,height:400};
  f.push({...size,key:true,time:0,data:annexB(sps,pps,[0x65,1])});
  f.gap();
  assert.equal(f.push({...size,key:false,time:50,data:annexB([0x41,1])}),null);
  const again=f.push({...size,key:true,time:4000,data:annexB([0x65,1])});
  assert.ok(again.start>0 && again.start<=.1);
  const changed=f.push({...size,width:1344,height:760,key:true,time:4050,data:annexB(sps,pps,[0x65,1])});
  assert.ok(changed.init,"another size needs another init");
});

test("a picture is dated by the comma's clock, not by network jitter",()=>{
  const c=new FrameClock();
  c.add(0,1000,5000);
  c.add(.05,1050,5130);
  c.add(.10,1100,5102);
  assert.equal(c.at(.05),5050);
  assert.equal(c.at(.1004),5100);
  assert.equal(c.at(9),null);
  c.add(.15,NaN,5160);
  assert.equal(c.at(.15),5160);
});
