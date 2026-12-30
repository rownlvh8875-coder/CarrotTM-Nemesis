import { co as Geometry, Xa as Attribute, fh as GltfLoader, sh as merge, ka as Box3 } from './three-runtime.js';

// The ego asset is stored exactly as supplied. Work on vertex
// copies, so the driving view, preview and wheel animation never mutate each other.
export const santaFe = Object.freeze({
  id: 'santafe-tm-2021', name: '더 뉴 싼타페 TM (2021)', file: 'santafe-tm-2021.glb',
  length: 4.785, width: 1.9, height: 1.685, wheelbase: 2.765,
});
const slots = new Map([
  ['body','Body'], ['glass','Glass'], ['tire','Tire'], ['rim','Rim'],
  ['chrome','Rim'], ['grille','Trim'], ['light','Headlight'],
  ['tail','Taillight'], ['cladding','Trim'],
]);

// Profile the export's rectangular details along the adjacent sheet metal.
// All coordinates here are metres on the supplied GLB axes.
function seatPart(name, x, y, z) {
  const side=Math.sign(z), w=Math.abs(z);
  if(name==='roof' || name.startsWith('roof_rail_')) {
    const rail=name!=='roof', a=(x+.55)/1.075;
    const top=1.701-.061*a*a-.056*z*z;
    y=top+(rail ? .018+(y-1.735)*1.24 : y-1.707);
    if(rail) y-=.019*Math.pow(Math.abs(a),4);
  } else if(name.startsWith('mirror_')) {
    z=side*(.947+(w-1)*2.65);
    x-=.085; y+=.005;
  } else if(name.startsWith('handle_')) {
    z=side*(.919+(w-.955)*1.47);
    y-=.060;
  } else if(name.startsWith('side_cladding_')) {
    x=(x+.05)*.783; y=.322+(y-.34)*.63;
    z=side*(.887+(w-.945)*3);
  } else if(name.startsWith('drl_')) {
    x=2.378-.097*Math.max(0,(w-.55)/.33)+(x-2.335)*.94;
    y=.889+.043*(w-.36)+(y-.985)*.88;
    z*=.983;
  } else if(name.startsWith('headlamp_')) {
    x=2.377+(x-2.36)*1.21-.019*Math.max(0,(w-.766)/.084);
    y=.745+(y-.80)*1.24;
    z=side*(.724+(w-.68)*.726);
  } else if(name==='grille') {
    y=.741+(y-.78)*.962;
    z*=1-.084*Math.max(0,(.75-y)/.18);
  } else if(name==='grille_chrome_frame') {
    x+=.011; y-=.030;
    z*=.834;
  } else if(name==='front_skid') {
    x+=.024; y+=.021;
    z*=.89;
  } else if(name.startsWith('tail_lamp_')) {
    x=-2.378+(x+2.385)*1.27+.017*Math.max(0,(w-.753)/.102);
    y=.971+.028*(w-.58)+(y-1.02)*.694;
  } else if(name==='tail_light_bar') {
    x+=.004; y=.995+(y-1.10)*.61;
    z*=.80;
  } else if(name==='rear_bumper_trim') {
    y=.485+(y-.48)*.71;
    z*=.96;
  } else if(/^(rim|hub|spoke|tire)_/.test(name)) {
    z+=side*.017;
  }
  return [x,y,z];
}

// Round only the flat fittings from the file. Sampling their original
// extents also lets the rails and lamps follow the vehicle's curvature.
function finishFitting(g,name,radius) {
  g.computeBoundingBox();
  const {min,max}=g.boundingBox, lo=min.toArray(), hi=max.toArray();
  const r=Math.min(radius,...hi.map((value,i)=>(value-lo[i])*.482));
  const vertices=[], indices=[];
  for(let axis=0;axis<3;axis++) for(const sign of [-1,1]){
    const u=(axis+1)%3, v=(axis+2)%3;
    const grid=i=> {
      const a=lo[i], b=hi[i];
      // Extra samples along long fittings, especially the roof.
      const n=(name==='roof'||name.startsWith('roof_rail_')) ? 8 :
        (name.startsWith('tail_lamp_') || name.startsWith('drl_')) ? 5 : 1;
      const steps=b-a>.35 ? n : 1;
      return [a,...Array.from({length:steps+1},(_,j)=>a+r+(b-a-2*r)*j/steps),b];
    };
    const xs=grid(u), ys=grid(v);
    for(let j=0;j<ys.length;j++) for(let i=0;i<xs.length;i++){
      const point=[];
      point[axis]=sign<0 ? lo[axis]:hi[axis];
      point[u]=xs[i]; point[v]=ys[j];
      const base=point.map((x,k)=>Math.min(hi[k]-r,Math.max(lo[k]+r,x)));
      const normal=point.map((x,k)=>x-base[k]), length=Math.hypot(...normal);
      const index=vertices.length/3;
      vertices.push(...point.map((_,k)=>base[k]+normal[k]*r/length));
      if(!i || !j)continue;
      const a=index-xs.length-1, b=a+1,c=index-1;
      if(sign>0) indices.push(a,b,index,a,index,c);
      else indices.push(a,index,b,a,c,index);
    }
  }
  const rounded=new Geometry();
  rounded.setAttribute('position',new Attribute(vertices,3));
  rounded.setIndex(indices);
  g.dispose();
  return rounded;
}
function rounding(name) {
  if(name==='roof')return .018;
  if(name.startsWith('mirror_'))return .048;
  if(name==='grille')return .028;
  if(name.startsWith('tail_lamp_') || name.startsWith('headlamp_'))return .021;
  if(name.startsWith('drl_') || name.startsWith('roof_rail_'))return .015;
  return 0;
}

function alignedPart(node) {
  let geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
  for(const key of Object.keys(geometry.attributes)) {
    if(key!=='position') geometry.deleteAttribute(key);
  }
  const name=node.name;
  const radius=rounding(name);
  if(radius) geometry=finishFitting(geometry,name,radius);
  const p=geometry.attributes.position;
  const indices=geometry.index.array;
  // In this export the hard-edged details and both caps of the lofts
  // are wound inside out. Reverse only those triangles; keep the original
  // tyre, hub and body normals facing out. Split corners on flat details.
  const flat=indices.length===36;
  const shell=node.name==='body_lower' || node.name==='cabin_glass';
  for(let i=0;i<indices.length;i+=3) {
    const a=p.getX(indices[i]);
    if(flat || (shell && a===p.getX(indices[i+1]) && a===p.getX(indices[i+2]))) {
      const j=indices[i+2];
      indices[i+2]=indices[i+1];
      indices[i+1]=j;
    }
  }
  // +X in the GLB is forward. Keep the supplied axle centres exactly
  // 2.765 m apart, fitting only the small bumper overhangs to the spec.
  const half=santaFe.length/2;
  for(let i=0;i<p.count;i++) {
    const [x,y,z]=seatPart(name,p.getX(i),p.getY(i),p.getZ(i));
    const end=x>0?2.415:2.41;
    const forward=Math.abs(x)<2 ? x : Math.sign(x)*(2+(Math.abs(x)-2)*(half-2)/(end-2));
    p.setXYZ(i,z,y,half-forward);
  }
  if(flat) {
    const planes=geometry.toNonIndexed();
    geometry.dispose();
    geometry=planes;
    geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The optional mobile exterior already uses the drive view's axes and
// bumper origin. Its wheel pivots are explicit and must not be refitted.
function exteriorTemplate(scene) {
  const parts=[], wheelParts=[], brakes=[], sites=[], preview=[], box=new Box3();
  const corners=['FL','FR','RL','RR'];
  let triangles=0;
  scene.updateMatrixWorld(true);
  for(const node of scene.children) {
    const {mount,slot:name}=node.userData;
    const geometry=node.geometry;
    if(!name || !geometry?.index || !geometry.attributes.normal)
      throw Error('Incomplete mobile exterior');
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
    triangles+=geometry.index.count/3;
    preview.push({name,geometry,matrix:node.matrixWorld.clone()});
    if(!mount) {
      parts.push({name,geometry});
      continue;
    }
    const index=corners.indexOf(mount.slice(-2));
    if(index<0) throw Error('Unknown wheel position');
    const {x,y,z}=node.position;
    if(mount.startsWith('Brake_')) {
      brakes[index]={name,geometry,x,y,z};
    } else if(mount.startsWith('Wheel_')) {
      if(index===0) wheelParts.push({name,geometry});
      if(name==='Tire') sites[index]={x,y,z,r:y,side:Math.sign(x)};
    }
  }
  for(const i of [0,1,2,3]) {
    const s=sites[i], brake=brakes[i];
    if(!s || !brake || s.side!==(i%2?1:-1) || s.r<.35 || s.r>.40 ||
       Math.hypot(s.x-brake.x,s.y-brake.y,s.z-brake.z)>.001)
      throw Error('Invalid wheel pivot');
  }
  if(Math.abs(box.min.y)>.003 || Math.abs(box.min.z)>.003 ||
     Math.abs(box.max.z-santaFe.length)>.003 ||
     Math.abs(sites[2].z-sites[0].z-santaFe.wheelbase)>.001 ||
     !['Body','Glass','Headlight','Taillight'].every(n=>parts.some(p=>p.name===n)))
    throw Error('Invalid mobile exterior');
  return {...santaFe,box,triangles,parts,preview,
    rig:{sites,bodyParts:parts,wheelParts,brakes}};
}

export function santaFeTemplate(scene) {
  if(scene.userData.tmExterior===1) return exteriorTemplate(scene);
  const groups=new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(node=>{
    if(!node.isMesh) return;
    const key=node.name==='grille' ? 'Grille' : slots.get(node.material.name);
    if(!key || !node.geometry.index) throw Error('Unknown Santa Fe part '+node.name);
    if(!groups.has(key)) groups.set(key,[]);
    const geometry=alignedPart(node);
    groups.get(key).push(geometry);
    if(node.name.startsWith('rim_')) {
      // Use the original rim as a recessed dark backing for the five
      // supplied spokes, which otherwise merge into a solid silver disc.
      const inset=geometry.clone(), p=inset.attributes.position;
      geometry.computeBoundingBox();
      const center=(geometry.boundingBox.min.z+geometry.boundingBox.max.z)/2;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i);
        p.setXYZ(i,x+Math.sign(x)*.002,.365+(p.getY(i)-.365)*.87,center+(p.getZ(i)-center)*.87);
      }
      groups.get('Trim').push(inset);
    }
  });
  const parts=[];
  let triangles=0;
  for (const name of new Set([...slots.values(),'Grille'])) {
    const shapes=groups.get(name);
    if(!shapes?.length) throw Error('Santa Fe missing '+name);
    const geometry=merge(shapes,false);
    if(!geometry) throw Error('Invalid Santa Fe part '+name);
    for(const shape of shapes)shape.dispose();
    triangles+=geometry.index.count/3;
    parts.push({name,geometry});
  }
  // Ego coordinates use the front bumper as the origin. Do not apply this
  // transform to traffic, which uses a separate rear-bumper origin.
  const box=new Box3();
  for(const {geometry} of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
  }
  if(Math.abs(box.min.y)>.005 || Math.abs(box.min.z)>.005 ||
     Math.abs(box.max.z-santaFe.length)>.005) throw Error('Invalid Santa Fe dimensions');
  return {...santaFe,box,triangles,parts};
}

let pending;
export function loadSantaFe() {
  return pending ??= new GltfLoader().loadAsync('./models/'+santaFe.file)
    .then(gltf=>santaFeTemplate(gltf.scene))
    .catch(error=>{ pending=undefined; throw error; });
}
