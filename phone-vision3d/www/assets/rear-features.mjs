import {calibrationFeatures} from "./body-review.mjs";

// Work on the already exposure-corrected crop. At most 768 samples per
// reviewed box. No frame buffer, plate text or spatial history is retained.
export function rearFeatures(pixels,width,box) {
  const {x,y,r,b}=box, w=r-x, h=b-y;
  if (!(w>=32 && h>=24 && x>=0 && y>=0 && r<=width && b*width*4<=pixels.length)) return null;
  let span=0, row=0, best=0, tips=0, above=0, below=0, top=0;
  const left=[], right=[];
  for (let j=0;j<24;j++) {
    const start=Math.floor(y+(j+.5)*h/24)*width;
    let line=0, core=0, l=0, rgt=0;
    for (let i=0;i<32;i++) {
      const k=4*(start+Math.floor(x+(i+.5)*w/32));
      const red=pixels[k], green=pixels[k+1], blue=pixels[k+2];
      const central=i>=7 && i<25;
      const glow=red>=120 && red-Math.max(green,blue)>26;
      if (central) {
        const value=(red+green+blue)/(3*255*18*8);
        if (j<8) top+=value;
        else if (j<16) above+=value;
        else below+=value;
      }
      if (!glow) continue;
      line++;
      if (central) core++;
      else if (i<7) l++;
      else rgt++;
    }
    left.push(l);
    right.push(rgt);
    if (j>=3 && j<20 && line+core>best) {
      row=j;
      best=line+core;
      span=core/18;
    }
  }
  for (let j=row+1;j<=Math.min(23,row+6);j++) {
    if (left[j] && right[j]) tips++;
  }
  return [Math.min(1.4,h/w),top,above-top,below-top,span,row/24,tips/6];
}

export function reviewFeatures(box,pp,track,aux,focus,dual,visual) {
  const base=calibrationFeatures(box.attrs,pp,track,aux,focus,dual);
  if (!base || !visual || visual.length!==7 || !visual.every(Number.isFinite)) return null;
  return [...base,pp[3],track[3],aux[3],focus[3],dual[3],...visual];
}
