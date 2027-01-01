// Finding the comma without a tap, and the one small panel that is left of the settings.
const searchMs = 20_000;

/** What to show: nothing, one quiet line, a choice, or the address field. */
export function connectKind({ now, since, connected, hosts, host, canFind }) {
  if (connected) return null;
  if (hosts.length > 1 && !hosts.includes(host)) return "many";
  if ((!canFind && !host) || now - since >= searchMs) return "manual";
  return "searching";
}

/** The address to use after a search; empty when nobody answered or a person must choose. */
export function pickHost(hosts, current) {
  if (hosts.includes(current)) return current;
  return hosts.length === 1 ? hosts[0] : "";
}

/** A first connection searches beside the saved address. A drop gets a moment to recover. */
export function scanDue({ now, last, downSince, misses, everLive }) {
  return now - downSince >= (everLive ? 1500 : 0) &&
    now - last >= Math.min(6000 * 2 ** Math.max(0, misses - 1), searchMs);
}

export function mayOpenPanel(source, speed, age) {
  return source !== "live" || !Number.isFinite(speed) || age > 3000 || Math.abs(speed) <= .25;
}

export function longPress(surface, open, timer = { set: f => setTimeout(f, 600), clear: id => clearTimeout(id) }) {
  let start = null, id = 0;
  const cancel = () => { timer.clear(id); start = null; };
  surface.addEventListener("pointerdown", event => {
    cancel();
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button, input, a, label, select, textarea, [role=button]")) return;
    start = { x: event.clientX, y: event.clientY };
    id = timer.set(() => { if (start) open(); start = null; });
  }, { capture: true });
  surface.addEventListener("pointermove", event => {
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancel();
  }, { capture: true });
  for (const name of ["pointerup", "pointercancel"]) surface.addEventListener(name, cancel, { capture: true });
  surface.addEventListener("contextmenu", event => {
    if (!event.target.closest("input")) event.preventDefault();
  });
}

const texts = {
  searching: ["콤마를 찾는 중", ""],
  many: ["콤마가 여러 대 보입니다", "연결할 기기를 고르세요."],
  manual: ["콤마를 찾지 못했습니다", "콤마가 켜져 있고 이 폰의 핫스팟에 연결됐는지 확인하세요. 계속 찾고 있습니다."],
};

const get = id => document.getElementById(id);

/** An address field that accepts only what `parse` accepts. Left empty it means: search, where that is offered. */
function hostField(input, button, error, parse, use, search) {
  const submit = () => {
    if (search && !input.value.trim()) return input.blur(), search();
    const host = parse(input.value.trim().replace(/^[a-z]+:\/\//i, "").replace(/[/?#].*$/, "").replace(/:\d+$/, ""));
    input.setAttribute("aria-invalid", String(!host));
    error.hidden = !!host;
    if (host) input.blur(), use(host);
  };
  button.addEventListener("click", submit);
  input.addEventListener("keydown", event => { if (event.key === "Enter") submit(); });
}

export class ConnectCard {
  constructor({ parse, onHost, onSim }) {
    this.onHost = onHost;
    this.root = get("connect");
    this.view = get("view");
    get("connectSim").addEventListener("click", onSim);
    hostField(get("connectIp"), get("connectGo"), get("connectErr"), parse, onHost);
  }

  /** The card needs room; the single line does not. */
  get visible() { return !this.root.hidden && this.root.dataset.kind !== "searching"; }

  set(kind, hosts = [], host = "") {
    const key = kind ? kind + "|" + hosts.join() : "";
    if (key === this.key) return;
    this.key = key;
    this.root.hidden = !kind;
    this.view.classList.toggle("connecting", !!kind);
    if (!kind) return;
    this.root.dataset.kind = kind;
    [get("connectTitle").textContent, get("connectSub").textContent] = texts[kind];
    get("connectHost").hidden = kind !== "manual";
    if (kind === "manual" && !get("connectIp").value) get("connectIp").value = host;
    get("connectList").hidden = kind !== "many";
    get("connectList").replaceChildren(...(kind === "many" ? hosts : []).map(address => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = address;
      button.addEventListener("click", () => this.onHost(address));
      return button;
    }));
  }
}

export class PhonePanel {
  constructor({ parse, onHost, allowed, onBlocked, host, onSim, simulating, onRecord, recording, lastDrive = () => [] }) {
    this.root = get("phonePanel");
    this.backdrop = get("panelBackdrop");
    this.host = host;
    this.allowed = allowed;
    hostField(get("panelHost"), get("panelConnect"), get("panelHostError"), parse,
      address => { this.close(); onHost(address); }, () => { this.close(); onHost(""); });
    this.simulating = simulating;
    this.recording = recording;
    this.lastDrive = lastDrive;
    get("panelRec").addEventListener("click", () => { this.close(); onRecord(); });
    get("panelSim").addEventListener("click", () => { this.close(); onSim(); });
    get("panelClose").addEventListener("click", () => this.close());
    this.backdrop.addEventListener("click", () => {
      // The finger that opened the panel is still coming up.
      if (performance.now() - this.openedAt > 400) this.close();
    });
    document.addEventListener("keydown", event => { if (event.key === "Escape") this.close(); });
    longPress(get("view"), () => { if (allowed()) this.open(); else onBlocked?.(); });
  }

  get visible() { return !this.root.hidden; }

  open() {
    this.openedAt = performance.now();
    get("panelHost").value = this.host();
    get("panelHostError").hidden = true;
    get("panelSim").textContent = this.simulating() ? "시뮬레이션 끝내고 콤마 연결" : "시뮬레이션 보기";
    get("panelRec").textContent = this.recording() ? "기록 끝내고 저장" : "기록 시작";
    const lines = this.lastDrive();
    get("driveCheck").hidden = !lines.length;
    get("driveCheckLines").replaceChildren(...lines.map(text => Object.assign(document.createElement("li"), { textContent: text })));
    this.root.hidden = this.backdrop.hidden = false;
    get("panelClose").focus({ preventScroll: true });
  }

  close() { this.root.hidden = this.backdrop.hidden = true; }
}
