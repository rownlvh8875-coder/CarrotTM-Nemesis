// Two pieces of the drive scene: hills on the horizon and arrows on the driving path.
// The hills are a backdrop, like the sky. The arrows only follow a path the car reported.
import { $o as Mesh, co as Geometry, Xa as Attribute, Vo as Basic, J as Color } from "./three-runtime.js";
import { hillHeight, chevrons, chevronSpots } from "./fsd-look.mjs";

const steps = 160, radius = 370;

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
      colour.setXYZ(i, c.r, c.g, c.b);
    }
    colour.needsUpdate = true;
  }

  /** The horizon turns with the car. */
  turn(radians) { this.mesh.rotation.y -= radians; }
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
  update(centre, end, level, dt) {
    this.mesh.visible = !!centre && level > .01 && end > 4;
    if (!this.mesh.visible) return;
    this.phase = (this.phase + dt * chevrons.speed) % chevrons.every;
    const { length, half, thick } = chevrons;
    chevronSpots(this.phase, end).forEach(({ x, alpha }, i) => {
      [[0, half], [length, 0], [0, -half], [-thick, half], [length - thick, 0], [-thick, -half]].forEach(([ahead, side], k) => {
        const p = this.place(x + ahead, centre(x + ahead) + side, .035, this.point);
        this.at.setXYZ(i * 6 + k, p.x, p.y, p.z);
        this.colour.setW(i * 6 + k, alpha * level);
      });
    });
    this.at.needsUpdate = this.colour.needsUpdate = true;
  }
}
