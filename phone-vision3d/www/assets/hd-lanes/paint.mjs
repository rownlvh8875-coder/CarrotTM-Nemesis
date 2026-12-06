const paintColours = [0, 0xffca31, 0xfafafa, 0x347de9];
const points = 15, maxStrokes = 8;
export function strokes(type, reversed) {
  const paired = Math.floor(type / 10) % 10 === 2;
  const pattern = type % 10;
  return (paired ? [0.13, -0.13] : [0]).map(offset => {
    const leftOfFeature = (offset >= 0) !== reversed;
    return { colour: paintColours[Math.floor(type / 100)], offset,
      dashed: pattern === 2 || (pattern === 3 && leftOfFeature) || (pattern === 4 && !leftOfFeature) };
  });
}

// One dynamic mesh for all B2 strokes. Cut the camera paint per fragment only
// on that lane's fitted interval, retaining native continuation at both ends.
export class HdPaint {
  constructor(engine, scene, road, halfWidth) {
    this.engine = engine;
    this.scene = scene;
    this.road = road;
    this.halfWidth = halfWidth;
    this.clips = new Float32Array(8);
    this.travel = { value: 0 };
  }
  initialize() {
    const { Mesh, Geometry, Attribute, Material, Color } = this.engine;
    const vertices = maxStrokes * points * 2;
    this.pos = new Attribute(new Float32Array(vertices * 3), 3);
    this.col = new Attribute(new Float32Array(vertices * 3), 3);
    this.along = new Attribute(new Float32Array(vertices), 1);
    this.color = new Color();
    const geometry = new Geometry();
    geometry.setAttribute("position", this.pos);
    geometry.setAttribute("color", this.col);
    geometry.setAttribute("hdAlong", this.along);
    const indices = [];
    for (let stroke = 0; stroke < maxStrokes; stroke++) {
      for (let i = 0; i < points - 1; i++) {
        const v = 2 * (stroke * points + i);
        indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    geometry.setIndex(indices);
    const paint = new Material({ vertexColors: true, side: 2, depthWrite: false });
    paint.onBeforeCompile = shader => {
      shader.uniforms.hdTravel = this.travel;
      shader.vertexShader = "attribute float hdAlong; varying float vHdAlong;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHdAlong = hdAlong;");
      shader.fragmentShader = "uniform float hdTravel; varying float vHdAlong;\n" + shader.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\nif (vHdAlong >= 0.0 && mod(hdTravel + vHdAlong, 10.0) > 3.0) discard;");
    };
    this.mesh = new Mesh(geometry, paint);
    this.mesh.name = "NGII B2";
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.clipCamera();
  }
  clipCamera() {
    const { geometry } = this.road.lines;
    const slots = new Float32Array(geometry.getAttribute("position").count);
    const perRibbon = slots.length / 6; // four lanes followed by the two road edges
    for (let i = 0; i < slots.length; i++) slots[i] = Math.floor(i / perRibbon);
    geometry.setAttribute("hdSlot", new this.engine.Attribute(slots, 1));
    const material = this.road.lineMat;
    const previous = material.onBeforeCompile.bind(material);
    const cacheKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => cacheKey + "-hd-clip";
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.hdClip = { value: this.clips };
      shader.vertexShader = "attribute float hdSlot; varying vec2 vHdSection;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHdSection = vec2(hdSlot, -position.z);");
      shader.fragmentShader = "uniform vec2 hdClip[4]; varying vec2 vHdSection;\n" + shader.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          if (vHdSection.x < 3.5) {
            vec2 range = hdClip[int(vHdSection.x + 0.5)];
            if (vHdSection.y > range.x && vHdSection.y < range.y) discard;
          }`);
    };
    material.needsUpdate = true;
  }
  update(result, travel) {
    if (!result?.matched) {
      if (this.mesh?.visible) {
        this.mesh.visible = false;
        this.clips.fill(0);
        this.current = null;
      }
      return;
    }
    if (!this.mesh) this.initialize();
    this.travel.value = travel % 10;
    if (result === this.current) return;
    this.current = result;
    this.clips.fill(0);
    let strokeCount = 0;
    for (const mark of result.marks) {
      this.clips[mark.cameraLane * 2] = mark.x[0];
      this.clips[mark.cameraLane * 2 + 1] = mark.x.at(-1);
      for (const style of strokes(mark.type, mark.reversed)) {
        this.color.setHex(style.colour);
        let distance = mark.x[0];
        for (let i = 0; i < points; i++) {
          const a = Math.max(0, i - 1), b = Math.min(points - 1, i + 1);
          const dx = mark.x[b] - mark.x[a], dy = mark.y[b] - mark.y[a], length = Math.hypot(dx, dy);
          if (i) distance += Math.hypot(mark.x[i] - mark.x[a], mark.y[i] - mark.y[a]);
          for (let s = 0; s < 2; s++) {
            const n = style.offset + (s ? -1 : 1) * this.halfWidth;
            const v = 2 * (strokeCount * points + i) + s;
            this.pos.setXYZ(v, -(mark.y[i] + n * dx / length), 0.045, -(mark.x[i] - n * dy / length));
            this.col.setXYZ(v, this.color.r, this.color.g, this.color.b);
            this.along.setX(v, style.dashed ? distance : -1);
          }
        }
        strokeCount++;
      }
    }
    this.pos.needsUpdate = this.col.needsUpdate = this.along.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, 6 * (points - 1) * strokeCount);
    this.mesh.visible = true;
  }
}
