// Lower-cost votes already available in the camera worker. A hint is
// deliberately separate from box.type: it never names a single crop.
export function passengerHint(box,light,pp,track,aux,focus,dual) {
  if (!(box.id===7 && light>=24 && box.score>=.54 && pp?.[5]<0 && track?.[4]<0 &&
        focus?.[4]<0 && dual?.[4]<0 && box.attrs?.length===9)) return;
  const cargo=Math.max(box.attrs[5],box.attrs[6],box.attrs[7]);
  if (!(cargo<.35 && track[3]<.50 && aux?.[3]<.42)) return;
  if (!box.type && box.score>=.70 && box.attrs[2]>.90 &&
      cargo<.12 && pp[4]>.38 && aux[2]>.30) return "box";
  if (box.type && box.type!=="truck") return;
  if (track[1]>.42 && focus[1]>.48 && dual[1]>.32 &&
      track[2]<.22 && focus[2]<.24 && dual[3]<.22) return "suv";
  if (track[2]>.50 && aux[2]>.42 && track[0]<.25 && aux[0]<.32 &&
      Math.max(track[3],aux[3])<.28) return "van";
}

// Only the fusion stage knows the measured width and the unique optical
// partner. Break the window on a miss, a bridge, a slot change or a crop.
export function passengerSequence(entry,car,match,width,height,at,live) {
  const prev=entry.passenger,b=match?.box;
  entry.passenger=null;
  if (!b || match.bridge || !car.radar || car.weak || match.cost>.52 ||
      b.score<.5 || car.xf<3 || car.xf>32 || b.x<=width*.01 ||
      b.r>=width*.99 || b.y<=height*.01 || b.b>=height*.92 ||
      b.rear?.pickup || b.rear?.lamp) return null;
  const scale=(car.xf+1.5)/(.77*width);
  const w=(b.r-b.x)*scale,h=(b.b-b.y)*scale, hint=b.passengerHint;
  const dt=prev ? at-prev.at : Infinity;
  const same=entry.streak && prev && dt>=140 && dt<=620 &&
    Math.abs(car.yl-prev.yl)<.5 && Math.abs(car.xf-prev.x)<.55+.009*dt;
  const sample={at,x:car.xf,yl:car.yl,w,h};

  // A boxy compact often has a high MPV attribute inside a truck box.
  // Neither that attribute nor a single small scale estimate is sufficient.
  const locked=same && prev.label==="box" && prev.count>=4 && at-prev.strong<=900 &&
    Math.abs(w-prev.w)<.10 && Math.abs(h-prev.h)<.13;
  if (b.id===7 && !b.type && b.score>=.70 && (hint==="box" || (locked && !hint))) {
    if (car.xf>12 || w<1.52 || w>(locked?1.91:1.87) || h>2.17 || h<w*1.04 ||
        (live && live!=="car")) return null;
    const repeat=same && prev.label==="box" && Math.abs(w-prev.w)<.13 && Math.abs(h-prev.h)<.18;
    const first=repeat?prev.first:at, count=repeat?prev.count+1:1;
    const strong=hint && w<=1.87 ? at : prev.strong;
    entry.passenger={...sample,label:"box",first,count,strong};
    return count>=4 && at-first>=690 && (strong===at || live==="car") ? "car" : null;
  }

  // A recently identified SUV or van can flicker into the truck class.
  // Keep two independent full observations and a fixed expiry. A truck
  // hint or a distant generic box must never renew that expiry.
  const type=b.type,k=type==="suv"?1:type==="van"?2:0;
  if (w<1.88 || w>2.56 || h>2.55 || match.cost>.42) return null;
  if (b.id===2 && k && h>=1.72 && h>=.79*w && b.score>=.56 &&
      b.rear?.scores?.[k]>=.62 && b.bodyReview?.[k]>=.49 &&
      b.appearance?.[k]>=.36 && b.appearance[3]<.20 &&
      (k===2 || !(b.carrier || b.shape || b.longBody))) {
    const pair=same && type===prev.label && at-prev.anchor<=2100 &&
      Math.abs(w-prev.w)<.24 && Math.abs(h-prev.h)<.25;
    entry.passenger={...sample,label:type,anchor:at,paired:!!pair};
    return null;
  }
  if (!same || !prev.paired || prev.label!==live || entry.confirmed!==live ||
      at-prev.anchor>2100 || Math.abs(w-prev.w)>.22) return null;
  const conflict=b.id===7 && hint===live && h>=1.68 && Math.abs(h-prev.h)<.25;
  const small=b.id===2 && b.generic && type==="car" && b.r-b.x<width*.08 &&
    car.xf>=18 && car.xf>=prev.x-.18 && h>=1.36 && h>=w*.63 &&
    h>=prev.h-.56 && h<=prev.h+.18;
  if (!conflict && !small) return null;
  entry.passenger={...prev,at,x:car.xf,yl:car.yl};
  return live;
}
