// What fills the sky and the ground: clouds, the glow of the sun, stars and grass that is not
// one flat colour. A backdrop only. With the weather of the place the clouds follow its cloud cover.
import { ec as Texture } from "./three-runtime.js";

const size = 256;

/** Soft noise that repeats without a seam, 0 to 1. */
export function softNoise(edge = size, octaves = 5, seed = 7) {
  const out = new Float32Array(edge * edge);
  const hash = (x, y, o) => { const s = Math.sin(x * 127.1 + y * 311.7 + (o + seed) * 74.7) * 43758.5453; return s - Math.floor(s); };
  const ease = t => t * t * (3 - 2 * t);
  let sum = 0;
  for (let o = 0, cells = 4, part = 1; o < octaves; o++, cells *= 2, part *= .52) {
    sum += part;
    for (let y = 0; y < edge; y++) {
      const v = y / edge * cells, y0 = Math.floor(v), fy = ease(v - y0), y1 = (y0 + 1) % cells;
      for (let x = 0; x < edge; x++) {
        const u = x / edge * cells, x0 = Math.floor(u), fx = ease(u - x0), x1 = (x0 + 1) % cells;
        const top = hash(x0, y0, o) * (1 - fx) + hash(x1, y0, o) * fx, low = hash(x0, y1, o) * (1 - fx) + hash(x1, y1, o) * fx;
        out[y * edge + x] += part * (top * (1 - fy) + low * fy);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

let shared = null;
function noiseTexture() {
  if (shared) return shared;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), image = ctx.createImageData(size, size), noise = softNoise();
  for (let i = 0; i < noise.length; i++) {
    image.data[4 * i] = image.data[4 * i + 1] = image.data[4 * i + 2] = Math.max(0, Math.min(255, (noise[i] - .2) / .6 * 255));
    image.data[4 * i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  shared = new Texture(canvas);
  shared.wrapS = shared.wrapT = 1000; // repeat
  return shared;
}

export class Backdrop {
  constructor(sky, ground) {
    const noise = { value: noiseTexture() };
    this.sky = { backNoise: noise, skyTurn: { value: 0 }, skyDrift: { value: 0 }, skyCover: { value: .3 }, skyNight: { value: 0 },
      skyDetail: { value: 1 }, skyGlow: { value: [1, .9, .68] } };
    this.ground = { backNoise: noise, groundAt: { value: [0, 0, 0] }, groundDetail: { value: 1 }, groundHaze: { value: [.8, .85, .9] } };
    sky.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.sky);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSky;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSky = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vSky;
uniform sampler2D backNoise;
uniform float skyTurn, skyDrift, skyCover, skyNight, skyDetail;
uniform vec3 skyGlow;`).replace("#include <color_fragment>", `#include <color_fragment>
vec3 look = normalize(vSky);
float s = sin(skyTurn), c = cos(skyTurn);
look.xz = vec2(c * look.x + s * look.z, c * look.z - s * look.x);
if (look.y > .0) {
  // The sun stands low beside the first direction; only its glow is drawn.
  float glow = max(0.0, dot(look, vec3(-.52, .2, -.83)));
  diffuseColor.rgb += (1.0 - diffuseColor.rgb) * skyGlow * (1.0 - skyNight) * (1.0 - .9 * skyCover) * (.12 * pow(glow, 12.0) + .7 * pow(glow, 160.0));
  if (skyDetail > .5) {
    vec2 at = look.xz / (look.y + .16) * .115 + vec2(skyDrift, skyDrift * .4);
    float a = texture2D(backNoise, at).r, b = texture2D(backNoise, at * 2.7 + .37).r, body = a * .72 + b * .28;
    float edge = mix(.66, .16, skyCover), cloud = smoothstep(edge, edge + .24, body) * smoothstep(.015, .13, look.y);
    float lit = clamp(.62 + (body - texture2D(backNoise, at + vec2(.018, .03)).r) * 1.6, 0.0, 1.0);
    vec3 white = mix(diffuseColor.rgb * .86 + .1, vec3(1.0), lit);
    white = mix(white, diffuseColor.rgb * 1.35 + .012, skyNight);
    white = mix(white, diffuseColor.rgb * (.86 + .24 * lit), smoothstep(.75, 1.0, skyCover));
    diffuseColor.rgb = mix(diffuseColor.rgb, white, cloud * mix(.9, .55, skyNight));
    if (skyNight > .5) {
      vec2 field = look.xz / (look.y + .35) * 46.0, cell = floor(field), off = fract(field) - .5;
      float pick = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      diffuseColor.rgb += vec3(.55, .6, .7) * step(.955, pick) * (pick - .945) * 16.0 * (1.0 - smoothstep(.04, .16, length(off))) *
        (1.0 - cloud) * (1.0 - skyCover) * smoothstep(.05, .2, look.y);
    }
  }
}`);
    };
    ground.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.ground);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform vec3 groundAt;\nvarying vec2 vGround;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
vec2 spot = (modelMatrix * vec4(position, 1.0)).xz;
float gs = sin(groundAt.z), gc = cos(groundAt.z);
vGround = vec2(gc * spot.x + gs * spot.y, gc * spot.y - gs * spot.x) + groundAt.xy;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vGround;
uniform sampler2D backNoise;
uniform float groundDetail;
uniform vec3 groundHaze;`).replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, groundHaze, smoothstep(fogNear, fogFar, vFogDepth));").replace("#include <color_fragment>", `#include <color_fragment>
if (groundDetail > .5) {
  float wide = texture2D(backNoise, vGround / 128.0).r - .5, fine = texture2D(backNoise, vGround / 16.0).r - .5;
  diffuseColor.rgb *= 1.0 + .42 * wide + .2 * fine;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.13, 1.03, .8), clamp(wide * 1.7, 0.0, 1.0));
}`);
    };
  }

  /** The ground passes below the car and the sky turns with it. `yaw`: radians turned to the left. */
  move(metres, yaw, dt) {
    const at = this.ground.groundAt.value, turned = at[2] + yaw;
    // 1024 m is a whole number of repeats, so nothing jumps.
    at[0] = (at[0] - Math.sin(turned) * metres) % 1024;
    at[1] = (at[1] - Math.cos(turned) * metres) % 1024;
    at[2] = Math.atan2(Math.sin(turned), Math.cos(turned));
    this.sky.skyTurn.value = at[2];
    this.sky.skyDrift.value = (this.sky.skyDrift.value + dt * .0007) % 10;
  }

  /** Far grass keeps some of its green; the same colour is at the foot of the hills. */
  setHaze(colour) {
    const c = colour.clone().convertLinearToSRGB();
    this.ground.groundHaze.value = [c.r, c.g, c.b];
  }

  /** Clouds come and go slowly. `low`: nothing but the plain colours. */
  setting({ cover, night, low }, dt) {
    const now = this.sky.skyCover;
    now.value += Math.max(-dt * .12, Math.min(dt * .12, Math.max(0, Math.min(1, cover)) - now.value));
    this.sky.skyNight.value = night ? 1 : 0;
    this.sky.skyDetail.value = this.ground.groundDetail.value = low ? 0 : 1;
  }
}
