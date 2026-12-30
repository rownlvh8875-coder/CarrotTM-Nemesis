// A rear view only belongs to the exact same camera and sensor pair.
// Keep a short capture-time window, independent of the display rate.
export function rearDecision(entry,car,match,width,at) {
  const box=match?.box, rear=box?.rear;
  // An approaching edge may finish a proposal made by two full, broad
  // views. A clipped box cannot initiate or complete a decision.
  const priorPair=entry.rears?.slice(-2);
  const finishing=priorPair?.length===2 && priorPair.every(v=>v.broad && !v.edge);
  const edge=box && (box.x<=width*.003 || box.r>=width*.997);
  if (!rear || match.bridge || match.cost>.85 || !(car.xf>=2 && car.xf<=25) ||
      !(box.x>0 && box.r<width && box.id===2 && box.score>=.45) || (edge && !finishing) ||
      rear.scores?.length!==4 || !rear.scores.every(Number.isFinite)) {
    entry.rears=[];
    entry.roof=null;
    return null;
  }
  const scale=(car.xf+1.5)/(.77*width);
  const w=(box.r-box.x)*scale, h=(box.b-box.y)*scale;
  const [sedan,suv,van,other]=rear.scores;
  const before=entry.rears?.at(-1);
  if (before && at-before.at<140) return null;
  const related=entry.streak && before && at-before.at<=750 &&
    Math.abs(w-before.w)<.46 && Math.abs(h-before.h)<.46;
  if (edge && !related) {
    entry.rears=[];
    entry.roof=null;
    return null;
  }
  const views=related ? entry.rears.filter(a=>at-a.at<=1650).slice(-4) : [];
  const complete=box.x>width*.01 && box.r<width*.99 && car.xf>=3;
  const full=complete && w>=1.93 && w<=2.95 && h>=1.57 && h<=2.55 &&
    box.score>=.55 && !rear.pickup && other<.10;
  const review=box.bodyReview;
  const passenger=box.appearance;
  const clean=complete && !rear.pickup && !box.carrier && !box.shape && !box.longBody &&
    box.score>=.65 && review?.[2]<.18 && van<.13 && other<.09 &&
    w>=1.85 && w<=2.70 && h>=1.38 && h<=2.50;
  views.push({at,w,h,van,sedan,suv,edge,
    // A high rear can get a sedan label when the body review abstains.
    // Require repeated independent rear and appearance support at radar scale.
    measured:car.radar && full && match.cost<=.35 && box.score>=.56 &&
      !box.generic && !box.carrier && !box.shape && !box.longBody &&
      w<=2.48 && h>=1.82 && h<=2.34 && h>=w*.87 &&
      suv>=.66 && van<.10 && sedan<.27 && passenger?.[1]>=.30 &&
      passenger[1]>=passenger[0]-.06 && passenger[2]<.24 && passenger[3]<.20 &&
      (!review || (review[1]>.45 && review[2]<.14)),
    // The top of a dark window is sometimes excluded by the detector.
    // Keep the width check and require a taller view in the same burst.
    // The roof can disappear from the detected box as a car begins
    // moving. A lower crop must agree with an earlier full-height view.
    consistent:clean && suv>.55 && review[1]>.48 && passenger?.[1]>.36 &&
      sedan<.42 && match.cost<=.50,
    possible:clean && suv>=.49 && review[1]>=.46 && passenger?.[1]>=.28,
    raised:clean && h>=1.68 && suv>=.70 && review[1]>=.60 && passenger?.[1]>=.41,
    close:!rear.pickup && !box.carrier && !box.shape && !box.longBody &&
      car.xf<5 && w>=2 && w<=3.20 && h>=1.65 && h<=2.40 &&
      box.score>=.72 && box.type==="suv" && suv>=.6 && van<.11 &&
      review?.[1]>.66 && passenger?.[1]>.45 && match.cost<.5,
    // A dark box around just the lamps can be shorter than the body.
    // Require a continuous bright centre and two descending outer edges.
    lit:complete && rear.lamp && w>=1.80 && w<=2.45 && h>=1.00 && h<=2.25 &&
      match.cost<=.50 && other<=.08 && sedan<.40 && van>=.17,
    // A full light bar can touch the top of a short crop. Accept this
    // outline only as part of a complete three-frame, two-sided pattern.
    wrap:complete && rear.wrap && w>=1.80 && w<=2.45 && h>=.92 && h<=2.25 &&
      match.cost<=.40 && other<.05 && sedan<.48,
    carrier:full && w>=2 && van>.48 && sedan<.20 && review?.[2]>.27,
    agreed:complete && box.type==="van" && w>=2 && w<=2.9 && h>=1.4 && h<=2.55 &&
      !rear.pickup && box.score>=.70 && van>.42 && sedan<.18 &&
      passenger?.[2]>.30 && review?.[2]>.58,
    broad:car.xf>=2.4 && (box.r-box.x)>=width*.22 && !rear.pickup && w>=1.94 && w<=2.70 && h>=1.34 && h<=2.40 &&
      box.score>=.80 && van>=.50 && sedan<.17 && suv<.44 && other<.05,
    tall:full && h>=1.64 && suv>=.50 && van<.12 && review?.[1]>.49 &&
      review[2]<.19 && !box.carrier && !box.shape && !box.longBody,
    low:complete && !rear.pickup && h<1.78 && w<=2.65 && sedan>.64 && review?.[0]>.53});
  entry.rears=views;
  const last=views.at(-1);
  // A roofline can drop out of the box while its width is stable.
  // Only two full, consistent tall views can start the short renewal
  // window. A renewal itself does not extend it.
  if (!related || !clean || Math.abs(w-entry.roof?.w)>.18) entry.roof=null;
  if (last.tall && before?.tall && related && clean && Math.abs(before.w-w)<.18 &&
      Math.max(before.suv,suv)>.65) entry.roof={at,w};
  if (entry.confirmed==="suv" && entry.roof && at-entry.roof.at<=2200 &&
      match.cost<.42 && box.score>=.68 && h>=1.36 && w>=1.85 && w<=2.55 &&
      van<.10 && suv>=.35 && review[1]>=.42 && passenger?.[1]>=.32) return "suv";
  if (views.length<2 || at-views[0].at<200) return null;
  if (views.slice(-2).every(a=>a.carrier) && Math.max(last.van,before.van)>.70) return "van";
  if (last.broad && before.broad && views.some(a=>a.broad && a.van>.72)) return "van";
  if (last.agreed && before.agreed && Math.max(last.h,before.h)>=1.60 &&
      Math.max(last.van,before.van)>.75) return "van";
  if (last.close && before.close) return "suv";
  if (last.tall && entry.confirmed==="suv" && match.cost<.40 &&
      last.suv>=.74 && review[1]>=.65 && passenger?.[1]>=.4 &&
      views.some(v=>v!==last && v.consistent && Math.abs(v.w-w)<.20) &&
      !views.some(v=>v.carrier || v.lit || v.van>.20)) return "suv";
  if (last.low && before.low && Math.max(last.sedan,before.sedan)>.80) return "car";
  if (views.length<3 || at-views[0].at<400) return null;
  if (last.measured && before.measured && views.at(-3).measured &&
      at-views.at(-3).at>=400 && at-views.at(-3).at<=1150 &&
      views.slice(-3).every(v=>Math.abs(v.w-w)<.20 && Math.abs(v.h-h)<.22) &&
      Math.max(suv,before.suv,views.at(-3).suv)>.80 &&
      !views.some(v=>v.low || v.carrier || v.lit || v.van>.20)) {
    entry.measuredSuv={at,anchor:at,w,h,yl:car.yl};
    return "suv";
  }
  if (last.wrap && views.slice(-3).every(a=>a.wrap) &&
      views.slice(-3).filter(a=>a.lit && a.van>.42).length>=2) return "van";
  if (last.lit && views.filter(a=>a.lit).length>=3 &&
      views.some(a=>a.lit && a.van>=.32) && !views.some(a=>a.low)) return "van";
  if (last.consistent && before.consistent && views.some(a=>a.raised) &&
      !views.some(a=>a.low || a.carrier || a.lit || a.van>.25)) return "suv";
  if (last.possible && views.slice(-3).every(a=>a.possible) &&
      views.some(a=>a.raised) && Math.max(last.suv,before.suv)>.64 &&
      !views.some(a=>a.low || a.carrier || a.lit || a.van>.30)) return "suv";
  if (last.tall && views.filter(a=>a.tall).length>=2 &&
      views.some(a=>a.tall && a.suv>=.65) &&
      !views.some(a=>a.low || a.carrier || a.lit || a.van>.30)) return "suv";
  if (last.low && views.slice(-3).every(a=>a.low)) return "car";
  return null;
}
