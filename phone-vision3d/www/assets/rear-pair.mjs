// A rear view only belongs to the exact same camera and sensor pair.
// Keep a short capture-time window, independent of the display rate.
export function rearDecision(entry,car,match,width,at) {
  const box=match?.box, rear=box?.rear;
  if (!rear || match.bridge || match.cost>.85 || !(car.xf>=2.4 && car.xf<=25) ||
      !(box.x>width*.003 && box.r<width*.997 && box.id===2 && box.score>=.45) ||
      rear.scores?.length!==4 || !rear.scores.every(Number.isFinite)) {
    entry.rears=[];
    return null;
  }
  const scale=(car.xf+1.5)/(.77*width);
  const w=(box.r-box.x)*scale, h=(box.b-box.y)*scale;
  const [sedan,suv,van,other]=rear.scores;
  const before=entry.rears?.at(-1);
  if (before && at-before.at<140) return null;
  const related=entry.streak && before && at-before.at<=750 &&
    Math.abs(w-before.w)<.46 && Math.abs(h-before.h)<.46;
  const views=related ? entry.rears.filter(a=>at-a.at<=1650).slice(-4) : [];
  const complete=box.x>width*.01 && box.r<width*.99 && car.xf>=3;
  const full=complete && w>=1.93 && w<=2.95 && h>=1.57 && h<=2.55 &&
    box.score>=.55 && !rear.pickup && other<.10;
  const review=box.bodyReview;
  views.push({at,w,h,van,sedan,suv,
    // A dark box around just the lamps can be shorter than the body.
    // Require a continuous bright centre and two descending outer edges.
    lit:complete && rear.lamp && w>=1.80 && w<=2.45 && h>=1.00 && h<=2.25 &&
      match.cost<=.50 && other<=.08 && sedan<.40 && van>=.17,
    carrier:full && w>=2 && van>.48 && sedan<.20 && review?.[2]>.27,
    broad:(box.r-box.x)>=width*.22 && !rear.pickup && w>=1.94 && w<=2.70 && h>=1.34 && h<=2.40 &&
      box.score>=.80 && van>=.50 && sedan<.17 && suv<.44 && other<.05,
    tall:full && h>=1.64 && suv>=.50 && van<.12 && review?.[1]>.49 &&
      review[2]<.19 && !box.carrier && !box.shape && !box.longBody,
    low:complete && !rear.pickup && h<1.78 && w<=2.65 && sedan>.64 && review?.[0]>.53});
  entry.rears=views;
  const last=views.at(-1);
  if (views.length<2 || at-views[0].at<200) return null;
  if (views.slice(-2).every(a=>a.carrier) && Math.max(last.van,before.van)>.70) return "van";
  if (last.broad && before.broad && views.some(a=>a.broad && a.van>.72)) return "van";
  if (last.low && before.low && Math.max(last.sedan,before.sedan)>.80) return "car";
  if (views.length<3 || at-views[0].at<400) return null;
  if (last.lit && views.filter(a=>a.lit).length>=3 &&
      views.some(a=>a.lit && a.van>=.32) && !views.some(a=>a.low)) return "van";
  if (last.tall && views.filter(a=>a.tall).length>=2 &&
      views.some(a=>a.tall && a.suv>=.65) &&
      !views.some(a=>a.low || a.carrier || a.lit || a.van>.30)) return "suv";
  if (last.low && views.slice(-3).every(a=>a.low)) return "car";
  return null;
}
