// Synthetic selection workload only. Excludes WebGL and the first 60 warmup scans.
import { SceneryMapLayer } from '../www/assets/map-scenery.js';
import { createHash } from 'node:crypto';
const objects=Array.from({length:16000},(_,n)=>({kind:'road',
  center:[(n%160-80)*16,(Math.trunc(n/160)-50)*16],radius:(n%97===0 ? 180 : (2+n%12)),id:n}));
const layer={map:{origin:[0,0],objects},meshes:new Set(objects),
  removeMeshes(keep){this.selection=[...keep].map(i=>i.id)}};
const sums=createHash('sha256'),times=[];
for(let i=0;i<540;i++){
 const start=performance.now();
 const pose={x:-700+3*i,y:140*Math.sin(i*.02),course:i*.022,scale:.796};
 SceneryMapLayer.prototype.scan.call(layer,pose,!!(i%2),()=>0);
 const elapsed=performance.now()-start;
 if(i>=60) times.push(elapsed);
 sums.update(JSON.stringify(layer.selection));
}
times.sort((a,b)=>a-b);
console.log({objects:objects.length,scans:times.length,medianMs:times[240],p95Ms:times[456],selection:sums.digest('hex')});
