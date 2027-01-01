// The small window over other apps (Android picture-in-picture): opens by a button, or by itself
// when the driver goes to another app while something is being shown.
const key = "carrot-tm.small-window";

export class SmallWindow {
  constructor({ row, box, button, root, host = globalThis.CarrotNative, storage = globalThis.localStorage, onOpen = () => {} }) {
    this.host = host;
    this.root = root;
    this.onOpen = onOpen;
    this.sent = null;
    this.supported = !!host?.supportsSmallWindow?.();
    row.hidden = !this.supported;
    try { box.checked = storage.getItem(key) !== "0"; } catch { box.checked = true; }
    box.addEventListener("change", () => { try { storage.setItem(key, box.checked ? "1" : "0"); } catch {} });
    button.addEventListener("click", () => this.host?.openSmallWindow?.());
    this.box = box;
    this.changed(host?.isInSmallWindow?.() === true);
  }

  /** `showing`: there is a drive, a recording or the simulation to look at. */
  update(showing) {
    const auto = this.supported && this.box.checked && !!showing;
    if (auto === this.sent) return;
    this.sent = auto;
    this.host?.autoSmallWindow?.(auto);
  }

  changed(small) {
    this.small = small;
    this.root.classList.toggle("is-pip", small);
    if (small) this.onOpen();
  }
}
