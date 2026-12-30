// Cache the horizontal bilinear sampling plan for each network input.
// A worker processes one frame at a time and uses three fixed widths.
const plans=new Map();
const colour=[.485,.456,.406].map((mean,c)=>
  Float32Array.from({length:256},(_,i)=>(i/255-mean)/[.229,.224,.225][c]));

function horizontal(span,width) {
  let plan=plans.get(width);
  if (!plan) {
    plan={left:new Uint16Array(width),right:new Uint16Array(width),weight:new Float64Array(width)};
    plans.set(width,plan);
  }
  if (plan.span!==span) {
    const step=span/width;
    for (let i=0;i<width;i++) {
      const f=Math.max(0,(i+.5)*step-.5), x=Math.floor(f);
      plan.left[i]=4*x;
      plan.right[i]=4*Math.min(x+1,span-1);
      plan.weight[i]=f-x;
    }
    plan.span=span;
  }
  return plan;
}

function channel(data,l,r,offset,u,v) {
  const a=data[l]*(1-u)+data[r]*u;
  const b=data[l+offset]*(1-u)+data[r+offset]*u;
  return Math.round(a*(1-v)+b*v);
}

// A padded detector tensor uses its full plane size, even for a short image.
export function resizePlanar(data,stride,x0,y0,x1,y1,width,height,dst,rgb) {
  const {left,right,weight}=horizontal(x1-x0,width);
  const sy=(y1-y0)/height, size=dst.length/3;
  const red=rgb?0:2*size, blue=rgb?2*size:0;
  // Resizing overwrites every image pixel. Pad just the remaining rows in
  // each detector plane, even when a shorter view shares the same buffer.
  if (!rgb && width*height<size) {
    for (let offset=0;offset<dst.length;offset+=size)
      dst.fill(114,offset+width*height,offset+size);
  }
  for(let y=0;y<height;y++) {
    const fy=Math.max(0,(y+.5)*sy-.5), iy=Math.floor(fy), v=fy-iy;
    const top=4*((iy+y0)*stride+x0);
    const step=iy+y0+1<y1 ? 4*stride : 0;
    for(let x=0;x<width;x++) {
      const l=top+left[x], r=top+right[x], u=weight[x], j=y*width+x;
      const a=channel(data,l,r,step,u,v);
      const b=channel(data,l+1,r+1,step,u,v);
      const c=channel(data,l+2,r+2,step,u,v);
      dst[red+j]=rgb ? colour[0][a] : a;
      dst[size+j]=rgb ? colour[1][b] : b;
      dst[blue+j]=rgb ? colour[2][c] : c;
    }
  }
}
