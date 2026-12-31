// The posted limit beside the speed. Only what the navigation reports now, never a guess.

/** Limit in km/h, or null. Without navigation the comma sends a filler value, so that is left out. */
export function postedLimit(man, age) {
  const value = man?.nRoadLimitSpeed;
  return man?.activeCarrot > 1 && age >= 0 && age < 1500 && Number.isInteger(value) &&
    value >= 20 && value <= 120 && value % 10 === 0 ? value : null;
}

export class LimitSign {
  constructor(root) {
    this.root = root;
    this.over = false;
  }

  /** `speed` is the shown number. The sign turns red above the limit, not at every wobble around it. */
  update(limit, speed) {
    this.over = limit !== null && speed > limit + (this.over ? 0 : 2);
    const text = limit === null ? "" : String(limit);
    if (this.root.textContent !== text) this.root.textContent = text;
    if (this.root.hidden !== !text) this.root.hidden = !text;
    if (this.root.classList.contains("over") !== this.over) this.root.classList.toggle("over", this.over);
    const label = text && `제한속도 ${text}${this.over ? ", 초과" : ""}`;
    if (this.root.getAttribute("aria-label") !== label) this.root.setAttribute("aria-label", label);
  }
}
