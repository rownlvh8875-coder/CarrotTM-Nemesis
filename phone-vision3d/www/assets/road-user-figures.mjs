// Plain figures for people and riders. No faces, clothes or other detail that
// nobody measured: arms and legs only say "a person", steps only that they move.
import { co as Geometry, Xa as Attribute, Pl as Standard, Vo as Basic, $o as Mesh, J as Colour } from "./three-runtime.js";

/** Turns a [radius, height] outline around an axis through `at`. */
function turned(outline, at, {flat = 1, lean = 0, side = false, steps = 18} = {}) {
  const position = [], index = [];
  outline.forEach(([r, y]) => {
    for (let k = 0; k <= steps; k++) {
      const a = k/steps*Math.PI*2, x = Math.cos(a)*r, z = Math.sin(a)*r*flat;
      // Lying down: a wheel turns around the axis across the road.
      const p = side ? [y, x, z] : [x, y*Math.cos(lean)+z*Math.sin(lean), z*Math.cos(lean)-y*Math.sin(lean)];
      position.push(p[0]+at[0], p[1]+at[1], p[2]+at[2]);
    }
  });
  for (let j = 0; j+1 < outline.length; j++) for (let k = 0; k < steps; k++) {
    const a = j*(steps+1)+k, b = a+steps+1;
    index.push(...(side ? [a, a+1, b, b, a+1, b+1] : [a, b, a+1, b, b+1, a+1]));
  }
  return {position, index};
}
function build(parts, gradient = true) {
  const position = [], index = [];
  for (const part of parts) {
    const base = position.length/3;
    for (const v of part.position) position.push(v);
    for (const v of part.index) index.push(v+base);
  }
  const geometry = new Geometry();
  geometry.setAttribute("position", new Attribute(new Float32Array(position), 3));
  // Fixed height contrast keeps the silhouette readable across both
  // asphalt and bright zebra stripes. Shared poses need no per-frame work.
  if (gradient) {
    const tint = new Float32Array(position.length);
    for (let i=0;i<position.length;i+=3) {
      const y=position[i+1];
      const shade=0.05+0.95*Math.max(0,Math.min(1,(y-.72)/.62));
      tint.fill(shade,i,i+3);
    }
    geometry.setAttribute("color", new Attribute(tint,3));
  }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
const ball = r => Array.from({length:9}, (_, i) => [Math.sin(i/8*Math.PI)*r, -Math.cos(i/8*Math.PI)*r]);
const tyre = [[.27,-.03],[.34,-.035],[.36,0],[.34,.035],[.27,.03],[.25,0],[.27,-.03]];

/** A rounded limb from one joint to the next. */
function limb(a, b, r, tip = r, steps = 8) {
  const d = b.map((v, i) => v-a[i]), length = Math.hypot(...d), axis = d.map(v => v/length);
  const side = Math.abs(axis[0]) < .9 ? [1,0,0] : [0,0,1];
  const cross = (p, q) => [p[1]*q[2]-p[2]*q[1], p[2]*q[0]-p[0]*q[2], p[0]*q[1]-p[1]*q[0]];
  const u = cross(axis, side), l = Math.hypot(...u), p = u.map(v => v/l), q = cross(axis, p);
  const rings = [[-r*.8,0],[-r*.45,r*.8],[0,r],[length,tip],[length+tip*.45,tip*.8],[length+tip*.8,0]];
  const position = [], index = [];
  rings.forEach(([at, radius]) => {
    for (let k = 0; k <= steps; k++) {
      const w = k/steps*Math.PI*2, x = Math.cos(w)*radius, y = Math.sin(w)*radius;
      for (let i = 0; i < 3; i++) position.push(a[i]+axis[i]*at+p[i]*x+q[i]*y);
    }
  });
  for (let j = 0; j+1 < rings.length; j++) for (let k = 0; k < steps; k++) {
    const m = j*(steps+1)+k, n = m+steps+1;
    index.push(m, m+1, n, n, m+1, n+1);
  }
  return {position, index};
}
const trunk = [[0,.86],[.13,.87],[.165,.93],[.155,1.05],[.17,1.2],[.2,1.34],[.185,1.42],[.1,1.475],[.055,1.5],[.05,1.56],[0,1.57]];

/** Joints of a step: `swing` from -1 to 1, forward is -z. */
export function stride(swing, bend, side) {
  const reach = .30*swing, lift = .16*bend, hip = [side*.09, .88, 0];
  const knee = [side*.095, .48+lift*.35, -reach*.55-lift*.55], foot = [side*.095, .09+lift, -reach+lift*.5];
  const shoulder = [side*.215, 1.37, 0];
  const elbow = [side*.255, 1.09, reach*.38+.02], hand = [side*.245, .86+.05*Math.abs(swing), reach*.85-.05];
  return {hip, knee, foot, toe: [foot[0]*1.08, foot[1]-.035, foot[2]-.15], shoulder, elbow, hand};
}
function person(phase) {
  const parts = [turned(trunk, [0,0,0], {flat:.62}), turned(ball(.115), [0,1.665,-.01])];
  for (const side of [-1, 1]) {
    // null stands still. While walking the legs are half a step apart.
    const w = phase === null ? 0 : phase*Math.PI*2+(side > 0 ? Math.PI : 0);
    const j = stride(phase === null ? 0 : Math.sin(w), phase === null ? 0 : Math.max(0, Math.cos(w)), side);
    parts.push(limb(j.hip, j.knee, .085, .06), limb(j.knee, j.foot, .058, .042), limb(j.foot, j.toe, .045, .035, 6),
      limb(j.shoulder, j.elbow, .052, .042), limb(j.elbow, j.hand, .04, .034));
  }
  return build(parts);
}
function bike(powered=false) {
  const parts = [turned(tyre, [0,.36,-.52], {side:true}), turned(tyre, [0,.36,.52], {side:true})];
  const seat = [0,.86,.2], crank = [0,.34,.04], head = [0,.86,-.38];
  for (const [p, q, r] of [[seat,crank,.02],[crank,head,.024],[seat,head,.02],[seat,[0,.36,.52],.014],[crank,[0,.36,.52],.014],
    [[0,1.02,-.36],[0,.36,-.52],.018],[[-.25,1.03,-.4],[.25,1.03,-.4],.016]]) parts.push(limb(p, q, r, r, 6));
  if(powered) parts.push(limb([0,.76,.57],[0,.76,-.22],.13,.21),
    limb([0,.44,.05],[0,.72,-.28],.16,.2),turned(ball(.155),[0,1.63,-.13]));
  // Leaning to the handlebar, one foot up and one down.
  parts.push(limb([0,.97,.2], [0,1.36,-.02], .15, .165, 10), turned(ball(.12), [0,1.63,-.13]), limb([0,1.4,-.05], [0,1.55,-.11], .05, .05, 6));
  for (const side of [-1, 1]) {
    const foot = [side*.11, side > 0 ? .24 : .46, side > 0 ? .02 : -.06], knee = [side*.13, side > 0 ? .62 : .78, side > 0 ? -.14 : -.24];
    parts.push(limb([side*.09,.92,.17], knee, .08, .058), limb(knee, foot, .055, .042),
      limb([side*.18,1.36,-.03], [side*.25,1.17,-.2], .05, .04), limb([side*.25,1.17,-.2], [side*.23,1.05,-.38], .038, .032));
  }
  return build(parts);
}

const poses = 16;
/** Steps follow the distance walked, so no foot slides over the ground. */
export function walkPose(metres) {
  return Math.floor((((metres/1.25) % 1)+1) % 1*poses);
}

export class RoadUserFigures {
  constructor(scene, colour) {
    this.scene = scene;
    this.colour = new Colour(colour);
    this.geometry = {};
    this.pool = [];
    this.shadow = null;
    this.walked = new Map();
  }
  setColour(colour) {
    this.colour.set(colour);
    for (const {figure} of this.pool) figure.material.color.copy(this.colour);
  }
  /** Every pose is built once and shared by all figures. */
  shape(kind, pose) {
    return this.geometry[kind+(pose ?? "")] ??= kind === "motor" ? bike(true) : kind === "bike" ? bike() : person(pose === null ? null : pose/poses);
  }
  add() {
    this.shadow ??= build([turned([[.34,.035],[0,.035]], [0,0,0])], false);
    const figure = new Mesh(this.shape("person", null),
      new Standard({color: this.colour, vertexColors: true, roughness: .85, metalness: 0, transparent: true}));
    const shadow = new Mesh(this.shadow, new Basic({color: 0, transparent: true, depthWrite: false}));
    figure.visible = shadow.visible = false;
    this.scene.add(figure, shadow);
    this.pool.push({figure, shadow});
  }
  /** place(xf, yl, target) puts a point of the road into the scene. */
  update(users, level, place, dt = 0) {
    while (this.pool.length < Math.min(12, users.length)) this.add();
    if (this.walked.size > 60) this.walked.clear();
    this.pool.forEach(({figure, shadow}, i) => {
      const user = users[i], opacity = user ? user.opacity*level : 0;
      figure.visible = shadow.visible = opacity > .02;
      if (!figure.visible) return;
      // Only someone seen moving walks, and only the way they were seen to move.
      const along = user.along || 0, side = user.side || 0, speed = Math.hypot(along, side);
      const walks = user.kind === "person" && walking(speed,figure.userData.id === user.id && figure.userData.walks);
      const gone = (this.walked.get(user.id) ?? user.id*.37)+(walks ? Math.min(speed, 3)*Math.min(.1,dt) : 0);
      this.walked.set(user.id, gone);
      figure.geometry = this.shape(user.motor ? 'motor' : user.kind, walks ? walkPose(gone) : null);
      const heading = walks || user.kind === "bike" && speed > .8 ? Math.atan2(side, along) : figure.userData.id === user.id ? figure.userData.heading : 0;
      const turn = figure.userData.id === user.id ? Math.atan2(Math.sin(heading-figure.rotation.y), Math.cos(heading-figure.rotation.y))*(1-Math.exp(-Math.min(dt,.1)*6)) : heading-figure.rotation.y;
      figure.rotation.y += turn;
      shadow.rotation.y = figure.rotation.y;
      Object.assign(figure.userData, {id: user.id, heading, walks});
      place(user.xf, user.yl, figure.position);
      shadow.position.copy(figure.position);
      shadow.scale.set(1, 1, user.kind === "bike" ? 2.4 : 1);
      figure.material.opacity = opacity;
      shadow.material.opacity = opacity*.3;
    });
  }
}

// A small gap between start and stop prevents alternating poses at low speed.
export function walking(speed, previouslyWalking){
  return Number.isFinite(speed) && speed > (previouslyWalking ? .38 : .55);
}
