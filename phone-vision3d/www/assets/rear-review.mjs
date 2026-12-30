import {rearWeights} from "./rear-weights.mjs";
import {reviewFeatures} from "./rear-features.mjs";

export function rearScores(features) {
  if (features?.length!==rearWeights.length-1 || !features.every(Number.isFinite)) return null;
  const logits=rearWeights.at(-1).slice();
  for (let i=0;i<features.length;i++) {
    for (let j=0;j<4;j++) logits[j]+=features[i]*rearWeights[i][j];
  }
  const max=Math.max(...logits);
  const exp=logits.map(x=>Math.exp(x-max));
  const total=exp.reduce((a,b)=>a+b);
  return exp.map(x=>x/total);
}

// Never add a detection or change a single-frame label. Large vehicle
// evidence blocks the new classifier, including for a bright red bus.
export function rearReview(box,light,pp,track,aux,focus,dual,visual) {
  if (box.id!==2 || box.score<.45 || !(light>=12) ||
      (box.type && !["car","suv","van"].includes(box.type))) return;
  const scores=rearScores(reviewFeatures(box,pp,track,aux,focus,dual,visual));
  if (!scores || scores[3]>.15 || pp[5]>.55 || track[4]>.6) return;
  const [aspect,,,,bar,row,tips]=visual;
  const lamp=light<45 && aspect>=.48 && bar>=.83 && row>=.20 && row<=.55 &&
    tips>=.33 && Math.max(track[2],aux[2],focus[2],dual[2])>.20;
  const pickup=Math.max(box.attrs[5],box.attrs[7])>=.60;
  if (pickup && !lamp) return;
  box.rear={scores,lamp,pickup};
}
