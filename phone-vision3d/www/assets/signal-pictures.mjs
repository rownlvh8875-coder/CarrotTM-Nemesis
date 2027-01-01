// Pictures of traffic lights for a drive recording, only when the driver has switched it on.
// They are needed to measure a colour recognition before any colour is ever shown.
// Only the upper part of the road picture is kept: lights hang there, number plates do not.
export const pictureService = "signalPicture";
export const upperPart = .46;
const most = 500, near = 130, key = "carrot-tm.signal-pictures";

/** Time in ms until the next picture: often near a junction, rarely elsewhere for comparison. */
export function pictureEvery(junction, speed) {
  if (!(junction >= 0 && junction <= near)) return 15000;
  return speed < .5 ? 3000 : 500;
}

/** The nearest mapped junction ahead: its distance and whether a light is registered there. */
export function junctionAhead(state) {
  if (!state || state.unsure) return null;
  let next;
  for (const event of state.events) {
    if (event.type === "junction" && event.distance >= 0 && (!next || event.distance < next.distance)) next = event;
  }
  return next ? { distance: next.distance, signal: !!next.signal } : null;
}

async function shoot(video) {
  const width = video.videoWidth, height = Math.round(video.videoHeight * upperPart);
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").drawImage(video, 0, 0, width, height, 0, 0, width, height);
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: .92 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return { jpeg: btoa(text), width, height, full: video.videoHeight };
}

export class SignalPictures {
  constructor(box, take = shoot) {
    this.take = take;
    this.clear();
    try { box.checked = localStorage.getItem(key) === "1"; } catch {}
    box.addEventListener("change", () => { try { localStorage.setItem(key, box.checked ? "1" : "0"); } catch {} });
    this.box = box;
  }

  clear() { this.count = 0; this.last = -Infinity; this.busy = false; this.run = (this.run ?? 0) + 1; }

  /** `frame` tells when the picture was taken, `add(row, time)` puts it into the recording. */
  update(video, { recording, junction, road, speed, frame }, add, now) {
    if (!recording) { if (this.count || this.busy || this.last > 0) this.clear(); return; }
    if (!this.box.checked || this.busy || this.count >= most || !(video?.readyState >= 2) || !video.videoWidth) return;
    // A frozen picture tells nothing new, and an old one belongs to another place.
    if (!Number.isFinite(frame) || now - frame > 400 || frame === this.frame) return;
    // Skip even looking at the road while disabled or before the shortest interval.
    if (now - this.last < 500) return;
    if (junction === undefined) junction = junctionAhead(road);
    if (now - this.last < pictureEvery(junction?.distance, speed)) return;
    this.last = now;
    this.frame = frame;
    this.busy = true;
    const run = this.run;
    this.take(video).then(picture => {
      if (run !== this.run) return;
      this.count++;
      add({ service: pictureService, decoded: { ...picture, junction: junction ? Math.round(junction.distance) : null,
        mapped: !!junction?.signal, speed } }, frame);
    }).catch(() => {}).finally(() => { if (run === this.run) this.busy = false; });
  }
}
