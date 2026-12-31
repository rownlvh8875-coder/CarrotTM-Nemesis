// Colours and placement of the drive scene. Presentation only.
// The ground runs into the sky without a visible edge, the road is one calm
// surface and only the lines, the path and the car ahead carry contrast.
const shared = {
  carTail: "#D92D35", centre: "#E9B21E", roadSeam: 0,
};

export const themes = {
  dark: {
    ...shared,
    sky: "#1D232B", skyTop: "#0B0E13", ground: "#13171C",
    road: "#262C34", kerb: "#101419", verge: "#1A1F26",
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
    building: "#2B323B", mapRoad: "#20262D", sidewalk: "#1B2027", crossing: "#AEB8C2",
    scenery: { Trunk: "#22262B", Leaf: "#1F2C27", LeafDark: "#19241F", Wall: "#1E232B",
      WallB: "#181C22", Window: "#33404F", Roof: "#15191E" },
  },
  light: {
    ...shared,
    sky: "#E6E9EC", skyTop: "#F6F7F8", ground: "#DEE2E5",
    road: "#9BA2AA", kerb: "#C9CED3", verge: "#D6DADE",
    lane: "#FFFFFF", edge: "#D3D8DD",
    roadFlow: .03, roadGrain: .06,
    pathIdle: "#7C8794", text: "#1D1D1F", muted: "rgba(60,60,67,0.80)",
    ok: "#1B7F3B", okBg: "rgba(52,199,89,0.22)",
    track: "rgba(60,60,67,0.16)", bar: "rgba(60,60,67,0.78)",
    warn: "#B25000", danger: "#D70015", zone: "#FF8A00",
    roadUser: "#59636E",
    carBody: "#E3E6E9", leadBody: "#6B747E",
    carGlass: "#3A424B", carTire: "#23272C", carTrim: "#454C54", carRim: "#B9C0C7",
    post: "#A7AEB6", shadow: .34,
    building: "#E4E7EA", mapRoad: "#B3B9C0", sidewalk: "#D2D7DB", crossing: "#F4F6F7",
    scenery: { Trunk: "#7C7168", Leaf: "#8FAE8B", LeafDark: "#779A7B", Wall: "#F2F4F6",
      WallB: "#DDE1E6", Window: "#A9B7C7", Roof: "#CED3D9" },
  },
};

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
