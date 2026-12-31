// Plain figures for people and riders. No faces, clothes or other detail that
// nobody measured.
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
function build(parts) {
  const position = [], index = [];
  for (const part of parts) {
    const base = position.length/3;
    for (const v of part.position) position.push(v);
    for (const v of part.index) index.push(v+base);
  }
  const geometry = new Geometry();
  geometry.setAttribute("position", new Attribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
const ball = r => Array.from({length:9}, (_, i) => [Math.sin(i/8*Math.PI)*r, -Math.cos(i/8*Math.PI)*r]);
const body = [[0,.02],[.10,.03],[.12,.12],[.15,.5],[.185,.88],[.2,1.02],[.22,1.24],[.205,1.36],[.13,1.45],[.06,1.49],[0,1.5]];
const torso = [[0,0],[.15,.03],[.18,.2],[.2,.42],[.17,.54],[.06,.62],[0,.63]];
const leg = [[0,0],[.06,.02],[.08,.3],[.09,.55],[0,.6]];
const tyre = [[.27,-.03],[.34,-.035],[.36,0],[.34,.035],[.27,.03],[.25,0],[.27,-.03]];
const bar = (length, r) => [[0,-length/2],[r,-length/2],[r,length/2],[0,length/2]];

// Forward is -z, as everywhere in the scene.
const shapes = {
  person: () => build([turned(body, [0,0,0], {flat:.72}), turned(ball(.125), [0,1.62,0])]),
  bike: () => build([
    turned(tyre, [0,.36,-.52], {side:true}), turned(tyre, [0,.36,.52], {side:true}),
    turned(bar(.5,.02), [0,1.0,-.42], {side:true, steps:8}),
    turned([[0,0],[.07,.02],[.09,.2],[.06,.36],[0,.38]], [0,.5,.1], {flat:2.6}),
    turned(leg, [-.13,.34,.02], {lean:.12}), turned(leg, [.13,.34,.02], {lean:.12}),
    turned(torso, [0,.88,.16], {flat:.75, lean:.32}), turned(ball(.125), [0,1.63,-.1]),
  ]),
};

export class RoadUserFigures {
  constructor(scene, colour) {
    this.scene = scene;
    this.colour = new Colour(colour);
    this.geometry = {};
    this.pool = [];
    this.shadow = null;
  }
  setColour(colour) {
    this.colour.set(colour);
    for (const {figure} of this.pool) figure.material.color.copy(this.colour);
  }
  add() {
    this.shadow ??= build([turned([[.34,.035],[0,.035]], [0,0,0])]);
    const figure = new Mesh(this.geometry.person ??= shapes.person(),
      new Standard({color: this.colour, roughness: .85, metalness: 0, transparent: true}));
    const shadow = new Mesh(this.shadow, new Basic({color: 0, transparent: true, depthWrite: false}));
    figure.visible = shadow.visible = false;
    this.scene.add(figure, shadow);
    this.pool.push({figure, shadow});
  }
  /** place(xf, yl, target) puts a point of the road into the scene. */
  update(users, level, place) {
    while (this.pool.length < Math.min(12, users.length)) this.add();
    this.pool.forEach(({figure, shadow}, i) => {
      const user = users[i], opacity = user ? user.opacity*level : 0;
      figure.visible = shadow.visible = opacity > .02;
      if (!figure.visible) return;
      figure.geometry = this.geometry[user.kind] ??= shapes[user.kind]();
      place(user.xf, user.yl, figure.position);
      shadow.position.copy(figure.position);
      shadow.scale.set(1, 1, user.kind === "bike" ? 2.4 : 1);
      figure.material.opacity = opacity;
      shadow.material.opacity = opacity*.3;
    });
  }
}
