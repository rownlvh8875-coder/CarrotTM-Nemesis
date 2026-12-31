// One level deep. Reuse the original controls and preference keys on every page.
export class SettingsMenu {
  constructor(sheet, close, resetPlan) {
    this.sheet = sheet;
    const get = id => sheet.querySelector("#" + id);
    this.body = sheet.querySelector(".sheet-body");
    this.pages = sheet.querySelectorAll("[data-settings-page]");
    this.title = get("sheetTitle");
    this.backButton = get("btnSettingsBack");
    this.exit = get("btnCloseSettings");
    this.close = close;
    this.resetPlan = resetPlan;
    this.get = get;
    // Keep the modal keyboard focus away from the road view underneath.
    sheet.addEventListener("keydown", event => {
      if (event.key !== "Tab") return;
      const items = [...sheet.querySelectorAll("button, input, summary, select, [tabindex]")].filter(
        el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length);
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (event.target !== edge) return;
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0]).focus();
    });
    this.backButton.addEventListener("click", () => this.back());
    for (const link of sheet.querySelectorAll("[data-settings-open]")) {
      link.addEventListener("click", () => this.show(link));
    }
  }

  show(link = null) {
    const page = link?.dataset.settingsOpen || "home";
    const previous = this.link;
    if (link) this.offset = this.body.scrollTop;
    this.link = link;
    this.backButton.hidden = !link;
    this.title.textContent = link ? link.querySelector("span").textContent : "설정";
    for (const section of this.pages) section.hidden = section.dataset.settingsPage !== page;
    this.body.scrollTop = previous && !link ? this.offset : 0;
    (link ? this.backButton : previous || this.exit).focus({preventScroll:true});
  }

  back() {
    if (!this.link) return this.close();
    // Come back to the open list the page was chosen from.
    const list = this.link.closest("details");
    this.clear();
    if (list) list.open = true;
    this.show();
  }

  clear() {
    // Hidden details can keep a frozen plan or a video test alive.
    for (const panel of this.sheet.querySelectorAll("details[open]")) panel.open = false;
    this.resetPlan();
  }

  reset() {
    this.clear();
    this.link = null;
  }

  refresh(source, model, noise) {
    this.source = source;
    this.updateSource();
    this.get("summary-display").textContent = model;
    this.get("summary-traffic").textContent = "필터 " + noise;
  }

  updateSource() {
    const value = this.get("summary-connection");
    const recording = this.get("btnRec").classList.contains("rec-on");
    value.classList.toggle("recording", recording);
    value.textContent = recording ? "녹화 중" : this.source;
  }
}
