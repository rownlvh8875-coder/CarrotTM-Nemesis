// The next turn of the navigation connected to the comma, as one short line. Without one: nothing.
import { readManeuver } from "./route-guidance.js";

// Codes of carrotMan.xTurnInfo. 8 is the destination: not shown.
const turns = { 1: ["left", "좌회전"], 2: ["right", "우회전"], 3: ["forkLeft", "왼쪽 갈림길"], 4: ["forkRight", "오른쪽 갈림길"],
  6: ["straight", "요금소"], 7: ["uturn", "유턴"] };
// Some navigations send 5 for a roundabout, a U-turn and the destination alike: only the text tells.
const spoken = [[/회전\s*교차로|로터리/, ["round", "회전교차로"]], [/유턴|U턴/i, ["uturn", "유턴"]]];
export const arrows = {
  left: "M19 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5", right: "M5 20v-7a4 4 0 0 1 4-4h10M14 4l5 5-5 5",
  forkLeft: "M14 21v-6L6 6M6 12V5h7M14 15l5-6", forkRight: "M10 21v-6l8-9M18 12V5h-7M10 15 5 9",
  uturn: "M18 20V10a5 5 0 0 0-10 0v8M4 14l4 4 4-4", round: "M12 21v-5M12 16a5 5 0 1 0-5-5M4 8l3 3 3-3", straight: "M12 21V4M6 10l6-6 6 6",
};
const metres = d => d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.max(10, Math.round(d / 10) * 10) + " m";

/** `exits`: ways out the map knows ahead, to name where the same one leads. */
export function turnGuide(man, age, speed = 0, exits = []) {
  const turn = readManeuver(null, Infinity, man, age);
  if (!turn || turn.distM > Math.max(500, speed * 45)) return null;
  const known = turn.code === 5 ? spoken.find(([words]) => words.test(turn.text))?.[1] : turns[turn.code];
  if (!known) return null;
  let [arrow, name] = known, toward = "";
  const side = { forkLeft: "왼쪽", forkRight: "오른쪽" }[arrow];
  // With closely spaced forks, never attach the first listed name by default.
  let same, best=Infinity, second=Infinity;
  if (side) for (const e of exits) {
    if (e.type!=="exit" || e.side!==side || !(e.distance>=0)) continue;
    const diff=Math.abs(e.distance-turn.distM);
    if (diff>=100) continue;
    if (diff<best) {second=best;best=diff;same=e;}
    else second=Math.min(second,diff);
  }
  if (same && second-best<30) same=null;
  if (same) name = `${side} 진출로`, toward = same.destination ? `· ${same.destination} 방면` : "";
  return { arrow, text: `${name} ${metres(turn.distM)}`, toward, near: turn.distM <= Math.max(60, speed * 6) };
}

export class TurnGuide {
  constructor(element) {
    this.element = element;
    this.path = element.querySelector("path");
    [this.label, this.toward] = element.querySelectorAll("span");
  }

  show(guide) {
    if (this.element.hidden !== !guide) this.element.hidden = !guide;
    if (!guide) return;
    if (this.arrow !== guide.arrow) this.path.setAttribute("d", arrows[this.arrow = guide.arrow]);
    if (this.label.textContent !== guide.text) this.label.textContent = guide.text;
    if (this.toward.textContent !== guide.toward) this.toward.textContent = guide.toward;
    if (this.near !== !!guide.near) {
      this.near=!!guide.near;
      this.element.classList.toggle("is-near", this.near);
    }
  }
}
