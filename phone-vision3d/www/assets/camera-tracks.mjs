// Optical tracks are local to one stream. No extrapolated detection is ever
// returned. Association with real sensor positions is a separate step.
import {iou} from "./vehicle-types.mjs";
const centre=b=>(b.x+b.r)/2;
const clip=(x,r)=>Math.max(-r,Math.min(r,x));
const body=["car","suv","van"];
function valid(b) {
  return b.appearance?.length===4 && b.appearance.every(Number.isFinite);
}
function pair(track,b,at) {
  const a=track.box,dt=at-track.at;
  if ((a.id===3)!==(b.id===3) || dt<=0 || dt>780) return Infinity;
  const w=b.r-b.x,h=b.b-b.y,u=a.r-a.x,v=a.b-a.y;
  if (!(w>0 && h>0 && w>.55*u && w<1.82*u && h>.55*v && h<1.82*v)) return Infinity;
  const x=clip(dt*track.dx,.65*u),y=clip(dt*track.dy,.4*v);
  const p={x:a.x+x,r:a.r+x,y:a.y+y,b:a.b+y};
  const overlap=iou(p,b),sx=(centre(p)-centre(b))/Math.max(12,(w+u)*.37);
  const sy=(p.b-b.b)/Math.max(10,(h+v)*.26);
  if (overlap<.10 || sx*sx+sy*sy>1.25) return Infinity;
  const diff=valid(a) && valid(b) ?
    a.appearance.reduce((s,f,i)=>s+Math.abs(f-b.appearance[i]),0) : 0;
  if (diff>1.55 && overlap<.42) return Infinity;
  return .68*(1-overlap)+.33*(sx*sx+sy*sy)+.12*Math.abs(Math.log(w*h/(u*v)))+.09*diff;
}

export class CameraTracks {
  constructor(){this.clear()}
  clear(){this.tracks=[];this.last=-Infinity;this.size=""}
  update(boxes,width,height,at) {
    const links=new Map();
    if(!Number.isFinite(at) || at<=this.last) return links;
    const size=width+"x"+height;
    if(this.size!==size) this.clear();
    this.size=size;
    this.last=at;
    this.tracks=this.tracks.filter(t=>at-t.at<=780);
    const pairs=[];
    for(const b of boxes) for(const t of this.tracks) {
      const cost=pair(t,b,at);
      if(cost<.97) pairs.push({b,t,cost});
    }
    // Refuse both sides of an ambiguous crossing, including unmatched
    // alternatives. No old track may jump through an ambiguous frame.
    for(const a of pairs) {
      if(pairs.some(p=>p!==a && (p.b===a.b || p.t===a.t) && p.cost<=a.cost+.13)) continue;
      links.set(a.b,a.t);
    }
    const kept=new Set(links.values());
    this.tracks=this.tracks.filter(t=>kept.has(t) || !pairs.some(p=>p.t===t));
    for(const b of boxes) {
      let t=links.get(b);
      if(t) {
        const dt=at-t.at;
        t.dx=.5*t.dx+.5*(centre(b)-centre(t.box))/dt;
        t.dy=.5*t.dy+.5*(b.b-t.box.b)/dt;
      } else {
        t={dx:0,dy:0,views:[]};
        this.tracks.push(t);
        links.set(b,t);
      }
      t.box=b;
      t.at=at;
      t.views=t.views.filter(v=>at-v.at<=1750).slice(-6);
      if(valid(b) && b.score>=.52 && b.id===2 &&
          (!b.type || body.includes(b.type)) && at-(t.views.at(-1)?.at??-Infinity)>=140) {
        t.views.push({at,score:b.appearance,type:b.type});
      }
    }
    return links;
  }
}

// Demand three observations across a real time span, plus two recent
// unique camera-to-sensor matches on this exact pair. No one-frame carry.
export function consensus(track,at) {
  const v=track.views;
  if(v.length<3 || v.at(-1).at!==at || at-v[0].at<380) return null;
  const mean=[0,0,0,0];
  let total=0;
  for(const a of v) {
    const w=1-(at-a.at)/2800;
    a.score.forEach((x,i)=>mean[i]+=w*x);
    total+=w;
  }
  const [first,next]=[0,1,2,3].sort((i,j)=>mean[j]-mean[i]);
  if(first===3 || mean[first]<.43*total || mean[first]-mean[next]<.13*total) return null;
  const wins=a=>a.score[first]>=Math.max(...a.score)-.015;
  if(!wins(v.at(-1)) || v.filter(wins).length<Math.max(3,Math.ceil(v.length*.65))) return null;
  return body[first];
}
