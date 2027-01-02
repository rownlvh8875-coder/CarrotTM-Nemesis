// Two pieces of the drive scene: hills on the horizon and arrows on the driving path.
// The hills are a backdrop, like the sky. The arrows only follow a path the car reported.
import { $o as Mesh, co as Geometry, Xa as Attribute, Vo as Basic, J as Color } from "./three-runtime.js";
import { hillHeight, chevrons, chevronSpots } from "./fsd-look.mjs";

const steps = 240, radius = 370;

/** The colour the ground fades to far away. */
export const farHaze = look => new Color(look.sky).lerp(new Color(look.ground), .3);

export class Hills {
  constructor(scene, theme) {
    const at = [], index = [];
    for (let i = 0; i <= steps; i++) {
      const angle = i / steps * Math.PI * 2, x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
      // The foot has the colour of the haze, so the far edge of the ground does not show.
      at.push(x, -2, z, x, 9, z, x, hillHeight(angle) * 1.25, z);
      if (i < steps) for (const v of [3 * i, 3 * i + 1]) index.push(v, v + 3, v + 1, v + 1, v + 3, v + 4);
    }
    // A lower, greener range in front of the blue one.
    for (let i = 0; i <= steps; i++) {
      const angle = i / steps * Math.PI * 2, x = Math.sin(angle) * radius * .92, z = Math.cos(angle) * radius * .92, v = 3 * (steps + 1 + i);
      at.push(x, -2, z, x, 5, z, x, 4 + hillHeight(angle * 2 + 1.3) * .5, z);
      if (i < steps) for (const k of [v, v + 1]) index.push(k, k + 3, k + 1, k + 1, k + 3, k + 4);
    }
    const shape = new Geometry();
    shape.setAttribute("position", new Attribute(new Float32Array(at), 3));
    shape.setAttribute("color", new Attribute(new Float32Array(at.length), 3));
    shape.setIndex(index);
    this.mesh = new Mesh(shape, new Basic({ vertexColors: true, side: 2, fog: false, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -19;
    this.mesh.name = "hills";
    scene.add(this.mesh);
    this.setTheme(theme);
  }

  setTheme(theme) {
    const colour = this.mesh.geometry.attributes.color, top = new Color(theme.hill);
    const near = new Color(theme.hill).lerp(new Color(theme.ground), .55), haze = farHaze(theme), foot = haze.clone().lerp(near, .3);
    for (let i = 0; i < colour.count; i++) {
      const front = i >= colour.count / 2, c = i % 3 === 2 ? front ? near : top : front && i % 3 === 1 ? foot : haze;
      const angle=(Math.floor(i/3)%(steps+1))/steps*2*Math.PI;
      const light = i%3===2 ? ridgeLight(angle,front) : 1;
      colour.setXYZ(i, c.r*light, c.g*light, c.b*(.8+.2*light));
    }
    colour.needsUpdate = true;
  }

  /** The horizon turns with the car. */
  turn(radians) { this.mesh.rotation.y -= radians; }
}

// Use the local Frenet basis, not the screen axes. Keep every visible
// tip within the measured ribbon, even at a short intersection approach.
export function arrowBasis(centre,x,end){
  const lo=Math.max(0,x-.65),hi=Math.min(end,x+.65);
  if(!(hi>lo && x<=end-1.2))return null;
  const y=centre(x), dy=centre(hi)-centre(lo),dx=hi-lo;
  if(!Number.isFinite(y+dy) || Math.abs(dy)>dx*4)return null;
  const length=Math.hypot(dx,dy);
  return {y,c:dx/length,s:dy/length};
}
export class PathArrows {
  /** place(x, y, z, target): road coordinates to the scene. */
  constructor(scene, place, make) {
    this.place = place;
    this.point = make();
    const n = chevrons.count, index = [];
    for (let i = 0; i < n; i++) {
      const v = i * 6;
      index.push(v, v + 1, v + 4, v, v + 4, v + 3, v + 1, v + 2, v + 5, v + 1, v + 5, v + 4);
    }
    const shape = new Geometry();
    this.at = new Attribute(new Float32Array(n * 18), 3);
    this.colour = new Attribute(new Float32Array(n * 24).fill(1), 4);
    shape.setAttribute("position", this.at);
    shape.setAttribute("color", this.colour);
    shape.setIndex(index);
    this.material = new Basic({ vertexColors: true, transparent: true, depthWrite: false, side: 2, forceSinglePass: true });
    this.mesh = new Mesh(shape, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = "path-arrows";
    scene.add(this.mesh);
    this.phase = 0;
  }

  /** centre(x): lateral position of the path; end: where it stops; level: 0 hides the arrows. */
  update(centre, end, level, dt, turn=0) {
    this.mesh.visible = !!centre && level > .01 && end > 4;
    if (!this.mesh.visible) return;
    this.phase = (this.phase + dt * chevrons.speed) % chevrons.every;
    const { length, half, thick } = chevrons;
    const spacing=1-.49*Math.min(1,Math.abs(turn));
    chevronSpots(this.phase, end/spacing).forEach(({ x, alpha }, i) => {
      x*=spacing;
      const basis=alpha>0 && arrowBasis(centre,x,end);
      if(!basis){
        for(let k=0;k<6;k++)this.colour.setW(i*6+k,0);
        return;
      }
      const {y,c,s}=basis;
      alpha*=Math.min(1,(end-x-1.2)/1.6,Math.max(0,x-.65));
      [[0, half], [length, 0], [0, -half], [-thick, half], [length - thick, 0], [-thick, -half]].forEach(([ahead, side], k) => {
        const p = this.place(x+c*ahead-s*side, y+s*ahead+c*side, .035, this.point);
        this.at.setXYZ(i * 6 + k, p.x, p.y, p.z);
        this.colour.setW(i * 6 + k, alpha * level);
      });
    });
    this.at.needsUpdate = this.colour.needsUpdate = true;
  }
}


// A diagram at the mapped split, not a reconstruction of a surveyed gantry.
export function exitBoard(state) {
  if (!state || state.unsure || state.level!==0) return null;
  let best=null;
  for(const e of state.events){
    if(e.type!=="exit" || !e.major || !e.point || e.distance<12 || e.distance>126) continue;
    if(best && Math.abs(best.distance-e.distance)<8) return null;
    if(!best || e.distance<best.distance) best=e;
  }
  // A nearby mapped sign should not disappear behind a distant exit board.
  let near=null;
  for (const e of state.events) if(e.type==="panel" && e.distance>=18 && e.distance<=98 &&
    (!near || e.distance<near.distance)) near=e;
  if(!best?.destination || (near && near.distance+28<best.distance)) {
    return near ? {point:near.point,dir:1,name:near.panel.text,kind:near.panel.kind,ref:""} : null;
  }
  const reference=best.refText?.split(";")[0]?.trim();
  return {point:best.point,dir:best.side==="왼쪽"?-1:1,
    name:compactDestination(best.destination),
    ref:reference && reference.length<=8 ? reference : "",
    fast:/^(motorway|trunk)/.test(state.way.kind)};
}

export function supportOutside(x,center,dir,width){
  return x*dir>5.2 && Number.isFinite(width) && width>0 && (x-center)*dir>width*.5+.45;
}

export class DirectionBoard {
  constructor(scene,{Plane,Mesh,Basic,Texture}){
    const canvas=document.createElement("canvas");
    canvas.width=512;canvas.height=160;
    this.ctx=canvas.getContext("2d");
    this.map=new Texture(canvas);
    this.map.colorSpace="srgb";
    this.mesh=new Mesh(new Plane(6.8,2.125),new Basic({map:this.map,transparent:true,depthWrite:false,toneMapped:false}));
    this.mesh.visible=false;
    this.post=new Mesh(new Plane(.16,1),new Basic({color:0x667582,transparent:true,depthWrite:false}));
    this.post.visible=false;
    scene.add(this.mesh,this.post);
  }
  paint({name,dir,fast,ref,kind},theme){
    const key=[name,dir,fast,ref,theme,kind].join("/");
    if(key===this.last)return;
    this.last=key;
    const c=this.ctx;
    c.clearRect(0,0,512,160);
    this.mesh.scale.set(1,1,1);
    if(kind){
      c.textAlign="center";c.textBaseline="middle";
      if(kind==="speed"){
        c.fillStyle="#fff";c.strokeStyle="#c32726";c.lineWidth=14;
        c.beginPath();c.arc(256,80,71,0,Math.PI*2);c.fill();c.stroke();
        c.fillStyle="#14191d";c.font="bold 76px sans-serif";c.fillText(name,256,84,112);
      }else{
        c.fillStyle="#ffcd45";c.fillRect(74,12,364,136);
        c.strokeStyle="#252319";c.lineWidth=6;c.strokeRect(82,20,348,120);
        c.font="bold 56px sans-serif";c.fillStyle="#151612";c.fillText(name,256,81,308);
      }
      this.map.needsUpdate=true;
      this.mesh.material.color.setScalar(theme==="dark"?.7:1);
      return;
    }
    c.fillStyle=fast?"#006348":"#185696";
    c.fillRect(0,0,512,160);
    c.strokeStyle=c.fillStyle="#fff";
    c.lineWidth=4;c.strokeRect(7,7,498,146);
    const x=dir>0?437:75;
    c.textAlign="center";c.textBaseline="middle";
    c.font="bold "+(name.length>6 ? 51 : 71)+"px sans-serif";c.fillText(name,256-dir*51,64,348);
    c.font="bold 32px sans-serif";c.fillText((ref?ref+"   ":"")+"진출",256-dir*51,121,345);
    c.fillStyle="rgba(255,255,255,.6)";
    c.fillRect(dir>0?368:142,27,2,106);
    c.lineWidth=12;c.lineJoin="round";c.lineCap="round";
    c.beginPath();c.moveTo(x-dir*25,116);c.lineTo(x+dir*26,44);c.lineTo(x-dir*18,49);
    c.moveTo(x+dir*26,44);c.lineTo(x+dir*30,86);c.stroke();
    this.map.needsUpdate=true;
    this.mesh.material.color.setScalar(theme==="dark"?.68:1);
  }
  update(state,pose,origin,theme){
    this.post.visible=this.mesh.visible=false;
    if(!pose||!origin||!state)return;
    if(this.lastState!==state){
      this.lastState=state;
      this.board=exitBoard(state);
    }
    const b=this.board;
    if(!b)return;
    const dx=(b.point[0]+origin[0]-pose.x)*pose.scale,dy=(b.point[1]+origin[1]-pose.y)*pose.scale;
    const s=Math.sin(pose.course), c=Math.cos(pose.course),forward=dx*s+dy*c,side=dx*c-dy*s;
    if(!(forward>17 && forward<116 && Math.abs(side)<forward*.55))return;
    this.paint(b,theme);
    this.mesh.position.set(side+b.dir*(b.kind?Math.max(5,state.way.width/2+1.4):3.5),b.kind?3.2:6.9,-forward);
    this.mesh.material.opacity=Math.min(1,(forward-17)/11,(116-forward)/28);
    const size=b.kind?1.03:1.34;
    this.mesh.scale.set(size,size,1);
    const poleX=this.mesh.position.x+(b.kind?0:4.13*b.dir);
    const height=this.mesh.position.y-.95*size;
    this.post.position.set(poleX,height/2,-forward-.1);
    this.post.scale.y=height;
    this.post.material.opacity=this.mesh.material.opacity;
    this.post.visible=supportOutside(poleX,side,b.dir,state.way.width);
    this.mesh.visible=true;
  }
}

// Tone variation only: keep measured paint edges, alpha and lane confidence intact.
export function markingWear(shader, flow, amplitude, grid, lamp={value:0}, wet={value:0}) {
  Object.assign(shader.uniforms,{paintLamp:lamp, paintWet:wet, paintFlow:flow, paintAmp:amplitude, paintGrid:{value:grid}});
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec2 stripeXY; varying float vUvPaint;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nstripeXY=-position.zx; vUvPaint=(gl_VertexID%2==0)?-1.:1.;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec2 stripeXY; varying float vUvPaint; uniform float paintLamp, paintWet; uniform sampler2D paintGrid; uniform vec4 paintFlow; uniform vec3 paintAmp;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      vec2 cell=vec2(stripeXY.x/12.+paintFlow.z,stripeXY.y*.08);
      float mottled=texture2D(paintGrid,cell).r;
      float clarity=1.-smoothstep(.025,.22,fwidth(stripeXY.x));
      // Small glass beads return light in the headlamp footprint. Preserve
      // the measured stripe extent, confidence and colour ratios.
      float d=stripeXY.x, width=2.6+.16*max(0.,d);
      float beam=smoothstep(0.,9.,d)*(1.-smoothstep(18.,58.,d))
        *(1.-smoothstep(width*.45,width*1.5,abs(stripeXY.y)));
      float worn=min(.16,paintAmp.x*1.55)*clarity*mottled;
      // Retain a continuous centre even when the stripe edges are worn.
      float paintEdge=abs(vUvPaint);
      worn*=.64+.53*smoothstep(.38,.98,paintEdge);
      float beads=paintLamp*beam*(.17-.07*paintWet)*(1.-worn);
      diffuseColor.rgb *= (1.-worn)*(1.+beads);
    `);
}

export function compactDestination(raw){
  const name=raw.split(";")[0].trim();
  return name.length<=8 ? name : name.slice(0,5)+"…"+name.slice(-2);
}

// Broad facets only, sampled when the theme changes. The wrap at north
// must be seamless for a complete orbit around the car.
export function ridgeLight(angle,front){
  const a=front?angle*2+1.3:angle;
  const gradient=hillHeight(a+.042)-hillHeight(a-.042);
  return 1+(front ? .13:.085)*Math.tanh(.23*gradient);
}
