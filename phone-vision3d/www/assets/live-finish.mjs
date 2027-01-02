
// Width is relative to the current path, not a point in the vehicle frame.
// Resample the preceding profile at the distance now in front of the car.
// Walk forward in place: only values at or ahead of i are ever needed.
export function advanceWidth(widths,grid,speed,dt){
  if(!widths)return;
  if(!(speed>=0 && speed<65 && dt>0 && dt<.09)){
    widths.fill(0);return;
  }
  const step=speed*dt;
  if(step<.005)return;
  for(let i=0,j=0;i<grid.length;i++){
    const x=grid[i]+step;
    while(j+1<grid.length && grid[j+1]<=x)j++;
    const a=widths[j],b=widths[j+1];
    widths[i]=a>0 && b>0 && Math.abs(a-b)<.8 ?
      a+(b-a)*(x-grid[j])/(grid[j+1]-grid[j]) : 0;
  }
}
