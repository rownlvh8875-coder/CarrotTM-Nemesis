// Optical tracks are local to one stream. No extrapolated detection is ever
// returned. Association with real sensor positions is a separate step.
import {iou} from "./vehicle-types.mjs";
const centre=b=>(b.x+b.r)/2;
const clip=(x,r)=>Math.max(-r,Math.min(r,x));
const body=["car","suv","van"];
function valid(b) {
  return b.appearance?.length===4 && b.appearance.every(Number.isFinite);
}
// A pedestrian can hide one side of a car, then the other. A missing
// roof also changes the box centre without moving the contact point.
// Use the last full observation for association only, never as a new vote.
function partialView(track,b,at) {
  const a=track.box;
  if (a.id!==2 || b.id!==2 || track.views.length<3 || at-track.at>550 ||
      a.score<.55 || b.score<.32 || (b.type && !body.includes(b.type))) return false;
  const w=a.r-a.x,h=a.b-a.y, rw=(b.r-b.x)/w, rh=(b.b-b.y)/h;
  if (Math.abs(a.b-b.b)>h*.12 || iou(a,b)<.40) return false;
  const side=rw>=.52 && rw<.80 && rh>.87 && rh<1.12 &&
    Math.min(Math.abs(a.x-b.x),Math.abs(a.r-b.r))<w*.09;
  // A shorter box may still be a clean rear. Don't discard matching
  // classifier evidence on slow, half-second samples.
  const index=body.indexOf(b.type);
  const agrees=index>=0 && b.type===a.type && b.score>=.55 &&
    b.appearance?.[index]>=.55 && b.rear?.scores?.[index]>=.60;
  const roof=!agrees && rh>=.45 && rh<.72 && rw>.87 && rw<1.12 &&
    Math.abs(centre(a)-centre(b))<w*.09;
  return side || roof;
}

function pair(track,b,at) {
  const a=track.box,dt=at-track.at;
  if ((a.id===3)!==(b.id===3) || dt<=0) return Infinity;
  if (dt>780 && !(at-track.maskedAt<=550 && dt<=1100 && a.id===2 &&
      b.id===2 && b.score>=.55 && b.type && b.type===a.type && iou(a,b)>.60)) return Infinity;
  const w=b.r-b.x,h=b.b-b.y,u=a.r-a.x,v=a.b-a.y;
  if (partialView(track,b,at)) return .68*(1-iou(a,b))+.15;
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
  // Optical overlap alone can survive a cut-in. Start a new vote history
  // when the same pixels are now paired with another sensor trajectory.
  bind(links,box,target,at) {
    let track=links.get(box);
    if (!track) return;
    if (track.owner!=null && (track.owner!==target.id || track.splitAt!==target.splitAt)) {
      const fresh={box,at,dx:0,dy:0,views:track.views.filter(v=>v.at===at)};
      this.tracks[this.tracks.indexOf(track)]=fresh;
      links.set(box,fresh);
      track=fresh;
    }
    track.owner=target.id;
    track.splitAt=target.splitAt;
  }
  update(boxes,width,height,at) {
    const links=new Map();
    if(!Number.isFinite(at) || at<=this.last) return links;
    const size=width+"x"+height;
    if(this.size!==size) this.clear();
    this.size=size;
    this.last=at;
    this.tracks=this.tracks.filter(t=>at-t.at<=780 ||
      (at-t.maskedAt<=550 && at-t.at<=1100));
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
        t.partial=partialView(t,b,at);
        if(t.partial) {
          // A second, nearly identical crop is now the best reference
          // for the next position. Still withhold both appearance votes.
          if (t.maskedBox && iou(t.maskedBox,b)>.72) {
            t.box=b;
            t.at=at;
            t.dx=t.dy=0;
          }
          t.maskedBox=b;
          t.maskedAt=at;
          continue;
        }
        t.maskedBox=null;
        t.maskedAt=-Infinity;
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
  // The appearance head can favour a sedan on a square SUV or an
  // SUV on a hatchback. Let direct votes settle that dispute instead
  // of immediately overriding three agreeing, classified crops.
  const opposite=first===0 ? "suv" : first===1 ? "car" : null;
  if (opposite && v.slice(-3).every(x=>x.type===opposite)) return null;
  // One stray vote must not reopen a dispute the rest already settled.
  const votes=type=>v.filter(x=>x.type===type).length;
  if (opposite && votes(opposite)>=3 && votes(opposite)>=3*votes(body[first])) return null;
  return body[first];
}
