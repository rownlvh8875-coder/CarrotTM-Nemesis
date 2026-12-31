import { readPack, maxPackBytes } from "./pack.mjs";

// The phone's own copy of opened files. They never leave it.
async function stored(mode, work) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open("carrot-tm-hd-lanes", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("packs", { keyPath: "name" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const change = db.transaction("packs", mode), request = work(change.objectStore("packs"));
      change.oncomplete = () => resolve(request.result);
      change.onabort = change.onerror = () => reject(change.error);
    });
  } finally { db.close(); }
}

export function connectPacks({ file, list, status, remove }, { onChange, onAdded }) {
  let packs = [], busy = false;
  const render = message => {
    const chosen = list.value;
    list.replaceChildren(...packs.map(pack => new Option(`${pack.name}${pack.version ? " · " + pack.version : ""}`, pack.name)));
    if (packs.some(pack => pack.name === chosen)) list.value = chosen;
    list.hidden = remove.hidden = !packs.length;
    file.disabled = remove.disabled = busy;
    status.textContent = message ?? (packs.length ? `추가한 구간 ${packs.length}개` : "추가한 구간 없음");
  };
  const ready = stored("readonly", store => store.getAll()).then(rows => {
    let bad = 0;
    for (const row of rows) try { packs.push(readPack(row.bytes)); } catch { bad++; }
    if (packs.length) onChange(packs);
    render(bad ? `읽을 수 없는 구간 ${bad}개 · 파일을 다시 여세요.` : undefined);
  }).catch(() => render("저장한 구간을 읽을 수 없습니다."));
  const run = async work => {
    if (busy) return;
    busy = true;
    render("처리 중…");
    let message;
    try {
      await ready;
      message = await work();
    } catch (error) { message = error.message || "파일을 처리하지 못했습니다."; }
    busy = false;
    render(message);
  };
  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (chosen) run(async () => {
      if (chosen.size > maxPackBytes) throw Error("24 MB 이하 정밀 차선 파일을 선택하세요.");
      const bytes = await chosen.arrayBuffer(), pack = readPack(bytes);
      let kept = true;
      try { await stored("readwrite", store => store.put({ name: pack.name, bytes })); } catch { kept = false; }
      packs = [...packs.filter(other => other.name !== pack.name), pack];
      onChange(packs);
      onAdded();
      return `${pack.name} 추가됨${kept ? "" : " · 저장 공간이 부족해 앱을 닫으면 사라집니다"}`;
    });
  });
  remove.addEventListener("click", () => {
    const name = list.value;
    if (name) run(async () => {
      await stored("readwrite", store => store.delete(name));
      packs = packs.filter(pack => pack.name !== name);
      onChange(packs);
      return `${name} 지움`;
    });
  });
  render();
  return ready;
}
