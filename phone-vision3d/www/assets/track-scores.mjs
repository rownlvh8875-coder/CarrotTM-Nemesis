// 2.27 heads run in the existing sessions. Geometry is folded into each
// output in the worker. The four values are ridge scores, not probabilities.
const valid=(x,n)=>x?.length===n && x.every(Number.isFinite);
const classes=["car","suv","van"];
export function veto(box,z,pp,base,track) {
  if (!valid(track,5) || !valid(base,5) || !valid(pp,6) || !Number.isFinite(z) ||
      box.id===3 || box.score>=.63 || box.score<.42) return false;
  return z<1.15 && track[4]>.1 && (base[4]>-.9 || pp[5]>.05);
}

export function recheck(box,width,z,light,pp,base,second,track,aux) {
  if(!valid(track,5) || !valid(base,5) || !valid(pp,6) || !(light>=12) ||
     box.id===3 || !(box.score>=.42)) return;
  if(box.score<.56 && z<1 && track[4]>.6) {
    box.type=null;
    return;
  }
  // A pickup with a covered bed looks like a passenger van. A strong
  // pickup attribute can veto a geometric promotion. Alone it is too
  // unreliable to discard the image classifiers’ single-view result.
  const cargo=Math.max(box.attrs?.[5]||0,box.attrs?.[7]||0);
  if (box.id===2 && cargo>=.60 && cargo>Math.max(box.attrs?.[2]||0,box.attrs?.[4]||0)+.20) {
    // A dark cropped rear can look like a pickup to the attribute
    // model. A generic detector label cannot resolve that conflict.
    // Keep the box for sensor association, without voting for a saloon.
    if (light < 32 && cargo >= .85 && box.type === "car" &&
        box.attrs[0] < .20 && track[0] < .35 && valid(aux,4) && aux[0] < .45 &&
        (track[1] > track[0] || aux[1] > aux[0])) box.type = null;
    return;
  }
  const extra=valid(aux,4) && valid(second,4);
  // A short, box-shaped people carrier is sometimes labelled COCO bus.
  // Never promote from a single model or over a confident full bus.
  if (box.id===5 && extra && box.score>=.54 && box.score<.81 && pp[0]<.45 &&
      track[2]>.66 && aux[2]>.60 && Math.max(track[3],aux[3])<.22 &&
      box.r-box.x<width*.46) {
    box.type="van";
    return;
  }
  if(box.id!==2 || (box.type && !classes.includes(box.type)) ||
     (box.score<.66 && pp[5]>.65) || box.r-box.x<width*.08) return;
  const prior=[pp[1],pp[2],pp[4],Math.max(pp[0],pp[3])];
  const score=prior.map((p,i)=>.14*p+(extra ?
    .2*base[i]+.2*second[i]+.24*track[i]+.22*aux[i] :
    .4*base[i]+.46*track[i]));
  const full=box.x>.006*width && box.r<.994*width;
  // A broad partial rear may be useful when both new experts agree.
  // Never infer a width from a clipped view, or use it to start a bus.
  const broad=box.r-box.x>width*.19 && box.score>=.74;
  if (extra && (full || broad) && box.score>=.52) {
    // MPV appearance is weak evidence by itself. Forward a flag only,
    // for several separate radar scale checks on a complete rear view.
    const carrier=(box.attrs?.[2]||0)+(box.attrs?.[4]||0);
    if (full && track[2]>.35 && track[2]>track[1]+.10 &&
        aux[2]>.20 && base[2]+second[2]+pp[4]>.75 &&
        (carrier>.15 || pp[4]>.30) && score[3]<.22)
      box.carrier=true;
    // The new experts were fitted on local MPVs including rear and side
    // views. Require support from both networks before raising their weight.
    const learned=track.slice(0,4).map((x,i)=>.62*x+.38*aux[i]);
    // If the two additional classifiers clearly favour the lower body,
    // withhold an SUV promotion on a disputed view of a passenger car.
    if (track[0]>track[1]+.09 && aux[0]>aux[1]+.09 && learned[0]>.45 &&
        score[2]<.22 && score[3]<.22) {
      score[0]=.25*score[0]+.75*learned[0];
      score[1]=.25*score[1]+.75*learned[1];
    }
    const close=track[2]>.45 && aux[2]>.27 && learned[2]>.41 &&
      Math.max(learned[0],learned[1],learned[3])<learned[2]-.08 && score[3]<.23;
    if (close) {
      for(let k=0;k<4;k++) score[k]=.18*score[k]+.82*learned[k];
      if (learned[2]>.56 && aux[2]>.38 && score[2]>Math.max(score[0],score[1])+.16)
        box.type="van";
    } else if (base[2]>.54 && second[2]>.41 && pp[4]>.19 &&
               Math.max(base[1],second[1])<.35 && score[3]<.24) {
      for(let k=0;k<4;k++) score[k]=.50*score[k]+.26*base[k]+.24*second[k];
    }
  }
  if (box.score>=.52 && (full || (broad && extra && track[2]>.53 && aux[2]>.39)))
    box.appearance=score;
  const [i,j]=[0,1,2,3].sort((i,j)=>score[j]-score[i]);
  if(i===3 || classes[i]===box.type || box.score<.52) return;
  const margin=score[i]-score[j];
  const required=(box.type ? .23 : .13)+(extra ? 0 : .07)+(light<32 ? .055 : 0);
  if (margin<required || score[i]<.43 || track[i]<.32 || (extra && aux[i]<.27)) return;
  if (box.type && (box.type==="van" || box.type==="suv") &&
      (margin<.31 || prior[i]<.20 || !extra)) return;
  if (i===2 && (score[3]>.26 || Math.max(base[i],prior[i])<.19)) return;
  if (i===0 && box.type) return;
  box.type=classes[i];
}
