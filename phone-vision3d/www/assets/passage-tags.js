// OSM road classes and metadata validation match Nemesis MapTileIO.
const motorRoads = new Set([
  "motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link",
  "trunk_link", "primary_link", "secondary_link", "tertiary_link", "unclassified",
  "residential", "living_street", "service",
]);
export const isMotorRoad = value => motorRoads.has(value);
export const passageKinds = {tunnel: 4, underpass: 5, cutting: 6};

export function passageTags(properties) {
  const tag = key => properties?.[key] ?? properties?.tags?.[key];
  if (!motorRoads.has(tag("highway"))) return null;
  const covered = tag("tunnel") === "yes" || tag("tunnel") === "building_passage";
  if (!covered && tag("cutting") !== "yes") return null;
  const names = ["tunnel:name:ko", "tunnel:name", "name:ko", "name"]
    .map(key => typeof tag(key) === "string" ? tag(key).trim() : "")
    .filter(name => name && name.length <= 96 && !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(name));
  const kind = covered ? (names.some(name => name.includes("지하차도")) ? "underpass" : "tunnel") : "cutting";
  const raw = String(tag("width") ?? "");
  const match = raw.length <= 32 && /^(\d+(?:\.\d+)?)\s*(m|ft)?$/i.exec(raw.trim());
  const metres = match ? Number(match[1]) * (match[2]?.toLowerCase() === "ft" ? .3048 : 1) : 0;
  const laneTag = String(tag("lanes") ?? "").trim();
  const lanes = /^\d{1,2}$/.test(laneTag) ? Number(laneTag) : 0;
  return {kind, name: names[0] ?? "", width: metres >= 2.5 && metres <= 45 ? metres : 0,
    lanes: lanes >= 1 && lanes <= 12 ? lanes : 0};
}
