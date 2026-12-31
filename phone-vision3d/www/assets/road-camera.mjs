// The comma's road camera over its read-only program channel, decoded by the
// phone into a <video> that is never shown. Recognition reads from it.
import {openCamera} from "./state-socket.mjs";
import {readCameraPacket,H264Fragments,FrameClock} from "./h264-fragments.mjs";

export class RoadCamera {
  static get available() {
    return typeof globalThis.CarrotNative?.cameraOpen === "function" && typeof MediaSource === "function";
  }

  async connect(host, video, lost) {
    this.video = video;
    this.lost = lost;
    this.clock = new FrameClock();
    this.fragments = new H264Fragments();
    this.queue = [];
    this.source = new MediaSource();
    this.url = URL.createObjectURL(this.source);
    video.src = this.url;
    await new Promise(resolve => this.source.addEventListener("sourceopen",resolve,{once:true}));
    if (!this.source) return;
    URL.revokeObjectURL(this.url);
    this.socket = openCamera(host);
    this.socket.ongap = () => this.fragments.gap();
    this.socket.onmessage = ({data}) => { if (typeof data !== "string") this.take(data); };
    this.socket.onclose = () => this.end();
    // The comma relays pictures only while it is encoding them anyway.
    this.timer = setTimeout(() => { if (!this.playing) this.end(); },8000);
  }

  take(buffer) {
    if (!this.source) return;
    const packet = readCameraPacket(buffer);
    const part = packet && this.fragments.push(packet);
    if (!part) return;
    this.clock.add(part.start,packet.time,performance.now());
    try {
      if (part.init) {
        const mime = `video/mp4; codecs="${part.codec}"`;
        if (!MediaSource.isTypeSupported(mime)) return this.end();
        if (!this.buffer) {
          this.buffer = this.source.addSourceBuffer(mime);
          this.buffer.addEventListener("updateend",() => this.pump());
        }
        this.queue.push(part.init);
      }
      this.queue.push(part.fragment);
      // A decoder that cannot keep up starts again at the next key picture.
      if (this.queue.length > 40) { this.queue = []; this.fragments = new H264Fragments(); return this.end(); }
      this.pump();
    } catch { this.end(); }
  }

  pump() {
    const {buffer,video} = this;
    if (!this.source || !buffer || buffer.updating) return;
    try {
      const ranges = buffer.buffered;
      if (ranges.length) {
        const end = ranges.end(ranges.length-1), lag = end-video.currentTime;
        if (lag > 1.5) video.currentTime = end-.05;
        // Catch up gently. The picture is not shown, only its age matters.
        video.playbackRate = lag > .3 ? 1.5 : lag > .13 ? 1.12 : 1;
        if (video.paused) video.play().then(() => { this.playing = true; },() => {});
        if (video.currentTime-ranges.start(0) > 20) return buffer.remove(0,video.currentTime-8);
      }
      if (this.queue.length) {
        const parts = this.queue.splice(0), all = new Uint8Array(parts.reduce((n,p) => n+p.length,0));
        let at = 0;
        for (const part of parts) { all.set(part,at); at += part.length; }
        buffer.appendBuffer(all);
      }
    } catch { this.end(); }
  }

  /** When the picture at this media time was taken. */
  takenAt(mediaTime) { return this.clock?.at(mediaTime) ?? null; }

  end() {
    const lost = this.source && this.lost;
    this.close();
    lost?.();
  }
  close() {
    clearTimeout(this.timer);
    this.source = null;
    this.queue = [];
    this.socket?.close();
    this.socket = null;
  }
}
