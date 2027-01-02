// Colours and placement of the drive scene. Presentation only.
// The ground runs into the sky without a visible edge, the road is one calm
// surface and only the lines, the path and the car ahead carry contrast.
const shared = {
  carTail: "#D92D35", centre: "#E9B21E", roadSeam: 0,
};

export const themes = {
  dark: {
    ...shared,
    sky: "#25364A", skyTop: "#0A1122", ground: "#17241C", paving: "#262A2F", hill: "#1A2738",
    road: "#262C34", kerb: "#101419", verge: "#1B211F",
    lane: "#F3F6F9", edge: "#8793A0",
    roadFlow: .10, roadGrain: .16,
    pathIdle: "#8D96A3", text: "#F5F5F7", muted: "rgba(235,235,245,0.66)",
    ok: "#30D158", okBg: "rgba(48,209,88,0.22)",
    track: "rgba(255,255,255,0.14)", bar: "rgba(255,255,255,0.88)",
    warn: "#FF9F0A", danger: "#FF453A", zone: "#FFB340",
    roadUser: "#C9D1DA",
    carBody: "#8C959F", leadBody: "#D5DBE1",
    carGlass: "#0F1318", carTire: "#08090B", carTrim: "#14171B", carRim: "#6E767F",
    post: "#5C646E", shadow: .6,
    building: "#2B323B", mapRoad: "#272D35", deck: "#3C4550", sidewalk: "#2A3038", crossing: "#AEB8C2",
    scenery: { Trunk: "#22262B", Leaf: "#2A4534", LeafDark: "#172A20", Pine: "#223B31", Ginkgo: "#344A30" },
  },
  light: {
    ...shared,
    sky: "#DDEBF6", skyTop: "#74B0E8", ground: "#93B56C", paving: "#C9C2B2", hill: "#7C9FBC",
    road: "#4C5056", kerb: "#BFC3BE", verge: "#A3B38A",
    lane: "#FFFFFF", edge: "#D3D8DD",
    roadFlow: .08, roadGrain: .15,
    pathIdle: "#A4ADB8", text: "#1D1D1F", muted: "rgba(60,60,67,0.80)",
    ok: "#1B7F3B", okBg: "rgba(52,199,89,0.22)",
    track: "rgba(60,60,67,0.16)", bar: "rgba(60,60,67,0.78)",
    warn: "#B25000", danger: "#D70015", zone: "#FF8A00",
    roadUser: "#B2CEE0",
    carBody: "#C6CBD1", leadBody: "#F7F9FB",
    carGlass: "#3A424B", carTire: "#23272C", carTrim: "#454C54", carRim: "#B9C0C7",
    post: "#A7AEB6", shadow: .34,
    building: "#E4E7EA", mapRoad: "#4E5258", deck: "#A9AEB4", sidewalk: "#CFCBC0", crossing: "#F4F6F7",
    scenery: { Trunk: "#7C7168", Leaf: "#7DB04C", LeafDark: "#3A6B35", Pine: "#4E8450", Ginkgo: "#95B94E" },
  },
};

/** Height in metres of the hills on the horizon, around the full circle. */
export function hillHeight(angle) {
  return Math.max(12, 23 + 9 * Math.sin(angle * 3 + .7) + 6 * Math.sin(angle * 7 + 2.1) + 2.5 * Math.sin(angle * 17) + 1.3 * Math.sin(31*angle+.65) + .7*Math.cos(47*angle));
}

// Arrows along the path: spacing, length, half width and thickness in metres.
export const chevrons = { every: 13, count: 8, length: .85, half: .62, thick: .5, speed: 5 };

/** Distances of the arrows now shown and how strongly, between the car and the end of the path. */
export function chevronSpots(phase, end) {
  const { every, count } = chevrons;
  return Array.from({ length: count }, (_, i) => {
    const x = 1 + ((phase % every) + every) % every + i * every;
    return { x, alpha: Math.max(0, Math.min(1, (x - 1) / 3, (end - 1.5 - x) / 5, (75 - x) / 30)) };
  });
}

// Offsets across the path (1 is its half width) and their opacity.
export const pathBand = [[1.05, 0], [.94, 1], [.7, .8], [-.7, .8], [-.94, 1], [-1.05, 0]];

// Top left corner of the distance below the car ahead. x and y is the point on
// the road under its rear bumper, egoTop the highest pixel of the own car.
export function leadSpot({ x, y, width, height, viewWidth, egoTop, roof, wasAbove=false, dpr=1 }) {
  const margin = 8;
  const snap = value => Math.round(value*dpr)/dpr;
  // Prefer the pavement, then clear the roof when the available gap
  // shrinks. Hysteresis avoids flipping between positions on every bump.
  const above=Number.isFinite(roof) && roof<y && roof>=height+margin+5 &&
    egoTop-y < height+(wasAbove ? 18 : 10);
  return {
    ...(above ? {above:true} : {}),
    x: snap(Math.max(margin, Math.min(viewWidth - width - margin, x - width / 2))),
    y: snap(above ? roof-height-5 : Math.min(y + 6, egoTop - height - 4)),
  };
}


// Model Z is relative to the camera. Compare near/far tangents to cancel
// mounting height and pitch. Never move the road relative to radar targets.
export function gradeCue(model, offset = 0, partialFar = false) {
  function height(line,at) {
    const x=line?.x,z=line?.z;
    if(!x || x.length!==z?.length) return NaN;
    for(let j=1;j<x.length;j++) {
      const dx=x[j]-x[j-1];
      if(x[j-1]<=at && at<=x[j] && dx>0 && dx<=10 &&
         Number.isFinite(z[j]) && Number.isFinite(z[j-1]))
        return z[j-1]+(z[j]-z[j-1])*(at-x[j-1])/dx;
    }
    return NaN;
  }
  // A corner may shorten the forward projection of one boundary.
  // Fit both sides on the same interval. Never extend a far crest closer.
  const reach=Math.min(38,...[1,2].map(i=>model?.laneLines?.[i]?.x?.at(-1)-offset));
  if(!(reach>24) || (offset && reach<38 && (!partialFar || reach<=26)))return 0;
  const half=(reach-6)/2,weight=(reach-24)/14;
  let sum=0;
  for (const i of [1,2]) {
    if (!(model?.laneLineProbs?.[i]>=.75)) return 0;
    const line=model.laneLines?.[i];
    const mid=height(line,6+half+offset);
    const a=(height(line,6+offset)-mid)/half, b=(mid-height(line,reach+offset))/half;
    if (!(Math.abs(a)<.15 && Math.abs(b)<.15) || (i===2 && Math.abs(b-a-sum)>.015)) return 0;
    sum+=b-a;
  }
  const coverage = partialFar && offset ? (reach-26)/12 : weight;
  return coverage*Math.max(-1,Math.min(1,sum/.12));
}


export function roadLift(x, grade, far = 0) {
  const u = Math.max(0, Math.min(1,(x-6)/54));
  const v = Math.max(0,Math.min(1,(x-38)/48));
  return grade*1.65*u*u*(3-2*u) + far*1.1*v*v*(3-2*v);
}

// Apply one vertical profile after instancing, including ground and contact shadows.
const attached = new WeakSet();
const sceneUpdates = new WeakMap();
export function bendScene(scene, grade) {
  const flush=sceneUpdates.get(scene);
  if (flush) return flush();
  function attach(material) {
    if (!material || attached.has(material) || material.isShaderMaterial) return;
    attached.add(material);
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + "-road-lift";
    material.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      shader.uniforms.roadLiftGrade = grade;
      shader.uniforms.farBend = grade.far || {value:0};
      shader.vertexShader = "uniform float roadLiftGrade, farBend;\n" + shader.vertexShader.replace(
        "#include <project_vertex>", [
          "#include <project_vertex>",
          "float roadAhead = -dot(mvPosition.xyz - viewMatrix[3].xyz,viewMatrix[2].xyz);",
          "mvPosition.xyz += viewMatrix[1].xyz * (1.65 * roadLiftGrade * smoothstep(6.,60.,roadAhead) + 1.1 * farBend * smoothstep(38.,86.,roadAhead));",
          "gl_Position = projectionMatrix * mvPosition;"
        ].join("\n"));
    };
    material.needsUpdate = true;
  }
  // Delay material inspection until construction and custom shader setup finish.
  const pending=new Set(), watched=new WeakSet();
  const added=event=>pending.add(event.child);
  const inspect=node=>{
    if (!watched.has(node)) {
      watched.add(node);
      node.addEventListener("childadded",added);
    }
    if (Array.isArray(node.material)) node.material.forEach(attach);
    else if (node.material) attach(node.material);
  };
  scene.traverse(inspect);
  sceneUpdates.set(scene,()=>{
    if (!pending.size) return;
    for(const node of pending) if(node.parent) node.traverse(inspect);
    pending.clear();
  });
}

// Median of three fresh model frames rejects a one-frame crest or dip.
// Discard history after a missing frame interval, pause or source switch.
export class GradeWindow {
  reset(){this.a=this.b=this.at=undefined;}
  sample(value,at){
    if(!Number.isFinite(value+at)){this.reset();return 0;}
    if(!(at>this.at && at-this.at<160)) this.reset();
    const a=this.a,b=this.b;
    this.a=b;this.b=value;this.at=at;
    return a==null ? value : Math.max(Math.min(a,b),Math.min(value,Math.max(a,b)));
  }
}
