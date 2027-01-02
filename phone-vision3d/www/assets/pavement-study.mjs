// Small road-plane patches. Only aggregate statistics leave the worker.
export function roadPatch(p,w,h,model,boxes,light){
 if(!(model?.rows?.length===82 && w>=400 && h>=220 && p?.length===4*w*h &&
      light>=72 && light<=200 && Math.abs(model.horizon)<=.03))return null;
 const strip=[];
 for(let i=0;i<41;i++){
  const j=i>>1,k=j+(i%2),f=.77*w/(7.5+i*.25);
  const y=Math.round(h*(.445+model.horizon)+1.4*f);
  const mid=(model.rows[j]+model.rows[k]+model.rows[j+41]+model.rows[k+41])/4;
  const x=w*.51-f*mid;
  if(!(y>0&&y<h-1&&x>f*1.3&&x<w-1-f*1.3) ||
     boxes.some(b=>y>=b.y-2&&y<=b.b+2&&x+f*1.2>=b.x&&x-f*1.2<=b.r)){
    strip.push(null);continue;
  }
  const gray=d=>{
   const t=4*(y*w+Math.round(x+d*f));
   return (p[t]+2*p[t+1]+p[t+2])/4;
  };
  const l=gray(-1.25),r=gray(1.25);
  if(Math.abs(l-r)>40||Math.min(l,r)<26){strip.push(null);continue;}
  let bits=0;
  for(let n=0;n<23;n++){
   const d=(n-11)*.1,t=4*(y*w+Math.round(x+d*f));
   if(gray(d)>Math.max(139,l+44,r+44) && Math.min(p[t],p[t+1],p[t+2])>=gray(d)-33) bits|=1<<n;
  }
  strip.push(bits);
 }
 return strip;
}

export function arrowShape(strip){
 if(!strip)return null;
 for(let i=0;i<=strip.length-13;i++){
  const a=strip.slice(i,i+13);
  if(a.some(v=>v===null))continue;
  const stem=v=>(v&0x800) && !(v&~0x3e00);
  const wing=v=>(v&0x3800) && (v&0x380) && (v&0x1c000) && !(v&~0xffff0);
  if(a.slice(0,7).filter(stem).length>=6 && a.slice(7,11).filter(wing).length>=2 &&
     stem(a[12]))return {kind:"straight",range:6+i*.25};
 }
 return null;
}
