
// Keep the measured bend. Damp only small outward changes in the
// distance from the current path to a noisy edge.
export function settleWidth(memory,edge,path,sign,std,dt){
  if(!memory || !path || !edge)return;
  const widths=memory.relative??=new Float32Array(path.yl.length);
  const retain=dt>0 && dt<.1 && std>.45 ? Math.exp(-dt/.078)*Math.min(1,(std-.45)*2):0;
  for(let i=0;i<widths.length;i++){
    const width=sign*(edge.yl[i]-path.yl[i]);
    if(!(edge.valid[i] && path.valid[i] && width>1.5 && width<12)){
      widths[i]=0;continue;
    }
    const change=width-widths[i];
    if(retain && widths[i]>0 && change>0 && change<.52)
      edge.yl[i]-=sign*change*retain*(1-change/.52);
    widths[i]=sign*(edge.yl[i]-path.yl[i]);
  }
}

// Recess only the kerb at a matched mouth. Preserve the actual edge
// and high-confidence paint even at a side street.
export function cornerOpening(m,side,x,base){
  if(!m || !m[side+2] || !(m[1]>=3 && m[1]<=18))return base;
  const d=m[1]-Math.abs(x-m[0]);
  const t=Math.max(0,Math.min(1,(d+.85)/2.35));
  return Math.max(base,t*t*(3-2*t));
}
export function turnPaint(m,mask,slot,x,prob){
  if(!m || !(mask&(1<<slot)) || !(prob>=.25 && prob<.8))return 1;
  const inside=Math.max(0,Math.min(1,(m[1]-Math.abs(x-m[0]))/2));
  const dash=.5+.5*Math.cos((x-m[0])*Math.PI/2);
  return 1-inside*dash*Math.min(.8,(.8-prob)*2);
}
