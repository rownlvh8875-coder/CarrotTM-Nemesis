// Same offer shape as the Carrot road stream. Receive only, no input services.
function token() {
  return "tm-" + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join("-");
}
const client = token();

function iceReady(pc) {
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange",check);
      resolve();
    };
    const timer = setTimeout(done,900);
    const check = () => { if (pc.iceGatheringState === "complete") done(); };
    pc.addEventListener("icegatheringstatechange",check);
    check();
  });
}

export class RoadVideo {
  constructor() {
    this.pc = new RTCPeerConnection({iceServers:[]});
    this.id = token();
  }
  async connect(host, video, lost) {
    const pc = this.pc;
    pc.createDataChannel("data",{ordered:false,maxRetransmits:0});
    pc.addTransceiver("video",{direction:"recvonly"});
    pc.ontrack = e => {
      if (!this.pc || e.track.kind !== "video") return;
      e.track.onended = () => { if (this.pc) lost(); };
      video.srcObject = new MediaStream([e.track]);
      video.play().catch(()=>{ if (this.pc) lost(); });
    };
    pc.onconnectionstatechange = () => {
      if (this.pc && pc.connectionState === "failed") lost();
    };
    await pc.setLocalDescription(await pc.createOffer());
    await iceReady(pc);
    if (!this.pc) return;
    const sdp = await new Promise((resolve,reject) => {
      const cleanup = () => {
        clearTimeout(this.timer);
        if (window.__cvRoadAnswer === answer) delete window.__cvRoadAnswer;
        this.cancel = null;
      };
      const answer = (id,status,remote) => {
        if (id !== this.id) return;
        cleanup();
        if (status === 200 && remote) resolve(remote);
        else reject(Error(status === 409 ? "busy" : "signal"));
      };
      this.cancel = () => answer(this.id,0);
      this.timer = setTimeout(this.cancel,9000);
      window.__cvRoadAnswer = answer;
      try {
        if (!window.CarrotNative?.roadOffer?.(host,this.id,client,pc.localDescription.sdp)) this.cancel();
      } catch { this.cancel?.(); }
    });
    if (this.pc) await pc.setRemoteDescription({type:"answer",sdp});
  }
  close() {
    const pc=this.pc;
    this.pc=null;
    this.cancel?.();
    pc?.close();
  }
}
