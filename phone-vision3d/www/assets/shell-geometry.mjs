// Metres along the body start at the rear bumper. Each row in a section
// specifies height, half-beam, rear and nose stations and the corner radii.
// Shared vertices smooth the quarter panels. Hard seams separate the hood,
// bumpers and glazing. The resulting parts are instanced by material.
import {co as Geometry, Xa as Attribute, ic as Box} from "./three-runtime.js";

export function shellBuilder() {
  const parts=new Map();
  function group(name){
    if(!parts.has(name)) parts.set(name,{positions:[],indices:[]});
    return parts.get(name);
  }
  function patch(name,points,indices) {
    const g=group(name), start=g.positions.length/3;
    for(const [x,y,z] of points) g.positions.push(x,y,-z);
    for(const i of indices) g.indices.push(start+i);
  }
  function solid(name,shape,x,y,z) {
    shape.translate(x,y,-z);
    const g=group(name), start=g.positions.length/3;
    g.positions.push(...shape.attributes.position.array);
    for(const i of shape.index.array)g.indices.push(start+i);
    shape.dispose();
  }
  function block(name,x,y,z,w,t,d,roll=0) {
    solid(name,new Box(w,t,d).rotateX(roll),x,y,z);
  }
  function ring(y,w,back,front,a,b,at=0) {
    const pts=[];
    for(const [cx,cz,r,angle] of [[w-a,back+a,a,0],[w-b,front-b,b,1],[-w+b,front-b,b,2],[-w+a,back+a,a,3]]) {
      for(let k=0;k<=5;k++){
        const t=(angle+k/5)*Math.PI/2;
        pts.push([cx+Math.sin(t)*r+at,y,cz-Math.cos(t)*r]);
      }
    }
    return pts;
  }
  function skin(name,rows,cap=true,at=0) {
    const points=rows.flatMap(row=>ring(...row,at)), n=points.length/rows.length, idx=[];
    for(let row=1;row<rows.length;row++)for(let k=0;k<n;k++){
      const a=(row-1)*n+k,b=(row-1)*n+(k+1)%n;
      idx.push(a,b,b+n,a,b+n,a+n);
    }
    patch(name,points,idx);
    if(cap) {
      const top=points.slice(-n), faces=[];
      for(let i=1;i<n-1;i++) faces.push(0,i,i+1);
      patch(name,top,faces);
    }
  }
  function finish() {
    const meshes=[];
    for(const [name,{positions,indices}] of parts){
      const geometry=new Geometry();
      geometry.setAttribute("position",new Attribute(positions,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      meshes.push({name,geometry});
    }
    return meshes;
  }
  return {patch,solid,block,skin,ring,finish};
}
