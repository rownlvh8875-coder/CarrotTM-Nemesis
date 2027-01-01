// The first picture of anything new makes the phone stop for a moment: the graphics chip
// gets ready only when a thing is really drawn. So everything that can appear later is
// drawn once at size nought, a little per picture, while nothing is going on yet.
const drawable = o => o.isMesh || o.isLine || o.isPoints || o.isSprite;

/** One of each sort of object that is not on screen now. */
export function unseenSorts(scene) {
  const sorts = new Map(), shown = new Set();
  const visit = (object, visible) => {
    visible &&= object.visible;
    if (drawable(object) && object.geometry) for (const material of [].concat(object.material)) {
      if (!material || material.visible === false) continue;
      const key = [material.uuid, object.type, !!object.instanceColor, !!object.receiveShadow,
        Object.keys(object.geometry.attributes).sort().join()].join("|");
      if (visible && !(object.isInstancedMesh && !object.count)) shown.add(key);
      else if (!sorts.has(key)) sorts.set(key, object);
    }
    for (const child of object.children) visit(child, visible);
  };
  visit(scene, true);
  return [...new Set([...sorts].filter(([key]) => !shown.has(key)).map(([, object]) => object))];
}

export class FirstDraw {
  constructor(scene, perPicture = 2) { this.scene = scene; this.perPicture = perPicture; this.waiting = null; this.drawn = []; }
  begin() { this.waiting ??= unseenSorts(this.scene); }
  get done() { return !!this.waiting && !this.waiting.length && !this.drawn.length; }
  /** Before every picture. */
  step() {
    for (const copy of this.drawn) { this.scene.remove(copy); if (copy.isInstancedMesh) copy.dispose(); }
    this.drawn.length = 0;
    if (!this.waiting?.length) return;
    for (const object of this.waiting.splice(0, this.perPicture)) {
      let copy;
      try { copy = object.clone(false); } catch { continue; }
      if (copy.isInstancedMesh) copy.count = 1;
      copy.visible = true;
      copy.frustumCulled = false;
      copy.matrixAutoUpdate = true;
      copy.position.set(0, 0, 0);
      copy.scale.set(0, 0, 0);
      this.scene.add(copy);
      this.drawn.push(copy);
    }
  }
}
