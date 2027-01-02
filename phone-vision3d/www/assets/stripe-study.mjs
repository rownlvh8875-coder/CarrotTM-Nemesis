// Daylight road-mark study. Never a turn restriction or a source of geometry.
// Project only the two inner boundaries supplied by the current model.
const count=41;
export function corridors(lanes,horizon=0){
 if(!lanes || !Number.isFinite(horizon) || Math.abs(horizon)>.03)return null;
 const rows=new Float32Array(count*2);
 for(let side=0;side<2;side++){
  const line=lanes[side+1],x=line?.xf,y=line?.yl;
  if(!(line?.prob>=.8 && x?.length>=2 && x.length===y?.length && x[0]<=6 && x[x.length-1]>=26))return null;
  let j=1;
  for(let i=0;i<count;i++){
   const m=6+i*.5;
   while(j<x.length-1 && x[j]<m)j++;
   if(!(x[j]>x[j-1] && x[j]>=m))return null;
   const v=y[j-1]+(y[j]-y[j-1])*(m-x[j-1])/(x[j]-x[j-1]);
   if(!Number.isFinite(v) || Math.abs(v)>4.5 || (i<5 && (side?-v:v)<.65))return null;
   const width=rows[i]-v;
   if(side && !(width>=2.65 && width<=4.35))return null;
   rows[i+side*count]=v;
  }
 }
 return {rows,horizon};
}

// Require a thin pale ridge with darker asphalt on both sides.
// Unknown pixels and occluded samples do not count as gaps.
export function stripeProbe(p,w,h,model,boxes,light){
 if(!model || !(light>=72 && light<=205 && w>=400 && h>=220 && p?.length===4*w*h) ||
    model.rows?.length!==2*count)return null;
 const gray=(x,y)=>{const k=(x+y*w)*4;return (p[k]+2*p[k+1]+p[k+2])*.25;};
 const results=[];
 for(let side=0;side<2;side++){
  let marks=0,clear=0,runs=0,skip=0,span=0,gap=0,armed=true;
  for(let i=0;i<count;i++){
   const f=.77*w/(7.5+i*.5), row=Math.round((.445+model.horizon)*h+1.4*f);
   const col=Math.round(.51*w-f*model.rows[side*count+i]);
   const d=Math.max(4,Math.round(f*.24)), pad=Math.max(2,Math.round(f*.13));
   if(!(row>0 && row<h-1 && col>d+pad && col<w-d-pad) ||
     boxes.some(box=>box.y<=row+2 && box.b>=row-2 && col+d+pad>=box.x && col-d-pad<=box.r)){
    skip++;continue;
   }
   let found=false,flat=true;
   for(let x=col-pad;x<=col+pad;x++){
    const mid=gray(x,row),a=gray(x-d,row),b=gray(x+d,row);
    if(mid>125 && mid<249 && mid-Math.max(a,b)>=40 && Math.abs(a-b)<48 &&
       Math.min(p[(row*w+x)*4],p[(row*w+x)*4+1],p[(row*w+x)*4+2])>=mid-36){
      found=true;break;
    }
    if(mid<28 || mid>170 || Math.abs(mid-a)>26 || Math.abs(mid-b)>26)flat=false;
   }
   if(found){
    span++;marks++;gap=0;
    if(armed && span>=4){runs++;armed=false;}
   }else if(flat){clear++;span=0;gap++;if(gap>=4)armed=true;}
   else skip++;
  }
  results.push(skip>3 ? null : marks>=36 && clear<3 ? "solid" :
   runs>=2 && marks>=12 && clear>=10 ? "broken" : null);
 }
 return results;
}

export function stripeRun(previous,pair,at){
 if(!pair || pair.length!==2 || !Number.isFinite(at))return null;
 const fresh=previous && at>previous.at && at-previous.at<=500;
 const hits=pair.map((type,i)=>type==="solid"||type==="broken" ?
   (fresh && type===previous.pair[i]?Math.min(previous.hits[i]+1,4):1):0);
 return {pair,at,hits,solid:hits.some((n,i)=>n===4 && pair[i]==="solid"),
   broken:hits.some((n,i)=>n===4 && pair[i]==="broken")};
}
