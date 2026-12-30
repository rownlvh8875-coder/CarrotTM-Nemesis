// Fuse the new readouts into the existing stream. A body classification
// cannot create, move, or reidentify a radar target.
const valid=(a,n)=>a?.length===n && a.every(Number.isFinite);
export function rejectSparse(box,z,focus,dual) {
  return box.id===2 && box.score>=.42 && box.score<.62 && Number.isFinite(z) &&
    valid(focus,5) && valid(dual,5) && ((z<2.2 && focus[4]>.25 && dual[4]>.1) ||
      (z<3.2 && focus[4]>.55 && dual[4]>.5));
}
export function refineSparse(box,width,light,z,pp,track,aux,focus,dual) {
  if (box.id!==2 || !valid(box.appearance,4) || !valid(track,5) ||
      !valid(aux,4) || light<12 || box.score<.52) return;
  const full=box.x>width*.01 && box.r<width*.99;
  const mpv=(box.attrs?.[2]||0)+(box.attrs?.[4]||0);
  const paired=valid(focus,5) && valid(dual,5);
  const used=box.appearance;
  if (paired && full && box.score>=.58) {
    const scores=focus.slice(0,4).map((v,i)=>.58*v+.42*dual[i]);
    const [first,next]=[0,1,2,3].sort((i,j)=>scores[j]-scores[i]);
    const coherent=first!==0 || (track[0]>.44 && aux[0]>.45 && used[1]<.29 && used[2]<.18);
    if (coherent && first<3 && scores[first]>.52 && scores[first]>scores[next]+.19 &&
        focus[first]>.37 && dual[first]>.37 && used[first]>.18 &&
        Math.max(used[3],scores[3])<.28) {
      // The latest model can strengthen a view, never replace a
      // contradictory pair of legacy classifications in one frame.
      box.appearance=used.map((v,i)=>.60*v+.40*scores[i]);
    }
  }
  if(box.score<.62 || !(z>-.4) || used[3]>.23) return;
  const supported=track[2]>.46 && track[2]>track[1]+.09 &&
    aux[2]>.12 && mpv>.36 && used[2]>.28;
  const learned=paired && focus[2]>.5 && dual[2]>.39 &&
    track[2]>.28 && aux[2]>.21 && mpv>.22 && used[2]>.22;
  if(full && (supported || learned)) box.shape=true;
  // Oblique views shorten the apparent height. Require support from the
  // two versions of each model and a low saloon score, not just width.
  if(paired && (full || box.r-box.x>=width*.23) && box.score>.72 &&
      used[2]>.36 && used[2]>used[1]-.15 && track[2]+aux[2]>.83 &&
      Math.min(track[2],aux[2])>.18 && focus[2]+dual[2]>.47 &&
      track[0]+aux[0]+focus[0]+dual[0]<.85 &&
      Math.max(track[3],aux[3],focus[3],dual[3])<.29)
    box.longBody=true;
}
