// One frame in flight, one WASM thread. All weights and runtime files are APK assets.
import * as ort from "./vision/ort.wasm.min.mjs";
import {rearSwatch,rearFeatures} from "./rear-features.mjs";
import {rearReview} from "./rear-review.mjs";
import {reviewBody} from "./body-review.mjs";
import {passengerHint} from "./passenger-support.mjs";
import {refineSparse,rejectSparse} from "./sparse-body.mjs";
import {veto,recheck} from "./track-scores.mjs";
import {detectorHeight,detectionLevels} from "./detector-layout.mjs";
import {resizePlanar} from "./camera-resize.mjs";
import {classify, iou, needsCrop, uncertainNightCar} from "./vehicle-types.mjs";
import {cropContext} from "./personal-types.mjs";
import {lookScores} from "./crop-review.mjs";
import {cropScores,backgroundCrop,combineScores,reviewType,bodyScores,refineBody,sceneBackground,uncertainScene,disputedTruck} from "./crop-review.mjs";
import {roadPatch,arrowShape} from "./pavement-study.mjs";
import {stripeProbe} from "./stripe-study.mjs";
import {collectUsers} from "./road-users.mjs";
import {riderHints} from "./rider-hint.mjs";
import {trimReflections} from "./wet-road.mjs";
import {acceptDetection,presenceScore,radarOnly,cropOrder} from "./detector-rules.mjs";
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = new URL("./vision/", import.meta.url).href;
const dim = 416;
const backing=new Float32Array(3*dim*dim);
const shortInput=backing.subarray(0,3*dim*320);
let input=backing;
const crop = new Float32Array(3*192*256);
const lift = Uint8Array.from({length:256},(_,i)=>Math.round(Math.pow(i/255,.64)*255));
const reviewCrop = new Float32Array(3*224*224);
let detector, attributes, personal, requested=false, users=[], riders=[];

async function open(name) {
  const response = await fetch(new URL("./vision/" + name + ".onnx", import.meta.url));
  if (!response.ok) throw Error("model");
  return ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()),
    {executionProviders:["wasm"], graphOptimizationLevel:"all"});
}

let sceneLight = null;
function brightenDarkFrames(pixels,w,h) {
  let count=0, sum=0;
  for (let y=Math.floor(h*.18); y<h*.70; y+=3) for (let x=0; x<w; x+=10) {
    const i = 4*(y*w+x);
    sum += pixels[i]+pixels[i+1]+pixels[i+2];
    count+=3;
  }
  const light=sceneLight=sum/count;
  if (light >= 68) return light;
  for (let i=0;i<pixels.length;i+=4) {
    pixels[i]=lift[pixels[i]];
    pixels[i+1]=lift[pixels[i+1]];
    pixels[i+2]=lift[pixels[i+2]];
  }
  return light;
}

// Bilinear resize of RGBA camera pixels into planar BGR (YOLOX) or RGB (PP-LCNet).
function resize(data,stride,x0,y0,x1,y1,width,height,isCrop) {
  const dst = isCrop ? (width===224 ? reviewCrop : crop) : input;
  resizePlanar(data,stride,x0,y0,x1,y1,width,height,dst,isCrop);
}

function decode(raw,w,h,presence,geometry,previous,oldGeometry,rows) {
  const scale = w/dim, list = [];
  for (const {step,columns,lines,offset} of detectionLevels(rows)) {
    let i=offset*85;
    for (let gy=0; gy<lines; gy++) for (let gx=0; gx<columns; gx++,i+=85) {
      if (raw[i+4]<.30) continue;
      let id=0;
      for (let k=1;k<80;k++) if (raw[i+5+k]>raw[i+5+id]) id=k;
      const score = raw[i+4]*raw[i+5+id];
      if (score<.30 || ![2,3,5,7].includes(id)) continue;
      const s = step*scale, cx=(gx+raw[i])*s, cy=(gy+raw[i+1])*s;
      const hw=Math.exp(raw[i+2])*s/2, hh=Math.exp(raw[i+3])*s/2;
      const x=Math.max(0,Math.round(cx-hw)), y=Math.max(0,Math.round(cy-hh));
      const r=Math.min(w,Math.round(cx+hw)), b=Math.min(h,Math.round(cy+hh));
      if (r-x<6 || b-y<6 || y>=h*.67 || b>=h*.96 || b<=h*.36) continue;
      const box={id,score,x,y,r,b};
      const z=presenceScore(box,w,h,i/85,presence,geometry,rows);
      const reference=score<.42 ? presenceScore(box,w,h,i/85,previous,oldGeometry,rows) : NaN;
      if (acceptDetection(box,z,w,h,reference)) list.push({...box,z});
    }
  }
  const keep=[];
  for (const box of list.sort((a,b)=>b.score-a.score)) {
    if (!keep.some(other=>iou(other,box)>.45)) keep.push(box);
    if (keep.length>=16) break;
  }
  return keep;
}

async function run({pixels,width,height,cropLimit=4,targets,singleModel=false}) {
  users=[];
  riders=[];
  if (width<128 || width>960 || height<72 || height>width || pixels.length!==width*height*4) return [];
  const light=brightenDarkFrames(pixels,width,height);
  const rows=detectorHeight(width,height,light,targets);
  input=rows===320 ? shortInput : backing;
  resize(pixels,width,0,0,width,height,dim,Math.floor(height*dim/width),false);
  const result = await detector.run({images:new ort.Tensor("float32",input,[1,3,rows,dim])});
  users=collectUsers(result.output.data,width,height,rows,light);
  riders=riderHints(result.output.data,width,height,rows,targets,light);
  const boxes=decode(result.output.data,width,height,result.tmPresence?.data,result.tmGeometry?.data,
    result.tmReference?.data,result.tmRefGeometry?.data,rows);
  trimReflections(boxes,targets,width,height);
  let remaining = cropLimit===1 || cropLimit===2 ? cropLimit : 4;
  for (const box of cropOrder(boxes,width,height,remaining,targets)) {
    const {id,x,y,r,b,z}=box;
    delete box.z;
    let pp=null,mobile=null,body=null,second=null,track=null,aux=null,focus=null,dual=null;
    if (radarOnly(box,width) || (r-x>=width*.08 && !needsCrop(box,targets,width,height))) { box.type=null; continue; }
    // When the phone is overloaded, keep detection and radar association
    // running first. Skipping a crop must not silently default to "car".
    if (remaining===0 && id!==3 && r-x>=width*.08) { box.type=null; continue; }
    if (id!==3 && r-x>=width*.08 && remaining>0) {
      remaining--;
      if(!singleModel && id===2)box.swatch=rearSwatch(pixels,width,box,light);
      resize(pixels,width,x,y,r,b,256,192,true);
      const attrs=await attributes.run({x:new ort.Tensor("float32",crop,[1,3,192,256])});
      box.attrs=Array.from(attrs[attributes.outputNames[0]].data.slice(10,19));
      pp=cropScores(box,width,attrs.tmTypes?.data,attrs.tmPriors?.data);
      body=bodyScores(box,width,attrs.tmBodyImage?.data,attrs.tmBodyBox?.data,5);
      focus=bodyScores(box,width,attrs.tmSparseImage?.data,attrs.tmSparseBox?.data,5);
      track=bodyScores(box,width,attrs.tmTrackImage?.data,attrs.tmTrackBox?.data,5);
      box.look=lookScores(box,width,height,attrs.tmLook?.data,attrs.tmLookBox?.data);
      if (backgroundCrop(box,z,pp) || sceneBackground(box,z,pp,body) || veto(box,z,pp,body,track)) {
        box.rejected=true;
        continue;
      }
    }
    if (uncertainScene(box,z,body,light) || disputedTruck(box,width,height,pp,z)) {
      box.type=null;
      delete box.attrs;
      continue;
    }
    box.type=classify(box,width,height);
    if (!singleModel && personal && pp && light>=12 && b-y>height*.046) {
      try {
        resize(pixels,width,x,y,r,b,224,224,true);
        const {scores,reference,tmBodyImage,tmBodyBox,tmTrackImage,tmTrackBox,tmSparseImage,tmSparseBox}=await personal.run({
          input:new ort.Tensor("float32",reviewCrop,[1,3,224,224]),
          context:new ort.Tensor("float32",cropContext(box,width),[1,12])
        });
        mobile=combineScores(scores.data,reference?.data,light);
        second=bodyScores(box,width,tmBodyImage?.data,tmBodyBox?.data,4);
        dual=bodyScores(box,width,tmSparseImage?.data,tmSparseBox?.data,5);
        aux=bodyScores(box,width,tmTrackImage?.data,tmTrackBox?.data,4);
      } catch {
        // Never stop the baseline display when just the optional model fails.
        personal=null;
      }
    }
    if (pp && b-y>height*.046) {
      const base=reviewType(box,box.type,pp,mobile,light);
      box.type=refineBody(box,base,pp,body,second,light,mobile);
      recheck(box,width,z,light,pp,body,second,track,aux);
      if (rejectSparse(box,z,focus,dual)) box.rejected=true;
      else {
        refineSparse(box,width,light,z,pp,track,aux,focus,dual);
        if (dual) {
          reviewBody(box,width,light,pp,track,aux,focus,dual);
          if (box.id===2) rearReview(box,light,pp,track,aux,focus,dual,rearFeatures(pixels,width,box));
          const hint=passengerHint(box,light,pp,track,aux,focus,dual);
          if (hint) box.passengerHint=hint;
        }
      }
    }
    if (!pp && box.id===2 && box.type==="car") box.generic=true;
    if (uncertainNightCar(box,light)) box.type=null;
    delete box.attrs;
  }
  return boxes.filter(b=>!b.rejected);
}

let canvas, context;
function readPicture(picture,width,height) {
  try {
    if (canvas?.width!==width || canvas.height!==height) {
      canvas=new OffscreenCanvas(width,height);
      context=canvas.getContext("2d",{willReadFrequently:true});
    }
    context.drawImage(picture,0,0,width,height);
    return context.getImageData(0,0,width,height).data;
  } catch { return null; }
  finally { picture.close(); }
}

self.onmessage = async ({data}) => {
  try {
    if (data.init) {
      detector=await open("yolox_tiny");
      attributes=await open("type");
      requested=data.personal===true;
      if (requested) {
        try { personal=await open("adapted"); } catch { personal=null; }
      }
      self.postMessage({ready:true,personal:!!personal});
      return;
    }
    const start=performance.now();
    if (data.picture) {
      data.pixels=readPicture(data.picture,data.width,data.height);
      if (!data.pixels) { self.postMessage({unreadable:true}); return; }
    }
    sceneLight = null;
    const boxes=await run(data);
    const stripes=data.study && stripeProbe(data.pixels,data.width,data.height,data.study,boxes.concat(users),sceneLight);
    const arrow=data.study && arrowShape(roadPatch(data.pixels,data.width,data.height,data.study,boxes.concat(users),sceneLight));
    self.postMessage({boxes,users,riders,sceneLight,stripes,arrow,elapsed:Math.round(performance.now()-start),personal:!!personal});
  } catch {
    self.postMessage({failed:true});
  }
};
