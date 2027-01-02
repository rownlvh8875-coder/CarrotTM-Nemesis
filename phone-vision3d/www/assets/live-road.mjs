// Display-space shoulder width. Never move a sensor point or keep a lost edge.
export function settleEdge(edge, lane, memory, dt, side) {
  const weight = 1-Math.exp(-Math.min(dt,.2)/.105);
  for(let i=0;i<memory.length;i++){
    if(!edge.valid[i] || !lane?.valid[i]){memory[i]=NaN; continue;}
    const width=side*(edge.yl[i]-lane.yl[i]), prev=memory[i];
    const stable=width>.15 && prev>.15 && Math.abs(width-prev)<.48 && dt>0 && dt<.15;
    const value=stable ? prev+weight*(width-prev) : width;
    memory[i]=value;
    if(stable)edge.yl[i]=lane.yl[i]+side*value;
  }
}
