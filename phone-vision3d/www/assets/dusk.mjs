// The light of the real hour: warm near sunrise and sunset, a last blue after it.
import { J as Color } from "./three-runtime.js";

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of the evening light there is, 0 to 1, for the height of the sun in degrees. */
export function duskAmount(sun, light) {
  if (!Number.isFinite(sun)) return 0;
  return light ? 1 - smooth(1, 13, sun) : smooth(-13, -1, sun);
}

// A shared, slowly adapting reflection for surrounding paint and windows.
// The actual sky already includes the weather and solar elevation.
const bounce = new Color(), lining = new Color(0x34363b);
export function vehicleSky(current,sky,horizon,cover,wet,dt) {
  bounce.copy(sky).lerp(horizon,.19+.14*wet).lerp(lining,.87*cover);
  current.lerp(bounce,1-Math.exp(-Math.max(0,Math.min(dt,.1))*3.2));
}

const evening = {
  light: { sky: "#F3DCC4", skyTop: "#8FA9CC", hill: "#9C94A6", sun: "#FFD2A0", share: .85 },
  dark: { sky: "#3A3440", skyTop: "#141C30", hill: "#1E1F2B", sun: "#FFFFFF", share: .8 },
};

/** Sky colours of a theme at this height of the sun; the theme itself stays as it is. */
export function duskLook(theme, light, sun) {
  const amount = duskAmount(sun, light), to = evening[light ? "light" : "dark"];
  const mix = (from, key) => "#" + new Color(from).lerp(new Color(to[key]), amount * to.share).getHexString();
  return { sky: mix(theme.sky, "sky"), skyTop: mix(theme.skyTop, "skyTop"), hill: mix(theme.hill, "hill"),
    sun: mix("#FFFFFF", "sun"), step: Math.round(amount * 40) };
}
