import {corridors,stripeRun} from "./stripe-study.mjs";
import {cameraCrops,pressuredUntil} from "./live-detail.mjs";
import {PortalExposure} from "./camera-profile.mjs";
import {names} from "./vehicle-types.mjs";
import {trackHints} from "./rider-hint.mjs";
import {CameraFusion,frameTime,cropBudget} from "./camera-fusion.mjs";
import {stablePreview} from "./detector-rules.mjs";
import {cameraSchedule,thermalWindow,coolingUntil} from "./camera-schedule.mjs";
import {RoadVideo} from "./road-video.mjs";
import {RoadCamera} from "./road-camera.mjs";
import {RoadUsers,HorizonTrim} from "./road-users.mjs";

const get = id => document.getElementById(id);

export class VehicleCamera {
  constructor() {
    this.fusion = new CameraFusion();
    this.history = this.fusion.history;
    this.users = new RoadUsers();
    this.horizon = new HorizonTrim();
    this.status = get("visionStatus");
    this.hint = get("visionHelp");
    this.result = get("visionResult");
    this.preview = get("visionPreview");
    this.personalStatus = get("personalStatus");
    this.trial = get("visionTrial");
    this.modes = document.querySelectorAll("[data-vision-opt]");
    // Always on, with the finer model. The buttons only remain for development.
    this.enabled = this.personal = true;
    this.older = false;
    for (const button of this.modes) {
      button.addEventListener("click", () => this.setMode(button.dataset.visionOpt));
    }
    this.showMode();
    get("visionChoose").onclick = () => get("visionFile").click();
    get("visionFile").onchange = ev => {
      const file = ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      this.reset();
      if (this.hot || this.moving) {
        this.result.textContent = this.hot ? "발열이 낮아지면 다시 시도하세요." : "정차한 뒤 시험하세요.";
        return;
      }
      this.start("",file);
    };
    get("visionStop").onclick = () => this.reset();
    this.trial.ontoggle = () => { if (!this.trial.open && this.file) this.reset(); };
    const stop = () => { if (document.hidden) this.reset(); };
    document.addEventListener("visibilitychange",stop);
    window.addEventListener("pagehide",()=>this.reset());
    this.reset();
  }

  /** True while pictures of the comma are really being analysed. */
  working(now) { return !this.file && now-(this.workedAt ?? -Infinity) < 3000; }

  get mode() {
    return !this.enabled ? "off" : this.personal ? "fine" : "basic";
  }

  showMode() {
    for (const button of this.modes)
      button.setAttribute("aria-checked", String(button.dataset.visionOpt === this.mode));
  }

  setMode(mode) {
    if (!["off","basic","fine"].includes(mode) || mode === this.mode) return;
    this.enabled = mode !== "off";
    // Turning off live analysis retains the model used for offline video tests.
    if (this.enabled) this.personal = mode === "fine";
    this.showMode();
    this.reset();
  }

  setStatus(text, brief = text) {
    if (this.status.textContent !== text) this.status.textContent = text;
    const message = this.enabled ? brief : "정밀을 켜면 콤마 영상으로 승합차와 SUV까지 구분합니다.";
    if (this.hint.textContent !== message) this.hint.textContent = message;
  }
  waitForConnection() {
    this.setStatus("콤마 실시간 연결 대기",
      this.personal ? "승합차·SUV 추가 분석 · 콤마 연결 대기" : "콤마 실시간 연결 대기");
  }

  reset() {
    this.fusion.clear();
    this.users.clear();
    this.horizon.clear();
    (this.exposure ??= new PortalExposure()).reset();
    this.previewBoxes=[];
    this.personalStatus.hidden=!this.personal || !this.enabled;
    this.personalStatus.textContent="개인 모델 선택됨 · 영상 입력 대기";
    this.retryAt = 0;
    this.road?.close();
    this.road = null;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.pending = null;
    this.host = "";
    if (this.video) {
      if (this.frameCallback != null) this.video.cancelVideoFrameCallback?.(this.frameCallback);
      this.frameCallback = null;
      this.video.onended = this.video.onerror = null;
      this.video.pause();
      this.video.srcObject = null;
      this.video.removeAttribute("src");
      this.video.load();
      this.video = null;
    }
    if (this.file) {
      URL.revokeObjectURL(this.file);
      this.file = null;
    }
    this.surface = null;
    this.ctx = null;
    this.preview.hidden = true;
    this.preview.width = 526;
    get("visionStop").hidden = true;
    this.result.textContent = "";
    if (this.enabled) this.waitForConnection();
    else this.setStatus("차종 구분 꺼짐");
  }

  fail(why, wait=30000) {
    const file = this.file;
    this.reset();
    if (file) { this.result.textContent = why; return; }
    this.retryAt = performance.now()+wait;
    this.setStatus(why+" · 기본 차량 표시 중");
  }

  start(host,file) {
    this.host = host;
    this.nextFrame = 0;
    this.lastTime = -1;
    this.frameStamp = null;
    this.marks=null;
    this.lastAccepted = -Infinity;
    this.frameNumber = this.processedFrame = 0;
    this.lastFrame = performance.now();
    this.stale = 0;
    this.fallback = false;
    this.baseOnly = false;
    this.recovery = 0;
    this.cropLimit = 4;
    this.workerMs = 0;
    this.busyUntil=0;
    this.warmWindow = null;
    this.fastFrames = 0;
    try {
      const video = this.video = document.createElement("video");
      video.muted = video.playsInline = true;
      video.onerror = () => {
        if (video===this.video) this.fail("영상을 열 수 없습니다. H.264 MP4를 확인하세요.");
      };
      if (file) {
        this.file = URL.createObjectURL(file);
        video.src = this.file;
        video.preload = "auto";
        this.result.textContent = "영상과 인식 모델 준비 중";
        get("visionStop").hidden = false;
        this.setStatus("저장한 영상 시험 중 · 실시간 분류 일시 정지");
      } else {
        this.setStatus("전방 영상 연결 중");
        // currentTime may advance while a remote picture is frozen. Count decoded
        // video frames, not screen refreshes, as independent observations.
        if (video.requestVideoFrameCallback) {
          const presented = (when, meta) => {
            if (this.video !== video) return;
            this.frameNumber++;
            this.frameStamp = this.road?.takenAt?.(meta.mediaTime) ?? frameTime(when,meta);
            this.frameCallback = video.requestVideoFrameCallback(presented);
          };
          this.frameCallback = video.requestVideoFrameCallback(presented);
        }
        // The program channel first. An older Carrot Web only has the other one.
        const direct = RoadCamera.available && !this.older;
        this.road = direct ? new RoadCamera() : new RoadVideo();
        const lost = () => {
          if (video!==this.video) return;
          const seen = this.frameNumber>0;
          this.older = direct && !seen;
          this.fail("전방 영상 연결 끊김",direct ? seen ? 2000 : 0 : 30000);
        };
        this.road.connect(host,video,lost).catch(err=>{
          if (video!==this.video) return;
          this.older = false;
          this.fail(err.message==="busy" ? "다른 화면에서 영상 사용 중" : "전방 영상 연결 실패");
        });
      }
      const worker = this.worker = new Worker(new URL("./vehicle-worker.mjs",import.meta.url),{type:"module"});
      const failed = () => { if (this.worker===worker) this.fail("차종 모델 실행 불가"); };
      worker.onerror = failed;
      worker.onmessage = ({data}) => {
        if (this.worker!==worker) return;
        if (data.failed) return failed();
        if (data.unreadable) return this.unreadable();
        if (this.personal) {
          this.personalStatus.hidden = false;
          this.fallback = !data.personal;
          const text=data.personal ? "개인 모델 준비됨" : "개인 모델 사용 불가 · 기본 모델로 분석 중";
          if (this.personalStatus.textContent!==text) this.personalStatus.textContent=text;
        }
        if (data.ready) { this.ready = true; return; }
        this.workedAt = performance.now();
        this.receive(data);
      };
      worker.postMessage({init:true,personal:this.personal});
    } catch { this.fail("영상 처리 기능을 사용할 수 없습니다"); }
  }

  // Invoked by the existing scene clock. Never block that clock on network or inference.
  update(cars,host,thermal,moving,speed=0,yaw=NaN) {
    this.speed = speed;
    const now=performance.now();
    this.coolUntil=coolingUntil(this.coolUntil,thermal,now);
    this.hot = this.coolUntil>now;
    this.moving = moving;
    if (this.file && (get("sheet").hidden || moving || !this.trial.open)) this.reset();
    if (this.hot || document.hidden) {
      if (this.video) this.reset();
      if (this.hot && this.enabled) this.setStatus("발열로 차종 인식 일시 정지");
      return;
    }
    if (!this.file) {
      if (!this.enabled) return;
      if (host!==this.host && this.video) this.reset();
      if (!host) { this.waitForConnection(); return; }
      if (now<this.retryAt) return;
      if (!this.video) this.start(host);
      this.fusion.remember(cars,now);
      this.fusion.apply(cars,now);
    }
    const video = this.video;
    if (!video) return;
    if (now-this.lastFrame>15000) { this.fail("영상 처리 시간 초과"); return; }
    if (this.pending || !this.ready || now<this.nextFrame || video.readyState<2 || video.seeking) return;
    if (!this.file && this.frameCallback != null) {
      if (this.frameNumber===this.processedFrame || now-this.frameStamp>300) return;
      this.processedFrame = this.frameNumber;
    } else if (video.currentTime===this.lastTime) return;
    const at=this.frameStamp ?? now;
    if (!this.file && (!Number.isFinite(at) || at>now || at<=this.lastAccepted)) return;
    const projected=this.file ? [] : this.fusion.targets(at,cars,now-at<=150 ? yaw : NaN);
    // People need no radar echo. An empty road is checked a little less often.
    const empty = !this.file && !projected.length;
    if (empty && !this.users) {
      // A live camera cannot create a car. Still consume the decoded frame,
      // so a genuinely frozen feed times out and an empty road does not.
      this.lastFrame=now;
      this.lastTime=video.currentTime;
      this.setStatus("영상 수신 중 · 레이더 대상 대기","전방 영상과 레이더 대조 중");
      return;
    }
    const width = Math.min(video.videoWidth,640);
    const height = Math.round(width*video.videoHeight/video.videoWidth);
    if (!(width>=128 && height>=72 && height<=width)) { this.fail("가로 전방 영상이 필요합니다"); return; }
    // Reading the picture back can hold up the scene for a frame or two on
    // this thread. Hand it over whole and let the worker read it.
    const handOver = !this.file && !this.readHere && typeof createImageBitmap==="function" &&
      typeof OffscreenCanvas==="function";
    try {
      if (!handOver) {
        if (!this.surface) {
          this.surface = document.createElement("canvas");
          this.ctx = this.surface.getContext("2d",{willReadFrequently:true});
        }
        if (this.surface.width!==width || this.surface.height!==height) {
          this.surface.width=width;
          this.surface.height=height;
        }
        this.ctx.drawImage(video,0,0,width,height);
      }
      const pixels=handOver ? null : this.ctx.getImageData(0,0,width,height).data;
      this.lastFrame=now;
      this.lastTime=video.currentTime;
      this.warmWindow=thermalWindow(this.warmWindow,thermal==="medium",now);
      const warm=!!this.warmWindow;
      const sustained=warm && this.warmWindow.last-this.warmWindow.since>=5000;
      const plan=cameraSchedule(this.cropLimit,warm,this.workerMs,sustained);
      this.nextFrame=now+Math.max(plan.interval,empty && !this.users.tracks.length ? 330 : 0);
      this.pending={at,cars:projected,width,height,warm,sustained,speed:this.speed};
      this.busyUntil=pressuredUntil(this.busyUntil,now,this.displayInterval,this.workerMs);
      const budget=this.busyUntil ? Math.min(plan.budget,warm?1:2) : plan.budget;
      const cropLimit=this.file ? 4 : cameraCrops(budget,this.displayInterval,this.workerMs,warm);
      // Forward only anonymous frame-local projections for scheduling. The
      // authoritative identities and timestamped observations stay here.
      const lead=cars.find(c=>c.lead===1);
      const targets=!this.file ? this.pending.cars.map((c,id)=>({
        id,xf:c.xf,yl:c.yl,primary:!!lead && c.id===lead.id
      })) : undefined;
      // On repeated overruns keep one crop and avoid the second network.
      // Restore it only after a fast base frame. File preview is unaffected.
      const singleModel=!this.file && this.baseOnly;
      const study=!this.file && !warm && !this.busyUntil && !singleModel && now-at<=120 &&
        this.studyLanes ? corridors(this.studyLanes,this.horizon?.recent(at)) : null;
      const order={width,height,cropLimit,targets,singleModel,study};
      if (!handOver) {
        this.worker.postMessage({pixels,...order},[pixels.buffer]);
        return;
      }
      const job=this.pending, worker=this.worker;
      createImageBitmap(video).then(picture=>{
        if (this.pending!==job || this.worker!==worker) { picture.close(); return; }
        worker.postMessage({picture,...order},[picture]);
      }).catch(()=>{ if (this.pending===job) this.unreadable(); });
    } catch { this.fail("영상 프레임을 읽을 수 없습니다"); }
  }

  // This phone cannot hand pictures over. Read them on this thread from now on.
  unreadable() {
    this.readHere=true;
    this.pending=null;
    this.nextFrame=0;
  }

  receive({boxes,users,riders,elapsed,sceneLight,stripes,arrow}) {
    const job=this.pending;
    this.pending=null;
    if (!job) return;
    const {at,cars,width,height}=job;
    if (this.file) {
      this.paint(stablePreview(boxes,this.previewBoxes),width,height);
      this.previewBoxes=boxes;
      const video=this.video;
      const next = video.currentTime+.5;
      if (next<video.duration) video.currentTime=next;
      else {
        this.result.textContent+=" · 끝";
        this.ready=false;
        this.lastFrame=Infinity;
        this.worker.terminate();
        this.worker=null;
      }
      return;
    }
    const now=performance.now();
    // Reject before reading horizon history or counting a fast recovery.
    // A worker overload may clear fusion.last while the stream stays open.
    if (!Number.isFinite(at) || at>now || at<=this.lastAccepted) return;
    this.workerMs=Number.isFinite(elapsed) ? elapsed : 0;
    const {rest}=cameraSchedule(this.cropLimit,job.warm,this.workerMs,job.sustained);
    this.nextFrame=Math.max(this.nextFrame,now+rest);
    this.fastFrames=now-at<440 ? this.fastFrames+1 : 0;
    const limit=cropBudget(this.cropLimit,now-at,this.fastFrames);
    if (limit!==this.cropLimit) this.fastFrames=0;
    this.cropLimit=limit;
    if (now-at>700) {
      // Discard the late result. Reopening WebRTC and all three models
      // makes overload worse. Probe with a fresh frame at reduced load.
      this.stale=Math.min(6,this.stale+1);
      this.nextFrame=Math.max(this.nextFrame,now+Math.min(2000,125*2**(this.stale-1)));
      if (this.stale>=2) {
        this.fusion.clear();
        this.baseOnly=true;
        this.recovery=0;
      }
      this.setStatus("분석 지연 · 새 영상으로 재시도 중 · 기본 차량 표시");
      return;
    }
    this.marks=stripeRun(this.marks,now-at<=500?stripes:null,at);
    if(this.marks && arrow)this.marks.arrow=arrow;
    this.lastAccepted=at;
    this.exposure?.observe(sceneLight,at);
    this.stale=0;
    if (this.baseOnly) {
      this.recovery=now-at<470 ? this.recovery+1 : 0;
      if (this.recovery>=3) this.baseOnly=false;
    }
    const matches=this.fusion.observe(cars,boxes,width,height,at,now,trackHints(cars,riders),this.horizon?.recent(at));
    if (this.users && users) {
      const radar=new Map(cars.filter(c=>c.radar).map(c=>[c.id,c]));
      this.horizon.observe(matches.filter(m=>radar.has(m.id)).map(m=>({xf:radar.get(m.id).xf,box:m.box})),width,height,at);
      this.users.observe(users,width,height,at,now,job.speed,this.horizon.recent(at));
    }
    const types=[...new Set(cars.map(c=>names[this.history.value(c.id,now)]).filter(Boolean))];
    this.setStatus("영상 수신 중 · 레이더 대조 "+matches.length+"건 · "+(types.join(" / ")||"차종 확인 중")+" · "+elapsed+" ms"+(this.baseOnly?" · 기본 모델로 부하 조절 중":this.cropLimit<4?" · 부하 조절 중":""),
      this.fallback || this.baseOnly ? "기본 모델로 분석 중" : "전방 영상과 레이더 대조 중");
  }

  paint(boxes,width,height) {
    const canvas=this.preview;
    canvas.width=width;
    canvas.height=height;
    canvas.hidden=false;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(this.surface,0,0);
    ctx.font="bold "+Math.round(width*.033)+"px sans-serif";
    ctx.lineWidth=2;
    const labels=[];
    for (const box of boxes) {
      if (!box.type) continue;
      const label=names[box.type];
      labels.push(label);
      ctx.strokeStyle="#54f6cb";
      ctx.strokeRect(box.x,box.y,box.r-box.x,box.b-box.y);
      const w=ctx.measureText(label).width+10;
      const x=Math.min(box.x,width-w), y=Math.max(0,box.y-24);
      ctx.fillStyle="#0e302c";
      ctx.fillRect(x,y,w,24);
      ctx.fillStyle="#e2fff8";
      ctx.fillText(label,x+5,y+19);
    }
    this.result.textContent=this.lastTime.toFixed(1)+"초 · "+(labels.join(" / ")||"판정 보류");
  }
}
