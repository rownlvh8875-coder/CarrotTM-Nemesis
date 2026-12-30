import {associate} from "./vehicle-types.mjs";

// Under load, spend limited fine classification time on candidates that
// can actually confirm a visible target. The final association stays separate.
export function cropOrder(boxes,width,height,limit,targets) {
  if (![1,2,4].includes(limit) || !targets?.length) return boxes;
  const eligible=boxes.filter(b=>b.id!==3 && b.r-b.x>=width*.08 && !radarOnly(b,width));
  // Crowded scenes can exhaust even the normal four-crop budget.
  if (limit===4 && eligible.length<=limit) return boxes;
  const matches=associate(targets,eligible,width,height,true);
  if (!matches.length) return boxes;
  const primary=new Set(targets.filter(t=>t.primary).map(t=>t.id));
  const priority=new Map(matches.map(m=>[m.box,primary.has(m.id)?2:1]));
  return boxes.slice().sort((a,b)=>(priority.get(b)||0)-(priority.get(a)||0));
}

// Extra objectness logits are fitted at the three detection scales. Coordinates
// use the reference camera aspect ratio. Outside the trained domain keep YOLOX.
export function geometry(box,width,height) {
  const {x,y,r,b,id}=box;
  const w=(r-x)*526/width, h=(b-y)*330/height;
  const depth=(b*330/height-147)/w;
  const ratio=Math.log(w/h);
  return [Math.min(2,depth),Math.min(2,Math.abs(depth-.68)),
    Math.min(1.5,Math.max(-1.5,ratio)),Math.min(1.5,Math.abs(ratio-.22)),
    Math.abs((x+r)/width-1),Number(Math.min(x,width-r)*526/width<=2),
    Math.min(1,Math.max(0,(y*330/height-158)/60)),
    Math.min(1,Math.max(0,(145-b*330/height)/28)),
    Number(id===5),Number(id===7),Math.min(1,w/200)];
}

export function presenceScore(box,width,height,anchor,presence,weights,rows=416) {
  const first=(rows/8)*52, second=first+(rows/16)*26, total=second+(rows/32)*13;
  if (presence?.length!==total || weights?.length!==33) return NaN;
  const offset=(anchor<first?0:anchor<second?1:2)*11;
  const features=geometry(box,width,height);
  let z=presence[anchor];
  for(let i=0;i<11;i++) z+=features[i]*weights[offset+i];
  return z;
}

export function acceptDetection(box,z,width,height,reference=NaN) {
  if (!(box.score>=.30) || !(box.r>box.x && box.b>box.y)) return false;
  if (!Number.isFinite(z) || ![2,5,7].includes(box.id) ||
      Math.abs(width/height-526/330)>.055 ||
      (box.r-box.x)*526/width<22 || (box.b-box.y)*330/height<16)
    return box.score>=.42;
  // Marginal detections supply positive evidence only for an existing radar
  // track. Never use a promoted candidate to name a vehicle or create a track.
  if (box.score<.42) {
    // Very small and very faint candidates often come from lights or road
    // paint. Require stronger visual support than for a broad vehicle body.
    if (box.x<=2 || box.r>=width-2) return false;
    const size=(box.r-box.x)*526/width;
    if (reference>=1.85 && z>=.25 && size>=43) return true;
    const contact=(box.b-147*height/330)/(box.b-box.y);
    const plausible=contact>=.20 && contact<=1.55;
    if (!plausible || (box.r-box.x)>2.45*(box.b-box.y)) return z>=2.4;
    const minimum=box.id===2 && (size<43 || box.score<.34) ? 1.65 : 1.20;
    return z>=minimum;
  }
  return box.score>=.74 || z>=(box.score<.56 ? -.84 : -1.25);
}

export function radarOnly(box,width) {
  // A thin sliver can belong to a passing car or a wall. Preserve it for
  // geometric corroboration without inferring a body type from that crop.
  return box.score<.42 || (box.id!==3 && box.score<.74 &&
    Math.min(box.x,width-box.r)<=.006*width && box.r-box.x<.20*width &&
    box.b-box.y>(box.r-box.x)*1.8);
}

// A saved video has no radar. Require a second, geometrically consistent
// frame for marginal labels. Never invent a box across a gap.
export function stablePreview(current,previous) {
  return current.filter(b=>{
    if (!b.type) return false;
    if (b.score>=.68 || b.id===3) return true;
    const w=b.r-b.x, h=b.b-b.y;
    return previous.some(p=>{
      const u=p.r-p.x, v=p.b-p.y;
      if (p.id===3 || u<w*.63 || u>w*1.58 || v<h*.6 || v>h*1.65) return false;
      const dx=(b.x+b.r-p.x-p.r)/(2*Math.max(12,w*.55));
      const dy=(b.b-p.b)/Math.max(10,h*.4);
      return dx*dx+dy*dy<1;
    });
  });
}
