import {weights} from "./body-weights.mjs";

const valid=(a,n)=>a?.length===n && a.every(Number.isFinite);

// Only the existing two-model path provides all these outputs. Score
// calibration does not change a detector box, a distance or a track ID.
export function calibrationFeatures(attrs,pp,track,aux,focus,dual) {
  if (!valid(attrs,9) || !valid(pp,6) || !valid(track,5) || !valid(aux,4) ||
      !valid(focus,5) || !valid(dual,5)) return null;
  return [pp[1],pp[2],pp[4],attrs[0],attrs[1],attrs[2]+attrs[4],
    ...track.slice(0,3),...aux.slice(0,3),...focus.slice(0,3),...dual.slice(0,3)]
    .map(v=>Math.min(2,Math.max(-1,v)));
}

export function calibratedScores(values) {
  const logits=weights.at(-1).slice();
  for(let i=0;i<values.length;i++) {
    for(let j=0;j<3;j++) logits[j]+=weights[i][j]*values[i];
  }
  const max=Math.max(...logits);
  const scores=logits.map(s=>Math.exp(s-max));
  const sum=scores[0]+scores[1]+scores[2];
  return scores.map(s=>s/sum);
}

export function reviewBody(box,width,light,pp,track,aux,focus,dual) {
  if (box.id!==2 || !(light>=12 && box.score>=.58 && width>0) ||
      !valid(box.appearance,4) || box.appearance[3]>.24 ||
      (box.type && !["suv","van","car"].includes(box.type)) ||
      !(box.x>width*.01 && box.r<width*.99 && box.r-box.x>=width*.08)) return;
  const x=calibrationFeatures(box.attrs,pp,track,aux,focus,dual);
  if (!x || Math.max(box.attrs[5],box.attrs[6],box.attrs[7])>.55 ||
      Math.max(track[3],aux[3],focus[3],dual[3])>.42 || pp[5]>.55) return;
  box.bodyReview=calibratedScores(x);
}
