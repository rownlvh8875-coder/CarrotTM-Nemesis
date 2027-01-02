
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
