// Optional private classifier. The detector, bike path and radar association stay unchanged.
const labels = ["bus","car","suv","truck","van"];

export function cropContext(box,width) {
  const {x,y,r,b,id,score}=box;
  const w=(r-x)/width, h=(b-y)/width;
  const off=Math.abs((r+x)/width-1);
  const ratio=Math.log(h/w);
  const clip=Number(x<=2 || r>=width-2 || y<=2);
  return new Float32Array([ratio,Math.min(.35,Math.max(-.6,ratio)),ratio*off,
    clip,clip*ratio,off,off*off,w,h,score,Number(id===5),Number(id===7)]);
}

export function canReview(box,type,width,height,light) {
  return light>=38 && (!type || type==="car") && [2,5,7].includes(box.id) &&
    box.score>=.42 && box.x>=0 && box.r<=width && box.y>=0 &&
    box.r-box.x>=width*.08 && box.b-box.y>height*.046 &&
    box.y<height*.67 && box.b>height*.36 && box.b<height*.96;
}

// The head emits regularized linear scores, not probabilities. Use the
// two highest scores and their margin. Unstable conflicts suppress the label.
export function reassess(type,scores) {
  if ((type && type!=="car") || scores?.length!==5 || !scores.every(Number.isFinite)) return type;
  const order=[0,1,2,3,4].sort((a,b)=>scores[b]-scores[a]);
  const best=scores[order[0]], margin=best-scores[order[1]];
  const winner=labels[order[0]];
  if (best>=.32 && margin>=(type ? .20 : .24)) return winner;
  return type==="car" && winner!=="car" && margin>=.05 ? null : type;
}
