// Display-only checks on the same measured range and optical partner.
// The projected size is approximate, especially at the edge of the image.
export function bodyProfile(entry,car,match,width,at) {
  const b=match?.box;
  if (!b || match.bridge || match.cost>.95 || b.score<.45 ||
      b.x<=width*.01 || b.r>=width*.99 || car.xf<2.4 || car.xf>16) {
    entry.sizes=[];
    return null;
  }
  const scale=(car.xf+1.5)/(.77*width);
  const w=(b.r-b.x)*scale,h=(b.b-b.y)*scale;
  // A low side view can fill the image horizontally. Do not interpret
  // the visible length as evidence of a tall rear.
  const side=car.xf<6 && b.id===2 && w>=2.55 && h<1.42 && w>2*h &&
    (!match.type || match.type==="suv" || match.type==="car");
  const small=car.xf>=4 && w<=2.1 && h<=1.8;
  if (!side && !small) {
    entry.sizes=[];
    return null;
  }
  const sizes=entry.sizes || (entry.sizes=[]);
  while (sizes.length && at-sizes[0].at>1750) sizes.shift();
  if (sizes.length && sizes.at(-1).side!==side) sizes.length=0;
  if (!sizes.length || at-sizes.at(-1).at>=140) {
    const passenger=side && b.score>=.75 && match.cost<.50 && !b.shape && !b.carrier &&
      !b.longBody && !b.rear?.pickup && b.rear?.scores?.[0]>=.40 &&
      b.rear.scores[2]<.12 && b.bodyReview?.[2]<.10;
    sizes.push({at,side,passenger,w,h});
    if (sizes.length>8) sizes.shift();
  }
  if (side) {
    const recent=sizes.slice(-5);
    const needed=entry.confirmed==="car" && at-entry.confirmedAt<=850 ? 2 : 3;
    return recent.length>=3 && at-recent[0].at>=380 &&
      recent.filter(v=>v.passenger).length>=needed &&
      recent.every(v=>Math.abs(v.h-h)<.2 && Math.abs(v.w-w)<.45) ? "car" : "side";
  }
  // A receding, narrow hatchback may get repeated weak van votes.
  // Keep the size history even when a crop network was skipped.
  return sizes.filter(v=>v.w<1.84).length>=3 &&
    sizes.filter(v=>v.w<1.78 && v.h<1.60).length>=2 ? "compact" : null;
}

// A single high roof is insufficient. Require consistent width and
// height on the same pair and reject independent evidence of a van.
export function tallSuv(box,w,h,reviewed) {
  if (!reviewed || box.id!==2 || box.type!=="suv" || box.score<.65 ||
      box.shape || box.carrier || box.longBody || box.rear?.pickup ||
      w<1.85 || w>2.50 || h<1.72 || h>2.4 || h<w*.84) return false;
  const rear=box.rear?.scores, shape=box.bodyReview, appearance=box.appearance;
  if (!(rear?.[2]<.25 && shape[2]<.12 && shape[1]>=.30 && appearance[1]>=.23)) return false;
  return (rear[2]<.15 && appearance[2]<.25 && shape[1]>=.32 && appearance[1]>=.29) ||
    (h>=1.85 && h>=w*.88 && appearance[2]<.38 && rear[1]>=.17);
}

// The detector's generic car class covers SUVs and vans. Only two recent
// full rear views of an already identified body can start this short hold.
// Neither a generic box nor a clock tick can renew the original timestamp.
export function steadyRear(entry,car,match,width,at,live) {
  const b=match?.box;
  // The second full van view may be the one that confirms the body later
  // in this frame. Collect its evidence now, never promote it here.
  const collecting=b?.id===2 && b.type==="van" && !live && entry.confirmed!=="van";
  const label=collecting?"van":entry.confirmed;
  const prev=entry.steady;
  entry.steady=null;
  if (!b || match.bridge || !entry.streak || !car.radar || car.weak ||
      (label!=="suv" && label!=="van") || (live && live!==label) ||
      !((b.id===2 || label==="van" && b.id===7) && b.score>=.42 && match.cost<=.55 && !b.rear?.pickup &&
        b.x>width*.01 && b.r<width*.99 && car.xf>=3 && car.xf<=32)) return null;
  const scale=(car.xf+1.5)/(.77*width);
  const w=(b.r-b.x)*scale,h=(b.b-b.y)*scale;
  const van=label==="van";
  const small=b.r-b.x<width*.08;
  const cropped=small && prev?.paired && prev.h>=1.8 && h>=1.4 && h>=w*.65 && h<prev.h;
  if (!(w>=(van?1.98:1.85) && w<=2.60 && h<=2.50 && (cropped || h>=1.61 && h>=w*.77)) ||
      (!van && (b.shape || b.carrier || b.longBody))) return null;
  const same=prev && prev.label===label && at-prev.at>=140 && at-prev.at<=700 &&
    Math.abs(w-prev.w)<.30 && Math.abs(h-prev.h)<(cropped ? .52 : .38) &&
    Math.abs(car.yl-prev.yl)<.65 && car.xf>=prev.x-.35 &&
    car.xf-prev.x<=.6+.008*(at-prev.at);
  const k=van?2:1, other=van?1:2;
  const rear=b.rear?.scores,body=b.bodyReview,look=b.appearance;
  const upright=van && w<=2.38 && h>=1.96 && h>=w*.96 && car.xf<=14 && match.cost<=.35;
  const uprightSupport=upright && rear?.[2]>=.50 && body?.[2]>=.60 && look?.[2]>=.28 &&
    rear[0]<.15 && body[0]<.15 && look[3]<.18;
  const supported=uprightSupport || (rear?.[k]>=.32 && body?.[k]>=.55 && look?.[k]>=.40 &&
    body[other]<.18 && rear[other]<.20 && rear[0]<.65 && look[3]<.18);
  // With slow inference, a single intervening disagreement can outlast
  // the normal vote timer. Require two new, independently reviewed views.
  if (b.id===2 && supported && (collecting ? uprightSupport : at-entry.confirmedAt<=2000) &&
      !b.generic && h>=1.70 && b.score>=.60 &&
      (b.type===label || ((!b.type || b.type==="car") && look[k]>=look[0] &&
        body[k]>body[0]+.20 && (!van || rear[k]>=.50)))) {
    entry.steady={label,at,w,h,x:car.xf,yl:car.yl,peak:car.xf,anchor:at,paired:!!same && prev.anchor===prev.at};
    return live===label && entry.steady.paired ? label : null;
  }
  if (!live || !same || !prev.paired || at-prev.anchor>2800) return null;
  // A close, nearly square van may alternate with a truck detection.
  // Independent passenger evidence, a size change or a gap ends this hold.
  const ambiguousTruck=(!b.type || b.type==="truck") && !look && !rear && !body;
  const mixedVan=b.type==="van" && body?.[2]>=.40 && rear?.[2]>=.28 &&
    look?.[2]>=.30 && look[0]<.10 && look[3]<.18 && body[0]<.10 && rear[0]<.10;
  if (upright && prev.h>=1.96 && prev.h>=prev.w*.96 && at-prev.anchor<=2200 &&
      b.score>=.62 && (ambiguousTruck || mixedVan) &&
      Math.abs(w-prev.w)<.18 && Math.abs(h-prev.h)<.24) {
    entry.steady={...prev,at,x:car.xf,yl:car.yl};
    return "van";
  }
  // The crop network is skipped below 8% image width. A high, measured
  // silhouette may still match during the transition to the small box.
  const noVote=!b.type && (!rear || rear[k]>=.50) && (!look || look[k]>=.28) &&
    (!body || body[k]>=.40);
  if (b.id!==2 ||
      !(small && b.generic && b.type==="car" || noVote && (small || rear?.[k]>=.50)) ||
      car.xf<17 || car.xf<prev.x-.25 || car.xf<prev.peak-.35 || Math.abs(w-prev.w)>.23) return null;
  entry.steady={...prev,at,x:car.xf,yl:car.yl,peak:Math.max(prev.peak,car.xf)};
  return label;
}

// A receding van sometimes loses its roof in the crop when the brake
// lights go out. Only two complete agreeing views can start a window.
// A partial crop can maintain the existing body, never open another window.
export function recedingRear(entry,car,match,width,at) {
  const b=match?.box;
  if (!b || match.bridge || !entry.streak || entry.confirmed!=="van" ||
      at-entry.confirmedAt>1000 || match.cost>.40 || b.id!==2 ||
      b.x<=width*.01 || b.r>=width*.99 || car.xf<3 || car.xf>18 ||
      !b.rear?.lowLight || b.rear.pickup || b.score<.48) {
    entry.fullRear=null;
    return false;
  }
  const scale=(car.xf+1.5)/(.77*width);
  const w=(b.r-b.x)*scale,h=(b.b-b.y)*scale,prev=entry.fullRear;
  const same=prev && at-prev.at>=140 && at-prev.at<=700 &&
    Math.abs(w-prev.w)<.28 && car.xf>=prev.x-.20 && car.xf-prev.x<3;
  if (w>=1.95 && w<=2.65 && h>=1.6 && h<=2.55 &&
      b.type==="van" && b.rear.scores[2]>.65 && b.appearance?.[2]>.52) {
    entry.fullRear={at,w,x:car.xf,start:at,paired:!!same && prev.start===prev.at};
    return false;
  }
  if (!same || !prev.paired || at-prev.start>1600 ||
      !(w>=1.95 && h>=1.1 && h<1.60 && car.xf>=prev.x &&
        b.appearance?.[2]>=.28 && b.appearance[1]<.25 &&
        b.rear.scores[2]>=.19 && b.rear.scores[1]<.25)) {
    entry.fullRear=null;
    return false;
  }
  entry.fullRear={...prev,at,x:car.xf};
  return true;
}
