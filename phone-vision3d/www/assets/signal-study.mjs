// Recording review only. Look for two similarly sized, horizontally paired
// lamps. A colour candidate cannot tell us which movement a light controls.
function hue(r,g,b) {
  if (r>165 && g>143 && Math.abs(r-g)<68 && Math.min(r,g)>b+78) return 2;
  if (r>160 && r-g>=38 && r-b>=35 && g>=b-22) return 1;
  if (g>145 && g-r>=42 && g>=b-24 && b>65) return 3;
  return 0;
}

export function candidate(rgba,w,h,geometry=null) {
  if (!(Number.isInteger(w) && Number.isInteger(h) && w>=128 && w<=640 && h>=40 && h<=320 && rgba?.length===4*w*h)) return null;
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
  let result=0, row=0, diameter=0, middle=0, separation=0;
  for(const a of spots) for(const b of spots) {
    const gap=b.x-a.x, size=Math.max(a.size,b.size);
    if(gap<w*.034 || gap>w*.21 || gap<4*size || gap>19*size ||
        Math.abs(a.y-b.y)>Math.max(2,gap*.12) || size>2*Math.min(a.size,b.size) ||
        Math.abs((a.x+b.x)/2-w/2)>w*.18) continue;
    if(a.c!==b.c || (result && result!==a.c)) return null;
    // Two distinct vertical rows may serve different movements.
    if (result && Math.abs(row-(a.y+b.y)/2)>2*Math.max(size,diameter)) return null;
    // Repeated colours on the same row may be different movements.
    // Reject overlapping pair hypotheses instead of tracking their average.
    if(result && Math.abs(middle-(a.x+b.x)/2)>size)return null;
    middle=(a.x+b.x)/2;
    separation=gap;
    row=(a.y+b.y)/2;
    diameter=size;
    result=a.c;
  }
  if(geometry && result)Object.assign(geometry,{x:middle/w,y:row/w,gap:separation/w});
  return [null,"red","amber","green"][result];
}


// Offline only. Count photos with a red rim around a pale interior, or a
// blue/green rectangle containing light glyphs. No speed or direction inference.
export function signShapes(data,w,h,detail=null) {
  const found={round:false,board:false};
  if(!(w>=128 && h>=40 && w<=640 && h<=320 && data?.length===4*w*h))return found;
  const mask=new Uint8Array(w*h),work=new Int32Array(w*h);
  for(let i=0;i<mask.length;i++){
    const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    mask[i]=r>122 && r>g*1.47 && r>b*1.45 ? 1 :
      (g>62 && g>r*1.45 && g>b*1.08 || b>94 && b>r*1.6 && b>g*1.12) ? 2 : 0;
  }
  let budget=w*h*2;
  for(let i=0;i<mask.length;i++) {
    const k=mask[i]; if(!k)continue;
    let n=1,left=w,right=0,top=h,bottom=0;
    work[0]=i;mask[i]=0;
    for(let j=0;j<n;j++){
      const p=work[j],x=p%w,y=(p/w)|0;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        if(x+a<0||x+a>=w)continue;
        const q=p+a+b*w;
        if(mask[q]===k){mask[q]=0;work[n++]=q;}
      }
    }
    const dx=right-left+1,dy=bottom-top+1,ratio=dx/dy,fill=n/(dx*dy);
    if(left<=0 || right>=w-1 || top<=0 || bottom>=h-1 || dy<10 || dy>h*.55)continue;
    if(k===1 ? ratio<.82||ratio>1.22||fill<.13||fill>.56 :
        ratio<1.45||ratio>5.8||fill<.55||fill>.95)continue;
    if((budget-=dx*dy)<0)break;
    let white=0,inside=0,rim=0;
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const rad=((x-left+.5)/dx-.5)**2+((y-top+.5)/dy-.5)**2;
      if(k===1 && rad>.09)continue;
      inside++;
      const z=4*(y*w+x);
      if(Math.min(data[z],data[z+1],data[z+2])>150)white++;
    }
    if(k===1){
      for(let j=0;j<n;j++){
        const p=work[j],x=p%w,y=(p/w)|0;
        const r=((x-left+.5)/dx-.5)**2+((y-top+.5)/dy-.5)**2;
        if(r>.095&&r<.29)rim++;
      }
      if(rim>.8*n && white>.37*inside)found.round=true;
    }else if(white>.035*inside && white<.39*inside){
      found.board=true;
      if(detail && dx>=64 && dy>=22){
        // Ignore a continuous white rim or arrow. Count separated groups
        // of interior strokes only. This does not decode a destination.
        let groups=0,run=0;
        for(let x=left+4;x<=right-3;x++){
          let lit=0;
          for(let y=top+3;y<=bottom-3;y++){
            const z=4*(y*w+x);
            if(Math.min(data[z],data[z+1],data[z+2])>168)lit++;
          }
          if(lit>=2 && lit<.7*dy)run++;
          else {if(run>=2 && run<dy)groups++;run=0;}
        }
        if(groups>=3)detail.strokes=true;
      }
    }
    if(found.round && found.board && (!detail || detail.strokes))break;
  }
  return found;
}
