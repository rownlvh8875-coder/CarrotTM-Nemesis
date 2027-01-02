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

// Only aggregate votes leave the worker. Avoid the window, registration
// plate and lamp corners when sampling two broad body-colour patches.
const finishes=[0xe3e5e4,0x424649,0x90999f,0xab4946,0x42678f,0x457260,0x324768];
// This patch is independent from the outer lamp samples. Discard
// saturated lamps, pure shadow and clipped sun glints instead of voting.
function finish(r,g,b) {
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b);
 if(hi>=248 || hi<18)return -1;
 if(hi-lo<28)return lo>155?0:hi<65?1:2;
 if(r>189 && r-g>82 && r-b>78 && g<123 || r>192 && g>97 && r-g>30 && g-b>65)return -1;
 if(r-g>36 && r-b>32 && Math.abs(g-b)<47)return 3;
 if(b-g>16 && b-r>32)return b<105?6:4;
 if(g-r>32 && g-b>24 && g<165)return 5;
 return -1;
}
export function rearSwatch(p,width,box,light){
 const {x,y,r,b}=box,w=r-x,h=b-y;
 if(!(box.id===2 && box.score>=.68 && light>=68 && w>=54 && h>=42 &&
    x>1 && y>1 && r<width-1 && b*width*4<p.length && w/h>.82 && w/h<2.2))return null;
 const votes=[0,0,0,0,0,0,0], left=[0,0,0,0,0,0,0], red=[0,0], amber=[0,0];
 for(let j=0;j<8;j++)for(let i=0;i<20;i++){
  const side=+(i>=10), edge=i<4||i>=16;
  if(!edge && i>=8 && i<=11)continue;
  const col=Math.floor(x+w*(.05+.9*(i+.5)/20));
  const row=Math.floor(y+h*((edge ? .32:.48)+.29*(j+.5)/8));
  const k=(row*width+col)*4,R=p[k],G=p[k+1],B=p[k+2];
  if(edge){
    if(R>189 && R-G>82 && R-B>78 && G<123)red[side]++;
    if(R>192 && G>97 && R-G>30 && G-B>65)amber[side]++;
    continue;
  }
  const paint=finish(R,G,B);
  if(paint>=0){votes[paint]++;if(!side)left[paint]++;}
 }
 const best=Math.max(...votes),k=votes.indexOf(best);
 return {paint:best>=44 && Math.min(left[k],best-left[k])>=19 ? finishes[k]:null,
   pair:Math.min(...red),flash:amber[0]>=5&&amber[1]<2?-1:amber[1]>=5&&amber[0]<2?1:0};
}

// No pixels, no history beyond the current association. A flash is a
// research candidate, never an instruction or a displayed direction.
export function rearTrend(prev,s,at,track){
 const same=prev && prev.track===track && at>prev.at && at-prev.at<=500;
 const streak=same && s.paint===prev.paint?Math.min(6,prev.streak+1):1;
 const base=same?Math.min(s.pair,prev.base+.55):s.pair;
 const rise=same && s.pair>=base+4 && s.pair>=6 ? prev.rise+1:0;
 const side=s.flash || (same?prev.side:0);
 const pulses=same && side===prev.side && at-prev.start<2400;
 const rising=!!s.flash && (!pulses || !prev.on);
 const period=pulses ? at-prev.lastPulse : 0;
 const coherent=period>=360 && period<=1140 &&
   (!prev?.period || Math.abs(period-prev.period)<=Math.max(185,prev.period*.38));
 const restart=!pulses || rising && !coherent;
 const count=(restart?0:prev.count)+Number(rising);
 return {at,track,paint:s.paint,streak,base,rise,side,count,start:restart?at:prev.start,on:!!s.flash,
   lastPulse:rising?at:pulses?prev.lastPulse:0,period:restart?0:rising?period:prev.period,
   blinkCandidate:count>=3 && (rising || period<=600)?side:0};
}
