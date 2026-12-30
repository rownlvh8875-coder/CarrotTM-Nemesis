// A van seen at close range can briefly look like a truck as it pulls
// away. Renew only an existing label, on the same optical track, using
// current range and apparent body size. No extrapolated observation.
export function departingVan(entry,car,match,width,at,live) {
  const box=match?.box;
  if (!box || match.bridge || match.cost>.72 || !(box.score>=.40) ||
      !(box.x>width*.01 && box.r<width*.99 && car.xf>=2.3 && car.xf<=18) ||
      ![2,5,7].includes(box.id)) {
    entry.departure=null;
    return false;
  }
  const scale=(car.xf+1.5)/(.77*width);
  const w=(box.r-box.x)*scale,h=(box.b-box.y)*scale;
  const rear=box.rear, review=box.bodyReview;
  const strong=box.id===2 && car.xf<9 && w>=1.95 && w<=2.75 && h>=1.32 && h<=2.52 &&
    box.score>=.65 && !rear?.pickup && rear?.scores[2]>.66 &&
    review?.[2]>.57 && box.appearance?.[2]>.30;
  const prev=entry.departure;
  if (strong) {
    entry.departure={at,range:car.xf,initial:car.xf,w,h,
      paired:!!prev && at>prev.at && at-prev.at<=750 &&
        Math.abs(prev.w-w)<.40 && Math.abs(prev.h-h)<.48,
      since:at};
    return false;
  }
  // Reset on an interrupted track, a shrinking range, implausible growth,
  // or independent evidence that another vehicle has entered the box.
  if (!prev?.paired || !live || !entry.streak || !(at>prev.at && at-prev.at<=750) ||
      at-prev.since>8000 || car.xf<prev.range-.35 || car.xf-prev.range>4.5 ||
      !(w>=1.88 && w<=2.65 && h>=1.60 && h<=2.55) ||
      Math.abs(w-prev.w)>.36 || Math.abs(h-prev.h)>.43 ||
      (review?.[1]>.70 && rear?.scores[1]>.70) || box.appearance?.[3]>.35) {
    entry.departure=null;
    return false;
  }
  entry.departure={...prev,at,range:car.xf,w,h};
  return car.xf>=prev.initial+.5 && h>=1.72 && h>=.80*w && match.cost<=.48;
}
