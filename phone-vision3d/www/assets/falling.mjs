// Rain and snow of the real place, as a weather service gives them. Only what falls now is
// drawn: no snow lying on the road, nothing where the service has no fresh answer.
import { J as Color, $o as Mesh, Vo as Basic, co as Geometry, qa as Attribute } from "./three-runtime.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wet = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);
const white = new Set([71, 73, 75, 77, 85, 86]);
const least = { 53: .3, 55: .4, 63: .5, 65: .85, 67: .7, 73: .5, 75: .85, 81: .6, 82: 1, 86: .8, 95: .6, 96: .8, 97: .9, 99: 1 };
export const dry = Object.freeze({ kind: null, amount: 0, cloud: 0 });

/** What falls by this `current` answer of the service: the kind, and how much from 0 to 1. */
export function fallingNow(current) {
  const code = current?.weather_code, cloud = clamp((Number(current?.cloud_cover) || 0) / 100, 0, 1);
  const kind = wet.has(code) ? "rain" : white.has(code) ? "snow" : null;
  if (code===45 || code===48) return {kind:null, amount:0, cloud, mist:true};
  if (!kind) return { kind: null, amount: 0, cloud };
  // The sum of a quarter of an hour: 1.5 mm is heavy rain, 1 cm heavy snow.
  const sum = Number(kind === "rain" ? current.precipitation : current.snowfall) || 0;
  return { kind, amount: clamp(Math.max(least[code] ?? .2, sum / (kind === "rain" ? 1.5 : 1)), 0, 1), cloud: 1 };
}

/** The simulated drive shows both for a while. */
export const fallingDemo = elapsed => {
  const time=elapsed%120;
  return time >= 72 && time < 84 ? { kind: "rain", amount: .7, cloud: 1 }
  : time >= 104 && time < 114 ? { kind: "snow", amount: .7, cloud: 1 } : dry;
};

/** How grey the sky is, 0 to 1: more with more rain. */
export const greyShare = falling => falling.kind ? .55 + .3 * falling.amount : Math.max(0, falling.cloud - .7) * 1.3;

/** Grey over the sky colours of `look`. */
export function greySky(look, light, share) {
  if (!(share > 0)) return look;
  const to = light ? { sky: "#C3CAD0", skyTop: "#929DA8", hill: "#8C989F", sun: "#DCE3EA" }
    : { sky: "#20252B", skyTop: "#14181D", hill: "#191E23", sun: "#FFFFFF" };
  const mix = key => "#" + new Color(look[key] ?? "#FFFFFF").lerp(new Color(to[key]), share).getHexString();
  return { ...look, sky: mix("sky"), skyTop: mix("skyTop"), hill: mix("hill"), sun: mix("sun"), step: `${look.step ?? ""}/${Math.round(share * 20)}` };
}

const most = 900, box = { half: 15, high: 9, long: 46, behind: 6 };
const counts = { high: 1, medium: .6, low: .3 };
const speeds = { rain: 8.5, snow: 1.3 };

export class Falling {
  constructor(scene) {
    const seed = new Float32Array(most * 12), corner = new Float32Array(most * 8), index = [];
    for (let i = 0; i < most; i++) {
      const s = [Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 4; k++) { seed.set(s, (i * 4 + k) * 3); corner.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); }
      index.push(i*4, i*4+1, i*4+2, i*4+1, i*4+3, i*4+2);
    }
    this.geometry = new Geometry();
    this.geometry.setAttribute("position", new Attribute(seed, 3));
    this.geometry.setAttribute("corner", new Attribute(corner, 2));
    this.geometry.setIndex(index);
    this.uniforms = { fallAt: { value: [0, 0, 0] }, fallGo: { value: [0, 0, 0] }, fallSnow: { value: 0 } };
    this.material = new Basic({ transparent: true, depthWrite: false, side: 2, opacity: 0, fog: false });
    this.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
attribute vec2 corner;
uniform vec3 fallAt, fallGo;
uniform float fallSnow;
varying vec3 vFall;`).replace("#include <begin_vertex>", `
vec3 size = vec3(${(box.half * 2).toFixed(1)}, ${box.high.toFixed(1)}, ${box.long.toFixed(1)});
vec3 transformed = fract(position + fallAt / size) * size;
transformed += vec3(${(-box.half).toFixed(1)}, 0.0, ${(box.behind - box.long).toFixed(1)});
transformed.x += fallSnow * .35 * sin(fallAt.y * 1.1 + position.x * 40.0);
float away = length((modelViewMatrix * vec4(transformed, 1.0)).xyz);
float wide = mix(.0095, .032, fallSnow) * (1.0 + away * .035);
transformed += fallGo * corner.y;
transformed.x += corner.x * wide;
transformed.y += fallSnow * (corner.y * 2.0 - 1.0) * wide;
vFall = vec3(corner.x, corner.y * 2.0 - 1.0, smoothstep(3.0, 7.0, away) * (1.0 - smoothstep(26.0, 42.0, away)));`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
uniform float fallSnow;
varying vec3 vFall;`).replace("#include <color_fragment>", `#include <color_fragment>
diffuseColor.a *= vFall.z * mix(1.0 - vFall.x * vFall.x, 1.0 - smoothstep(.45, 1.0, length(vFall.xy)), fallSnow);`);
    };
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
    this.kind = null;
    this.level = 0;
    scene.add(this.mesh);
  }

  /** `shown` is 0 where nothing may fall, such as in a tunnel. Returns how wet the road looks. */
  update(falling, { shown = 1, speed = 0, quality = "high", light = true }, dt) {
    if (shown===0) { this.mesh.visible=false; this.level=0; this.kind=null; return 0; }
    const goal = falling.kind && (!this.kind || this.kind === falling.kind) ? falling.amount * shown : 0;
    this.level += clamp(goal - this.level, -dt * .8, dt * .5);
    if (this.level < .01 && !goal) this.kind = null;
    else if (!this.kind) this.kind = falling.kind;
    this.mesh.visible = this.level > .01;
    if (!this.mesh.visible) return 0;
    const snow = this.kind === "snow", down = speeds[this.kind], go = clamp(speed, -5, 32);
    const at = this.uniforms.fallAt.value, trail = this.uniforms.fallGo.value, size = [box.half * 2, box.high, box.long];
    at[1] = (at[1] - down * dt) % (size[1] * 1000);
    at[2] = (at[2] + go * (snow ? .55 : .8) * dt) % (size[2] * 1000);
    const open = snow ? .004 : .045;
    trail[1] = -down * open; trail[2] = go * open * .5;
    this.uniforms.fallSnow.value = snow ? 1 : 0;
    this.material.color.set(snow ? "#FFFFFF" : light ? "#F2F7FB" : "#A9BACB");
    this.material.opacity = (snow ? light ? .95 : .7 : light ? .68 : .38) * Math.min(1, .5 + this.level);
    this.geometry.setDrawRange(0, 6 * Math.round(most * (counts[quality] ?? 1) * (.25 + .75 * this.level)));
    return snow ? this.level * .35 : Math.min(1, .45 + this.level * .55) * Math.min(1, this.level * 4);
  }
}

// Keep the near fade unchanged; this is regional weather, not measured visibility.
export function weatherHaze(weather, inside, previous, dt) {
  const target = inside ? 0 : weather?.mist ? 1 :
    weather?.kind ? .48*clamp(Number(weather.amount)||0,0,1) : 0;
  return previous+(target-previous)*(1-Math.exp(-clamp(dt,0,.1)*(inside?4:1.25)));
}

// The demonstration cycles through twilight twice each two minutes.
export function demoSun(seconds) {
  return 22*Math.cos(((seconds%120)-28)*Math.PI/60);
}
export function surfaceWet(previous,current,dt,covered) {
  const t=Math.min(.1,Math.max(0,dt));
  if (covered) return Math.max(0,previous-t*1.8);
  return Math.max(current,previous-t*.14,0);
}
