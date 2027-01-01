// These scores only affect the phone display. Keep the original detector
// confidence for tracking, and reserve "heavy" for radar-supported size.
import {cropContext} from "./personal-types.mjs";

const labels = ["bus", "car", "suv", "truck", "van"];
const valid = (xs,n) => xs?.length===n && xs.every(Number.isFinite);

export function cropScores(box,width,visual,prior) {
  if (!valid(visual,6) || !valid(prior,72) || !(width>0)) return null;
  const context=cropContext(box,width);
  const scores=Array.from(visual);
  for(let i=0;i<12;i++) for(let j=0;j<6;j++) scores[j]+=context[i]*prior[i*6+j];
  return valid(scores,6) ? scores : null;
}

/** Scores of the 2.60 classifier: bus, car, SUV, truck, van. Shape and size of the box are added here. */
export function lookScores(box,width,height,image,shape) {
  if (!valid(image,5) || !valid(shape,35)) return null;
  const w=(box.r-box.x)/width, h=(box.b-box.y)/height, ratio=Math.log(h/w);
  const off=Math.abs((box.r+box.x)/width-1);
  const parts=[ratio,Math.min(.35,Math.max(-.6,ratio)),ratio*off,off,off*off,w,h];
  const scores=Array.from(image,(v,j)=>parts.reduce((sum,p,i)=>sum+p*shape[i*5+j],v));
  return valid(scores,5) ? scores : null;
}

// Reject a crop only when the visual verifier and weak detection evidence
// agree. Never discard the underlying radar observation.
export function backgroundCrop(box,z,pp) {
  if (box.id===3 || !valid(pp,6) || !Number.isFinite(z) || box.score>=.74) return false;
  const bg=pp[5];
  return bg>=2.2 || (bg>=.90 && z<1.48 && box.score<.64) ||
    (bg>=.65 && z<.45 && box.score<.56);
}

// Keep a confident prior decision in the daylight domain where that
// classifier was validated. At night it never replaces the new classifier.
export function combineScores(current,reference,light) {
  if (!valid(current,5)) return null;
  if (!valid(reference,5) || !(light>=38)) return current;
  const order=[0,1,2,3,4].sort((a,b)=>reference[b]-reference[a]);
  const gap=reference[order[0]]-reference[order[1]];
  const share=reference[order[0]]>=.45 && gap>=.20 ? .77 : .18;
  return Array.from(current,(s,i)=>s*(1-share)+reference[i]*share);
}

export function reviewType(box,initial,pp,mobile,light) {
  if (!valid(pp,6) || ![2,5,7].includes(box.id) || !(box.score>=.42) ||
      !(light>=12) || (initial && !labels.includes(initial))) return initial;
  const withExtra=valid(mobile,5);
  if (pp[5]>.8 && box.score<.66) return null;
  const blend=withExtra ? .78 : 0;
  const rank=labels.map((type,i)=>({type,v:pp[i]*(1-blend)+(blend?mobile[i]*blend:0)}));
  rank.sort((a,b)=>b.v-a.v);
  const best=rank[0].type, top=rank[0].v, margin=top-rank[1].v;
  // Preserve a strong specific label unless there is substantial evidence
  // of a conflicting prediction from another class.
  if (initial===best) return initial;
  if (withExtra && initial==="car" && box.id===2 && best!=="car" && margin<.20 && mobile[1]>.30)
    return margin<.08 ? initial : null;
  if (initial && initial!=="car") {
    if (top>=.60 && margin>=.40 && (withExtra || initial==="suv")) return best;
    return initial;
  }
  if (best==="bus" && box.id===2 && margin<.32) return null;
  if (box.id===5 && best!=="bus" && margin<.28) return null;
  if (box.id===7 && best!=="truck" && margin<.26) return null;
  const cutoff=(withExtra ? .135 : .17)+(box.score<.5 ? .07 : 0)+(light<32 ? .03 : 0);
  if (initial==="car" && best==="suv" && box.id===2 && margin<.22 && pp[2]<.53)
    return margin<.14 ? initial : null;
  if (top>=.32 && margin>=cutoff) return best;
  if (initial==="car" && best!=="car" && margin>=.095) return null;
  return initial;
}


// Reuse both frozen feature extractors. The new heads predict car, SUV,
// van and other vehicle. The fifth PP output is a separate background logit.
export function bodyScores(box,width,image,geometry,n) {
  if ((n!==4 && n!==5) || !(width>0) || !valid(image,n) || !valid(geometry,12*n)) return null;
  const scores=Array.from(image),ctx=cropContext(box,width);
  for(let i=0;i<12;i++) for(let j=0;j<n;j++) scores[j]+=ctx[i]*geometry[i*n+j];
  return valid(scores,n) ? scores : null;
}

export function sceneBackground(box,z,pp,body) {
  if (!valid(body,5) || !valid(pp,6) || !Number.isFinite(z) || box.id===3 ||
      box.score>=.64 || box.score<.42) return false;
  // Weak detector AND independent crop or geometry support. An isolated
  // high background logit is insufficient to remove a strong detection.
  return body[4]>-2.2 && pp[5]>.35 && z<1.05 && box.score<.58;
}

// A single background vote can withhold a name on a weak crop while
// keeping its box available for matching a radar target.
export function uncertainScene(box,z,body,light) {
  return valid(body,5) && box.id!==3 && light>=32 && box.score>=.42 &&
    box.score<.52 && Number.isFinite(z) && z<1.2 && body[4]>=0;
}

// A tall sign or a nearby booth may produce a truck box even when the
// independent attributes disagree. Retain the measurement for association.
export function disputedTruck(box,width,height,pp,z) {
  if (box.id!==7 || !valid(pp,6) || !Number.isFinite(z) || !(width>0 && height>0)) return false;
  return (box.score<.55 && z<.9 && box.y<height*.12 && box.b<height*.60) ||
    (box.attrs?.[6]>.80 && pp[0]>=pp[3] && pp[5]>-1 &&
      box.r-box.x>width*.30 && box.b-box.y>height*.38 && z<2.2);
}

export function refineBody(box,initial,pp,body,second,light,mobile) {
  if (!valid(pp,6) || !valid(body,5) || !(light>=12) || ![2,5].includes(box.id) ||
      !(box.score>=.42) || (initial && !["car","suv","van","bus"].includes(initial))) return initial;
  if (pp[5]>.8 && box.score<.66) return null;
  const extra=valid(second,4) && valid(mobile,5);
  // Some people carriers enter as COCO bus. Require three votes for van.
  if (box.id===5 || initial==="bus") {
    return extra && box.score<.80 && pp[4]>.45 && pp[4]>pp[0]+.10 &&
      body[2]>.70 && second[2]>.70 && body[2]>body[3]+.12 && second[2]>second[3]+.12
      ? "van" : initial;
  }
  const mixed=Array.from(body.slice(0,4),(x,i)=>extra ? .53*x+.47*second[i] : x);
  const prior=[pp[1],pp[2],pp[4],Math.max(pp[0],pp[3])];
  const rank=mixed.map((x,i)=>({i,v:x*.80+prior[i]*.20})).sort((a,b)=>b.v-a.v);
  const {i,v}=rank[0], margin=v-rank[1].v;
  const penalty=(box.score<.52 ? .055 : 0)+(light<32 ? .03 : 0);
  // A partial side view is a poor guide to vehicle width. Use all three
  // appearance votes when the van and car scores are close.
  if (initial!=="suv" && extra && box.score>=.68 && pp[4]>=.22 && pp[2]<=.10 && pp[4]>pp[2]+.18 &&
      body[2]>=.24 && second[2]>=.28 && mixed[2]>=.29 &&
      mixed[2]>=Math.max(...mixed)-.035) return "van";
  if (i===3) return initial;
  const choice=["car","suv","van"][i];
  if (choice===initial || initial==="van") return initial;
  // Preserve confident SUV and car priors. Avoid inventing a specific
  // subtype for a weak detection when the secondary view disagrees.
  if (i===2) {
    if (initial==="suv" && (!extra || pp[4]<=pp[2]+.10 || mobile[2]>.46)) return initial;
    if (initial==="car" && (pp[4]<.25 || pp[4]+.12<pp[1] || pp[2]>.28 ||
        (extra && second[1]>.38))) return initial;
    if (!initial && box.score<.60 && mixed[2]<.64) return null;
    if (extra && mobile[1]>.54 && pp[4]<.30) return initial;
    const supported=extra ? second[2]>=.32 && body[2]>=.32 : body[2]>=.52 && pp[4]>=.26;
    if (supported && v>=.38 && margin>=.085+penalty &&
        (pp[4]>=.18 || mixed[2]>.65)) return choice;
    return initial;
  }
  if (i===0) return initial;
  if (extra && mobile[1]>.52 && mobile[1]>mobile[2]+.17) return initial;
  if (initial && pp[2]>pp[1]+.15 && v>=.40 && margin>.10 &&
      (!extra || mobile[2]>=.21) && (body[1]>.36 && (!extra || second[1]>.29))) {
    if (extra && mobile[2]>=mobile[1]-.04 && v>=.57 && margin>=.25) return "suv";
    return null;
  }
  if (initial) return initial;
  if (box.score<.58 || pp[2]<.45 || pp[2]<pp[1]+.10 ||
      Math.min(body[1],extra ? second[1] : pp[2])<.36) return null;
  if (extra && (mobile[1]>.40 || mobile[3]>.35 || second[1]-second[0]<.13)) return null;
  return v>=.48 && margin>=(extra ? .15 : .21)+penalty ? "suv" : null;
}
