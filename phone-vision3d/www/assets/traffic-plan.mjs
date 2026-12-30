import { names } from "./vehicle-types.mjs";

// The 3D renderer and the diagnostic plan share the same vehicle budget.
export function sceneVehicles(cars, limit, maxRange) {
  return cars.filter(c => !c.marker && c.xf > -40 && c.xf < maxRange)
    .sort((a,b) => (b.lead === 1) - (a.lead === 1) || Math.abs(a.xf) - Math.abs(b.xf))
    .slice(0, limit).sort((a,b) => b.xf - a.xf);
}

const palette = { fusion: "#4fe0bf", radar: "#7fb9ff", vision: "#c6a1ff", estimate: "#ffbd68" };
export function projectCar(c, range) {
  if (!Number.isFinite(c.xf) || !Number.isFinite(c.yl) || c.opacity < .25 ||
      c.xf < 0 || c.xf > range || Math.abs(c.yl) > 10) return null;
  const state = c.rangeOnly || c.handoff ? "estimate" :
    c.source === "fusion" || c.source === "vision" ? c.source : "radar";
  return { x: 195 - 14 * c.yl, y: 236 - c.xf * 210 / range, state, car: c };
}

// Keep only short, continuous runs of *screen* identities. No GPS,
// sensor slots, inferred positions or history from a previous view.
export function planTrails(previous, points, now) {
  const next = new Map();
  for (const {car:c, state} of points) {
    if (state === "estimate" || !c.id || c.observation?.lost) continue;
    const old = previous.get(c.id);
    const last = old?.at(-1);
    const dt = last ? now - last.t : 0;
    const connected = dt > 0 && dt <= 325 && Math.abs(c.yl-last.yl) <= 1.1 &&
      Math.abs(c.xf-last.xf) <= Math.min(5, 1 + .025 * dt);
    const history = connected ? old.filter(p => now-p.t <= 1500).slice(-12) : [];
    history.push({t:now, xf:c.xf, yl:c.yl});
    next.set(c.id,history);
  }
  return next;
}

function paint(ctx, points, range, road, sample, trails) {
  ctx.setTransform(2,0,0,2,0,0);
  ctx.fillStyle = "#101e2c";
  ctx.fillRect(0,0,390,283);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "12px system-ui, sans-serif";
  ctx.lineWidth = 1;
  const line = (x,y,w,h,color) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(w,h);
    ctx.stroke();
  };
  for (let i = -2; i <= 2; i++) line(195+49*i,0,195+49*i,283,"#213344");
  const step = range === 100 ? 20 : range === 60 ? 15 : 10;
  for (let m = 0; m <= range; m += step) {
    const y = 236 - 210 * m/range;
    line(24,y,340,y,m ? "#2b4051" : "#456073");
    ctx.fillStyle = "#a5baca";
    ctx.fillText(m + " m",362,y);
  }
  // Never extend the last reported edge across the unknown part of the road.
  ctx.save();
  ctx.beginPath();
  ctx.rect(44,12,302,252);
  ctx.clip();
  for (const [curves,edge] of [[road?.lanes,false],[road?.edges,true]]) {
    ctx.setLineDash(edge ? [] : [6,6]);
    ctx.strokeStyle = edge ? "#698498" : "#638091";
    ctx.lineWidth = edge ? 1.8 : 1;
    for (const curve of curves || []) {
      if (!curve || curve.xf?.length < 2 || (edge ? !(curve.std <= 1.5) : !(curve.prob >= .35))) continue;
      ctx.beginPath();
      for (let m = Math.max(0,curve.xf[0]); m <= Math.min(range,curve.xf.at(-1)); m += 1) {
        const lateral = sample(curve,m);
        if (Number.isFinite(lateral)) ctx.lineTo(195 - 14*lateral,236 - m * 210/range);
      }
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (const {car,state} of points) {
    const history = trails.get(car.id);
    if (!history) continue;
    for (let i=1; i<history.length; i++) {
      const a=history[i-1], b=history[i];
      ctx.globalAlpha=.7 - (history.at(-1).t-b.t)*.0004;
      line(195-14*a.yl,236-210*a.xf/range,195-14*b.yl,236-210*b.xf/range,palette[state]);
    }
  }
  ctx.restore();

  // Symbols and track numbers, not to scale. Keep labels off nearby icons.
  const occupied = points.map(p => ({x:p.x, y:p.y, w:10, h:14}));
  occupied.push({x:195, y:251, w:12, h:17});
  for (const {x,y,state,car} of points) {
    ctx.save();
    ctx.globalAlpha = Math.max(.52,car.opacity);
    if (car.lead === 1 && state !== "estimate") {
      ctx.strokeStyle="#f4feff";
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.arc(x,y,15,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.fillStyle=palette[state];
    if (state === "estimate") {
      ctx.strokeStyle=palette.estimate;
      ctx.lineWidth=2;
      ctx.setLineDash([4,3]);
      ctx.strokeRect(x-7,y-10,14,20);
    } else {
      ctx.fillRect(x-7,y-9,14,18);
      ctx.fillRect(x-5,y-11,10,22);
      ctx.fillStyle="#162839";
      ctx.fillRect(x-5,y-6,10,4);
      ctx.fillRect(x-5,y+4,10,3);
    }
    ctx.restore();
  }
  for (const {x,y,car} of [...points].sort((a,b)=>(b.car.lead===1)-(a.car.lead===1))) {
    const label = String(car.id).replace(/^v/,"");
    const w=ctx.measureText(label).width / 2+2;
    for (const [px,py] of [[x+17+w,y],[x-17-w,y],[x,y-23],[x,y+23]]) {
      if (px-w<29 || px+w>340 || py<10 || py>272 || (px<110 && py<40) ||
          occupied.some(r => Math.abs(px-r.x)<r.w+w && Math.abs(py-r.y)<r.h+8)) continue;
      ctx.fillStyle="#e0ebf4";
      ctx.fillText(label,px,py);
      occupied.push({x:px,y:py,w,h:8});
      break;
    }
  }
  ctx.fillStyle="#fff";
  ctx.beginPath();
  ctx.moveTo(195,236);
  ctx.lineTo(185,258);
  ctx.lineTo(195,254);
  ctx.lineTo(205,258);
  ctx.closePath();
  ctx.fill();
  ctx.fillText("내 차",195,271);
}

export class TrafficPlan {
  constructor() {
    const byId = id => document.getElementById(id);
    this.sheet = byId("sheet");
    this.box = byId("trafficPlan");
    this.canvas = byId("planCanvas");
    this.mode = byId("planMode");
    this.count = byId("planCount");
    this.button = byId("planFreeze");
    this.ranges = this.box.querySelectorAll("[data-plan-range]");
    this.range = 60;
    this.trailSwitch = byId("planTrails");
    this.trailSwitch.addEventListener("change", () => this.setFrozen(false));
    this.reset();
    this.box.addEventListener("toggle", () => {
      this.reset();
      if (this.active) this.box.scrollIntoView({block:"start"});
    });
    this.button.addEventListener("click", () => {
      if (this.button.disabled) return;
      this.setFrozen(!this.frozen);
    });
    for (const b of this.ranges) b.addEventListener("click", () => {
      this.range = Number(b.dataset.planRange);
      for (const option of this.ranges) option.setAttribute("aria-pressed", String(b === option));
      this.setFrozen(false);
      this.next = 0;
    });
  }

  get active() {
    return this.box.open && !this.sheet.hidden && !document.hidden;
  }

  reset() {
    this.next = 0;
    this.setFrozen(false);
    this.button.disabled = true;
    this.mode.textContent = "";
    this.count.textContent = "";
    if (this.ctx) this.ctx.clearRect(0,0,780,566);
  }

  setFrozen(value) {
    this.trails = new Map();
    this.frozen = value;
    this.button.setAttribute("aria-pressed",String(value));
    this.button.textContent = value ? "고정 해제" : "화면 고정";
    if (value) this.mode.textContent = "고정됨";
    else this.next = 0;
  }

  update(now, source, stopped, cars, limit, maxRange, road, sample) {
    if (!this.active) return;
    if (this.source !== source || now < this.lastUpdate) this.reset();
    this.source = source;
    this.lastUpdate = now;
    if (source === "live" && !stopped) {
      if (this.mode.textContent !== "일시 정지") {
        this.reset();
        this.mode.textContent = "일시 정지";
        this.count.textContent = "실시간 배치도는 연결 후 정차 중에만 표시합니다.";
      }
      return;
    }
    if (this.frozen || now < this.next) return;
    this.next = now + 125;
    const ctx = this.ctx ??= this.canvas.getContext("2d");
    if (!ctx) return;
    this.button.disabled = false;
    this.mode.textContent = source === "live" ? "정차 중" : source === "replay" ? "녹화 재생" : "시뮬레이션";
    const scene = sceneVehicles(cars,limit,maxRange);
    const pts = scene.map(c=>projectCar(c,this.range)).filter(Boolean);
    if (this.trailSwitch.checked) this.trails = planTrails(this.trails,pts,now);
    paint(ctx,pts,this.range,road,sample,this.trails);
    const lead = pts.find(p=>p.car.lead === 1);
    const parts = ["범위 안 " + pts.length + "대"];
    if (lead) {
      const c = lead.car;
      parts.push((lead.state === "estimate" ? "추정 " : "앞차 ") + c.xf.toFixed(1) + " m");
      if (lead.state !== "estimate" && names[c.vehicleType]) parts.push(names[c.vehicleType]);
      if (c.sensorId && /^r\d+$/.test(c.sensorId)) parts.push(c.sensorId.toUpperCase());
    }
    this.count.textContent = parts.join("  ·  ");
  }
}
