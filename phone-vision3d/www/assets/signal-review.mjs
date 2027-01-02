// Analyze only a file the user picks. Never run in the drive renderer.
import {candidate,signShapes} from "./signal-study.mjs";
const MB=1024*1024;

// Only aggregate photos from the same apparent pair, in normalized units.
export function alignedPair(a,b){
  if(!a && !b)return true;
  if(!(a?.gap>0 && b?.gap>0))return false;
  const span=Math.min(a.gap,b.gap);
  return Math.abs(a.x-b.x)<.48*span && Math.abs(a.y-b.y)<.35*span &&
    b.gap>=.78*a.gap && b.gap<=1.65*a.gap;
}
export async function review(file, classify=colourOf) {
  if (!file?.size || file.size>192*MB) throw Error("size");
  const magic=new Uint8Array(await file.slice(0,2).arrayBuffer());
  let stream=file.stream();
  if (magic[0]===31 && magic[1]===139) stream=stream.pipeThrough(new DecompressionStream("gzip"));
  const totals={red:0,amber:0,green:0,unknown:0,photos:0};
  let pending="", bytes=0;
  let prior=null, consecutive=0;
  const decoder=new TextDecoder();
  async function line(s) {
    if(s.length>6*MB) throw Error("line");
    if(!s.includes('"signalPicture"')) return;
    const row=JSON.parse(s);
    if(row.service!=="signalPicture") return;
    if(++totals.photos>500) throw Error("count");
    const observation=await classify(row.decoded);
    const result=typeof observation==="object" ? observation?.colour : observation;
    if(observation?.shapes){
      totals.shapes??={round:0,board:0};
      if(observation.shapes.round) totals.shapes.round++;
      if(observation.shapes.board) totals.shapes.board++;
      if(observation.shapes.board && observation.strokes) totals.strokeBoards=(totals.strokeBoards||0)+1;
    }
    totals[result || "unknown"]++;
    // Count a run once. Do not link different junctions or repeat a frame.
    const distance=row.decoded?.junction;
    if(result && row.decoded?.mapped===true && Number.isFinite(distance) &&
       distance>=0 && distance<=130 && Number.isFinite(row.t)) {
      const dt=row.t-prior?.at;
      const join=prior && alignedPair(prior.geometry,observation?.geometry) && prior.colour===result && dt>=.25 && dt<=3.6 &&
        distance<=prior.distance+3 && prior.distance-distance<=dt*45+3;
      consecutive=join ? consecutive+1 : 1;
      if (consecutive===3) {
        totals.runs ??= {red:0,amber:0,green:0};
        totals.runs[result]++;
      }
      prior={at:row.t,colour:result,distance,geometry:observation?.geometry};
    } else {
      prior=null;
      consecutive=0;
    }
  }
  const reader=stream.getReader();
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>192*MB) throw Error("large");
      const lines=(pending+decoder.decode(value,{stream:true})).split("\n");
      pending=lines.pop();
      if(pending.length>6*MB) throw Error("large");
      for(const text of lines) if(text.includes('"signalPicture"')) await line(text);
    }
    await line(pending+decoder.decode());
  } finally { await reader.cancel(); }
  return totals;
}

async function colourOf(photo) {
  if(typeof photo?.jpeg!=="string" || photo.jpeg.length>4*MB ||
     !Number.isInteger(photo.width) || photo.width<128 || photo.width>4096 ||
     !Number.isInteger(photo.height) || photo.height<40 || photo.height>2048) return null;
  const bytes=Uint8Array.from(atob(photo.jpeg),c=>c.charCodeAt(0));
  if(bytes[0]!==255 || bytes[1]!==216) return null;
  const width=Math.min(photo.width,526),height=Math.round(width*photo.height/photo.width);
  if(height>320 || height<40) return null;
  const picture=await createImageBitmap(new Blob([bytes],{type:"image/jpeg"}),{resizeWidth:width,resizeHeight:height});
  try {
    const ctx=new OffscreenCanvas(width,height).getContext("2d",{willReadFrequently:true});
    ctx.drawImage(picture,0,0,width,height);
    const rgba=ctx.getImageData(0,0,width,height).data;
    const geometry={},detail={};
    return {colour:candidate(rgba,width,height,geometry),geometry,shapes:signShapes(rgba,width,height,detail),strokes:detail.strokes};
  } finally { picture.close(); }
}

if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope)
  self.onmessage=async ({data})=>{
    try { self.postMessage(await review(data)); }
    catch { self.postMessage(null); }
  };
