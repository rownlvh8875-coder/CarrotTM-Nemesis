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
    scenery: { Trunk: "#22262B", Leaf: "#264032", LeafDark: "#1C3126", Wall: "#1E232B",
      WallB: "#181C22", Window: "#33404F", Roof: "#15191E" },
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
    roadUser: "#59636E",
    carBody: "#C6CBD1", leadBody: "#F7F9FB",
    carGlass: "#3A424B", carTire: "#23272C", carTrim: "#454C54", carRim: "#B9C0C7",
    post: "#A7AEB6", shadow: .34,
    building: "#E4E7EA", mapRoad: "#4E5258", deck: "#A9AEB4", sidewalk: "#CFCBC0", crossing: "#F4F6F7",
    scenery: { Trunk: "#7C7168", Leaf: "#6DA043", LeafDark: "#48803C", Wall: "#F2F4F6",
      WallB: "#DDE1E6", Window: "#A9B7C7", Roof: "#CED3D9" },
  },
};

/** Height in metres of the hills on the horizon, around the full circle. */
export function hillHeight(angle) {
  return Math.max(12, 23 + 9 * Math.sin(angle * 3 + .7) + 6 * Math.sin(angle * 7 + 2.1) + 2.5 * Math.sin(angle * 17));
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
export function leadSpot({ x, y, width, height, viewWidth, egoTop }) {
  const margin = 8;
  return {
    x: Math.max(margin, Math.min(viewWidth - width - margin, x - width / 2)),
    y: Math.min(y + 6, egoTop - height - 4),
  };
}
