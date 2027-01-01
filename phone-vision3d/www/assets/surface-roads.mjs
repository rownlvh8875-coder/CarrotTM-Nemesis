// The map is a ground reference. Never turn an overpass, ramp on another
// level, underground road, parking aisle or path into a surface intersection.
import { isMotorRoad } from "./passage-tags.js";
import { atJoints, finePath, laneCode } from "./street-marks.mjs";

export function surfaceRoad(p) {
  const get=key=>p?.[key] ?? p?.tags?.[key];
  const kind=get("highway");
  if (!isMotorRoad(kind) && get("kind")!=="road") return false;
  if (get("area")==="yes" || get("location")==="underground" ||
      get("location")==="overground" || Number(get("layer")??0)!==0 ||
      ["bridge","tunnel","covered","cutting"].some(key=>get(key)!=null && get(key)!=="no")) return false;
  return !["parking_aisle","driveway","drive-through"].includes(get("service"));
}

export function roadWidth(p) {
  const get=key=>p?.[key] ?? p?.tags?.[key];
  const width=/^\s*(\d+(?:\.\d+)?)\s*(m|ft)?\s*$/i.exec(String(get("width")??""));
  const m=Number(width?.[1])*(width?.[2]?.toLowerCase()==="ft" ? .3048 : 1);
  if (m>=2 && m<=40) return m;
  const lanes=Number(get("lanes"));
  if (Number.isInteger(lanes) && lanes>=1 && lanes<=10) return lanes*3.2;
  // Some two-way roads have only directional counts. A shared turn lane
  // contributes once. Never mirror an incomplete or ambiguous lane count.
  if (get("lanes")==null && [undefined,null,"no","0","false"].includes(get("oneway"))) {
    const forward=get("lanes:forward"),back=get("lanes:backward"),both=get("lanes:both_ways")??0;
    if (/^[1-9]$/.test(forward) && /^[1-9]$/.test(back) && /^\d$/.test(both)) {
      const total=Number(forward)+Number(back)+Number(both);
      if (total<=10) return total*3.2;
    }
  }
  const kind=get("highway");
  if (kind==="service" || kind==="living_street") return 3.8;
  if (kind?.endsWith?.("_link") || ["yes","-1","1"].includes(get("oneway"))) return 4.2;
  return kind==="residential"?5.4:6.5;
}

// Keep the centre of each chunk close to its vertices so the visibility
// budget cannot be consumed by kilometres of a road outside the scene.
export function roadSections(points,scale) {
  const sections=[];
  let section=[points[0]],length=0;
  for(let k=1;k<points.length;k++) {
    const [x,y]=points[k-1],dx=points[k][0]-x,dy=points[k][1]-y;
    const span=Math.hypot(dx,dy)*scale;
    if (!Number.isFinite(span) || span>5000) return [];
    const n=Math.max(1,Math.ceil(span/125));
    for(let j=1;j<=n;j++){
      const end=[x+dx*j/n,y+dy*j/n];
      section.push(end);
      length+=span/n;
      if(length>=120 || section.length>=65){
        sections.push(section);
        section=[end];
        length=0;
      }
    }
  }
  if(section.length>1) sections.push(section);
  return sections;
}

// Bound miters at sharp turns. Elevation is between the background plane
// and sensor asphalt. No directions, lane markings or inferred stop lines.
export function roadGeometry(engine,item,scale=item.way?.scale ?? 1) {
  const way=item.way,reach=item.radius+item.width+30/scale;
  const joints=(way?.joints ?? []).filter(({point,arms}) => arms && Math.hypot(point[0]-item.center[0],point[1]-item.center[1])<reach);
  const centerline=way?.link ? roundedRamp(item.rings[0],scale,way.joints) : item.rings[0];
  const path=finePath(centerline,joints,scale),half=item.width*.5;
  // A street of lower rank lies a little deeper, so that two lines never fight for one place.
  const ground=way?.link ? -.015 : way?.minor ? -.0125 : -.010, code=laneCode(way);
  const vertices=[], colors=[], indices=[], lay=[], clear=[];
  let along=0;
  function normal(a,b) {
    const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy)||1;
    return [-dy/len,dx/len];
  }
  for(let i=0;i<path.length;i++){
    const p=path[i],a=normal(path[Math.max(0,i-1)],p),b=normal(p,path[Math.min(i+1,path.length-1)]);
    let nx=a[0]+b[0],ny=a[1]+b[1];
    const norm=Math.hypot(nx,ny);
    if (norm<.01) [nx,ny]=b;
    else {nx/=norm; ny/=norm;}
    const edge=i===0?b:a;
    const extent=half/Math.max(.65,nx*edge[0]+ny*edge[1]);
    const x=p[0]-item.center[0], y=p[1]-item.center[1];
    if(i) along+=Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1])*scale;
    const {extra,open,steep,lines}=atJoints(p[0],p[1],joints,scale);
    const wide=extra.map(m => 1+m/(half*scale)),kerb=wide.map((w,k) => Math.min(.09*steep[k],w*.5));
    for(const [step,side,outer] of [[-wide[0],0,1],[kerb[0]-wide[0],0,0],[wide[1]-kerb[1],1,0],[wide[1],1,1]]) {
      const edge=outer && !open[side];
      vertices.push(x+nx*extent*step,ground+(edge ? .002 : 0),-y-ny*extent*step);
      const tint=edge?1.5:1;
      colors.push(tint,tint,tint);
      lay.push(step*half*scale,along,half*scale,code);
      clear.push(lines);
    }
    if (i) for(let k=0;k<3;k++){
      const base=(i-1)*4+k;
      indices.push(base,base+1,base+4,base+1,base+5,base+4);
    }
  }
  const geo=new engine.Geometry();
  geo.setAttribute('position',new engine.Attribute(new Float32Array(vertices),3));
  geo.setAttribute('color',new engine.Attribute(new Float32Array(colors),3));
  geo.setAttribute('lay',new engine.Attribute(new Float32Array(lay),4));
  geo.setAttribute('clear',new engine.Attribute(new Float32Array(clear),1));
  geo.setIndex(indices);
  return geo;
}

// A crossing node alone has no direction or extent. Draw stripes only on
// explicit, marked crossing lines, never infer a signal phase from the map.
export function markedCrossing(p) {
  const get=key=>p?.[key] ?? p?.tags?.[key];
  if (get("footway")!=="crossing" && get("kind")!=="crossing") return false;
  if (Number(get("layer")??0)!==0 || ["bridge","tunnel"].some(k=>get(k) && get(k)!=="no")) return false;
  if (["unmarked","no"].includes(get("crossing")) ||
      ["no","none"].includes(get("crossing:markings"))) return false;
  return get("kind")==="crossing" || ["zebra","marked","traffic_signals","uncontrolled"].includes(get("crossing")) ||
    ["yes","zebra","ladder","lines","zebra:paired","zebra:double"].includes(get("crossing:markings"));
}

// The same for a crossing registered as a point on the street.
export function crossingPoint(p) {
  const get=key=>p?.[key] ?? p?.tags?.[key];
  return get("highway")==="crossing" && markedCrossing({crossing:get("crossing"),
    "crossing:markings":get("crossing:markings"),layer:get("layer"),bridge:get("bridge"),tunnel:get("tunnel"),footway:"crossing"});
}

export function crossingGeometry(engine,item) {
  const path=item.rings[0],half=item.width*.5, positions=[], indices=[];
  const step=item.step;
  // Intersect offset lines at each survey vertex. Use the same join on
  // both adjacent segments and cap the miter on folded or malformed ways.
  const normal=(a,b)=>{
    const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y);
    return d>0?[-y/d,x/d]:null;
  };
  const joins=path.map((p,i)=>{
    const a=i?normal(path[i-1],p):null,b=i+1<path.length?normal(p,path[i+1]):null;
    if(!a||!b)return a||b;
    const k=Math.max(.8,1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])/k,(a[1]+b[1])/k];
  });
  // Keep both halves of stripes crossing intermediate survey vertices.
  // Centre the pattern over the whole crossing, independent of the
  // survey direction, avoiding a clipped sliver at the far curb.
  let span=0;
  for (let i=1;i<path.length;i++)
    span+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
  let distance=(span-Math.max(0,Math.round(span/step)-1)*step)*.5;
  const reach=step*.236;
  for(let i=1;i<path.length;i++){
    const [x,y]=path[i-1],dx=path[i][0]-x,dy=path[i][1]-y;
    const len=Math.hypot(dx,dy);
    if(!len)continue;
    const u=dx/len,v=dy/len;
    const vertex=(at,w)=>{
      const n=at===0?joins[i-1]:at===len?joins[i]:null;
      positions.push(x+u*at+(n?n[0]:-v)*w-item.center[0],.012,-(y+v*at+(n?n[1]:u)*w-item.center[1]));
    };
    if (item.stopLine || item.linesOnly || item.ladder) {
      const band=item.stopLine ? half : .11*step;
      for(const shift of item.stopLine ? [0] : [band-half,half-band]){
        const idx=positions.length/3;
        for(const at of [0,len]) for(const w of [shift-band,shift+band])
          vertex(at,w);
        indices.push(idx,idx+1,idx+2,idx+1,idx+3,idx+2);
      }
      if (!item.ladder || item.stopLine) continue;
    }
    for(;distance-reach<len;distance+=step){
      if (distance+reach<=0) continue;
      const idx=positions.length/3;
      for(const [w,offset] of [[-half,-1],[half,-1],[-half,1],[half,1]]) {
        const at=Math.max(0,Math.min(len,distance+offset*reach));
        vertex(at,w);
      }
      indices.push(idx,idx+1,idx+2,idx+1,idx+3,idx+2);
    }
    if (distance-step+reach>len) distance-=step;
    distance-=len;
  }
  const geo=new engine.Geometry();
  geo.setAttribute("position",new engine.Attribute(new Float32Array(positions),3));
  geo.setIndex(indices);
  return geo;
}

// The rendered lane is in metres, forward/left from the vehicle. Test
// nearby footprints in map coordinates, including courtyard holes. Suppress
// a conflicting footprint as a whole, never move it to a made-up position.
export function nearLane(x, y, bearing, scale, observedLeft) {
  const east=Math.sin(bearing)/scale, north=Math.cos(bearing)/scale;
  const points=[];
  for(let f=-12;f<=36;f+=3) {
    // Keep the chase camera and the car clear even without a model path.
    const left=f<=0 ? 0 : observedLeft?.(f);
    if (!Number.isFinite(left)) break;
    points.push([x+east*f-north*left, y+north*f+east*left]);
  }
  return points;
}

export function conflictsWithLane(item, samples, radius) {
  const [cx,cy]=item.center, reach=item.radius+radius;
  for (const [x,y] of samples) {
    if ((x-cx)**2+(y-cy)**2>reach*reach) continue;
    let inside=false;
    for (const ring of item.rings) {
      let [ax,ay]=ring[ring.length-1];
      for (const [bx,by] of ring) {
        const dx=bx-ax, dy=by-ay;
        if ((ay>y)!==(by>y) && x<ax+dx*(y-ay)/dy) inside=!inside;
        const length2=dx*dx+dy*dy;
        if(length2>0) {
          const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/length2));
          if ((x-ax-t*dx)**2+(y-ay-t*dy)**2<radius*radius) return true;
        }
        ax=bx;
        ay=by;
      }
    }
    if (inside) return true;
  }
  return false;
}

// A model edge need not be a physical kerb. Use only a narrow bevel to
// distinguish a reliable boundary; don't invent a broad pavement strip.
export function edgeRelief(std) {
  if (!Number.isFinite(std) || std<0 || std>=.85) return 0;
  const t=Math.min(1,(.85-std)/.50);
  return t*t*(3-2*t);
}

// Smooth the rendered ribbon only. Leave the actual graph, junctions,
// tangent at either end and sharp surveyed corners unchanged.
export function roundedRamp(path,scale,joints=[]){
  if(!(scale>0) || path.length<3 || path.length>256)return path;
  const out=[path[0]];
  for(let i=1;i<path.length-1;i++){
    const a=path[i-1],b=path[i],c=path[i+1];
    const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-b[0],v=c[1]-b[1];
    const l=Math.hypot(x,y),r=Math.hypot(u,v),dot=(x*u+y*v)/(l*r);
    if(!(dot>.72 && dot<.9998 && Math.min(l,r)*scale>1) ||
       joints.some(j=>j.point && Math.hypot(b[0]-j.point[0],b[1]-j.point[1])*scale<6)){
      out.push(b);continue;
    }
    const d=Math.min(.28*l,.28*r,2.7/scale,.8/(scale*Math.sqrt(2-2*dot)));
    const A=[b[0]-x*d/l,b[1]-y*d/l],C=[b[0]+u*d/r,b[1]+v*d/r];
    out.push(A,[(A[0]+2*b[0]+C[0])*.25,(A[1]+2*b[1]+C[1])*.25],C);
  }
  out.push(path.at(-1));
  return out;
}
