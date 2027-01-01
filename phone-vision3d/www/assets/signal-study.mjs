// Recording review only. Look for two similarly sized, horizontally paired
// lamps. A colour candidate cannot tell us which movement a light controls.
function hue(r,g,b) {
  if (r>165 && g>143 && Math.abs(r-g)<68 && Math.min(r,g)>b+78) return 2;
  if (r>160 && r-g>=38 && r-b>=35 && g>=b-22) return 1;
  if (g>145 && g-r>=42 && g>=b-24 && b>65) return 3;
  return 0;
}

export function candidate(rgba,w,h) {
  if (!(w>=128 && w<=640 && h>=40 && h<=320 && rgba.length===4*w*h)) return null;
  const mask=new Uint8Array(w*h), stack=new Int32Array(w*h);
  const border=Math.floor(.18*w);
  for(let y=3;y<h-6;y++) for(let x=border;x<w-border;x++){
    const i=y*w+x;
    mask[i]=hue(rgba[i*4],rgba[i*4+1],rgba[i*4+2]);
  }
  const spots=[], offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
  for(let i=0;i<mask.length;i++){
    const c=mask[i];
    if(!c) continue;
    let count=1,k=0,l=w,r=0,t=h,b=0;
    mask[i]=0;
    stack[0]=i;
    while(k<count) {
      const j=stack[k++], x=j%w, y=(j/w)|0;
      l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
      for(const d of offsets) if(mask[j+d]===c) {
        mask[j+d]=0;
        stack[count++]=j+d;
      }
    }
    const dx=r-l+1,dy=b-t+1;
    if(count<4 || dx>dy*2 || dy>dx*2 || Math.max(dx,dy)>w*.03 || count<.35*dx*dy) continue;
    // A patch in a bright surface can pass the colour thresholds.
    // Require separation from a narrow surround before pairing it.
    if(l<2 || r>=w-2 || t<2 || b>=h-2) continue;
    let surround=0,bright=0;
    const channel=c===3?1:0;
    for(let k=0;k<count;k++) bright+=rgba[4*stack[k]+channel];
    for(let x=l;x<=r;x++) {
      surround+=rgba[4*((t-2)*w+x)+channel]+rgba[4*((b+2)*w+x)+channel];
    }
    for(let y=t;y<=b;y++) {
      surround+=rgba[4*(y*w+l-2)+channel]+rgba[4*(y*w+r+2)+channel];
    }
    if(bright/count-surround/(2*(dx+dy))<32) continue;
    spots.push({c,x:(l+r)/2,y:(t+b)/2,size:Math.max(dx,dy)});
    if(spots.length>50) return null;
  }
  let result=0, row=0, diameter=0;
  for(const a of spots) for(const b of spots) {
    const gap=b.x-a.x, size=Math.max(a.size,b.size);
    if(gap<w*.034 || gap>w*.21 || gap<4*size || gap>19*size ||
        Math.abs(a.y-b.y)>Math.max(2,gap*.12) || size>2*Math.min(a.size,b.size) ||
        Math.abs((a.x+b.x)/2-w/2)>w*.18) continue;
    if(a.c!==b.c || (result && result!==a.c)) return null;
    // Two distinct vertical rows may serve different movements.
    if (result && Math.abs(row-(a.y+b.y)/2)>2*Math.max(size,diameter)) return null;
    row=(a.y+b.y)/2;
    diameter=size;
    result=a.c;
  }
  return [null,"red","amber","green"][result];
}
