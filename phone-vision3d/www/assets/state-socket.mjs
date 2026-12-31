// The comma's compact driving state, with the part of the WebSocket interface
// that the live client uses. Carrot Web answers 403 to a socket opened by a
// page of another origin, so the installed app reads it natively.
const open = new Map();
let count = 0;

const bytes = text => {
  const raw = atob(text), out = new Uint8Array(raw.length);
  for (let i=0; i<raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

class NativeStateSocket {
  constructor(bridge, start) {
    this.bridge = bridge;
    this.readyState = 0;
    this.id = `state-${Date.now().toString(36)}-${(++count).toString(36)}`;
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    open.set(this.id,this);
    let started = false;
    try { started = start(this.id) === true; } catch {}
    if (!started) setTimeout(()=>this.finish("closed"));
  }
  take(kind, body) {
    if (this.readyState > 1) return;
    if (kind === "open") {
      this.readyState = 1;
      this.onopen?.({});
    } else if (kind === "text") this.onmessage?.({data:new TextDecoder().decode(bytes(body))});
    else if (kind === "frame") this.onmessage?.({data:bytes(body).buffer});
    else if (kind === "gap") this.ongap?.();
    else if (kind === "close") this.finish(body);
  }
  finish(reason) {
    if (!open.delete(this.id)) return;
    this.readyState = 3;
    this.onclose?.({reason});
  }
  close() {
    if (!open.delete(this.id)) return;
    this.readyState = 3;
    try { this.bridge.stateClose(this.id); } catch {}
  }
}

function native(bridge, start) {
  globalThis.__cvState = (id, events) => {
    for (const [kind, body] of events) {
      // One damaged message must not lose the ones behind it.
      try { open.get(id)?.take(kind,body); } catch (error) { console.error("[state]",error); }
    }
  };
  return new NativeStateSocket(bridge,start);
}

/** Road camera pictures. Only the installed app can open this. */
export function openCamera(host) {
  const bridge = globalThis.CarrotNative;
  return native(bridge,id => bridge.cameraOpen(id,host));
}

export function openState(host, port, services) {
  const bridge = globalThis.CarrotNative;
  if (typeof bridge?.stateOpen === "function")
    return native(bridge,id => bridge.stateOpen(id,host,services.join(",")));
  return new WebSocket(`ws://${host}:${port}/ws/compact_state?${new URLSearchParams({services:services.join(",")})}`);
}

export function connectionProblem(reason) {
  if (reason === "unreachable") return "콤마에 닿지 않습니다. 같은 Wi-Fi(핫스팟)인지, IP가 맞는지 확인하세요.";
  if (reason === "refused") return "콤마는 찾았지만 당근웹이 꺼져 있습니다. 부팅이 끝날 때까지 기다리거나 재부팅하세요.";
  if (reason === "http-403") return "당근웹이 연결을 거부했습니다. 콤마 화면에 나온 IP를 그대로 입력하세요.";
  if (/^http-\d+$/.test(reason)) return `당근웹이 주행 데이터를 주지 않습니다 (오류 ${reason.slice(5)}).`;
  if (reason === "protocol") return "이 주소의 응답이 당근웹이 아닙니다. IP를 확인하세요.";
  return "";
}
