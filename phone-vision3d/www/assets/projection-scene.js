import {LaneDisplay} from './lane-display.js';
import {SceneryMapLayer, mapPose, parseSceneryMap} from './map-scenery.js';

function physicalRect(rect, width, height) {
  if (!rect || ![rect.left, rect.right, rect.top, rect.bottom].every(Number.isFinite)) {
    return {left:0, top:0, right:width, bottom:height};
  }
  const x = value => Math.max(0, Math.min(value, width));
  const y = value => Math.max(0, Math.min(value, height));
  return {left:x(rect.left), top:y(rect.top), right:x(rect.right), bottom:y(rect.bottom)};
}

export function projectionViewport(host, cssWidth, cssHeight) {
  const widthPx = Number.isFinite(host.widthPx) && host.widthPx > 0 ? host.widthPx : cssWidth;
  const heightPx = Number.isFinite(host.heightPx) && host.heightPx > 0 ? host.heightPx : cssHeight;
  const normalize = rect => {
    const r = physicalRect(rect, widthPx, heightPx);
    return {left:r.left*cssWidth/widthPx, right:r.right*cssWidth/widthPx,
      top:r.top*cssHeight/heightPx, bottom:r.bottom*cssHeight/heightPx};
  };
  const visible = normalize(host.visible);
  const stable = normalize(host.stable);
  const safe = {left:Math.max(visible.left,stable.left), top:Math.max(visible.top,stable.top),
    right:Math.min(visible.right,stable.right), bottom:Math.min(visible.bottom,stable.bottom)};
  const nonempty = r => r.right > r.left && r.bottom > r.top;
  return {widthPx,heightPx,visible,stable,
    safe: nonempty(safe) ? safe : nonempty(visible) ? visible : null};
}

// Each service is sampled from the recording clock. Repositioning or wrapping
// replays the same input history, including intermediate model observations.
export class ProjectionReplay {
  constructor(recording, observe, reset) {
    this.recording = recording;
    this.observe = observe;
    this.reset = reset;
    this.durationMs = recording.duration * 1000;
    if (!(this.durationMs > 0)) throw new Error('빈 녹화');
    this.rewind();
  }
  rewind() {
    this.lastTime = -1;
    this.loop = -1;
  }
  sample(elapsedMs) {
    const loop = Math.floor(elapsedMs / this.durationMs);
    const at = elapsedMs - loop * this.durationMs;
    if (this.loop !== loop || at < this.lastTime) {
      this.reset();
      this.latest = {};
      this.index = 0;
    }
    const frames = this.recording.frames;
    while (this.index < frames.length && frames[this.index].t * 1000 <= at) {
      const record = frames[this.index++];
      this.latest[record.service] = record;
      this.observe(record);
    }
    this.loop = loop;
    this.lastTime = at;
    return this.latest;
  }
}

async function packagedText(path) {
  const response = await fetch(path, {mode:'same-origin', redirect:'error', credentials:'omit'});
  if (!response.ok) throw new Error('패키지 데이터 로딩 실패');
  return response.text();
}

export async function startProjection(engine) {
  const host = window.__carProjection.snapshot();
  const surface = document.createElement('main');
  surface.id = 'car-map';
  surface.setAttribute('aria-label','녹화 지도');
  document.body.replaceChildren(surface);
  const state = {ready:false,frame:0,error:null,source:'replay',replayId:'map-demo',loop:0,
    replayTimeMs:null,modelFrameId:null,modelTimeMs:null,submittedAtMs:null,mapMeshes:0,
    drawCalls:0,triangles:0,dark:host.dark !== false};
  let elapsedMs = 0;
  let startedAt = null;
  let lastDraw = -Infinity;
  let raf = 0;
  let replay, world, road, path, ego, map;
  let generation = 0;
  let geometry = null;
  let travel = 0;
  let motionTime = null;
  let speed = 0;
  let viewport;
  const lanes = new LaneDisplay();

  function updateViewport() {
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (!(width > 0 && height > 0)) return;
    viewport = projectionViewport(host,width,height);
    Object.assign(state,viewport,{widthCss:width,heightCss:height,
      dpi:Number.isFinite(host.dpi) && host.dpi > 0 ? host.dpi : null});
    if (!world || !viewport.safe) return;
    const r = viewport.safe;
    const w = r.right-r.left, h = r.bottom-r.top;
    // Render edge to edge. The host-owned areas crop the sides of the map;
    // the stable visible area gets the original chase camera's framing.
    world.camera.fov = engine.projectionFov(w,h);
    world.camera.setViewOffset(w,h,-r.left,-r.top,width,height);
    world.camera.updateProjectionMatrix();
    world.placeCamera();
  }

  function update(parameters) {
    if (!parameters || typeof parameters !== 'object') return;
    for (const key of ['widthPx','heightPx','visible','stable','dpi']) {
      if (Object.hasOwn(parameters,key)) host[key] = parameters[key];
    }
    if (typeof parameters.dark === 'boolean') {
      host.dark = parameters.dark;
      state.dark = host.dark;
      const name = host.dark ? 'dark' : 'light';
      document.documentElement.dataset.theme = name;
      const colors = engine.themes[name];
      world?.setTheme(colors);
      road?.setTheme(colors);
      path?.setTheme(colors);
      ego?.setTheme(colors);
    }
    if (Number.isFinite(parameters.seekMs) && parameters.seekMs >= 0) {
      elapsedMs = parameters.seekMs;
      replay?.rewind();
      startedAt = null;
      lastDraw = -Infinity;
    }
    updateViewport();
  }

  function cancel() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (startedAt !== null) elapsedMs += Math.max(0,performance.now()-startedAt);
    startedAt = null;
    lastDraw = -Infinity;
  }

  function fail() {
    generation++;
    cancel();
    state.ready = false;
    state.error = '3D 녹화 지도를 표시할 수 없습니다.';
  }

  function draw(timestamp) {
    raf = 0;
    if (document.hidden || state.error || !replay) return;
    if (startedAt === null) startedAt = timestamp;
    if (viewport?.safe && timestamp-lastDraw >= 1000/30-1) {
      try {
        const dt = Number.isFinite(lastDraw) ? Math.min(.1,(timestamp-lastDraw)/1000) : 1/30;
        const samples = replay.sample(elapsedMs+Math.max(0,timestamp-startedAt));
        const at = replay.lastTime;
        const car = engine.carState(samples.carState?.decoded);
        const model = samples.modelV2;
        const nav = samples.carrotNavi;
        const pose = mapPose(nav?.decoded,at-(nav?.t??-Infinity)*1000,null,Infinity,car?.vEgo);
        const painted = lanes.paint(geometry,at);
        road.update(painted,dt,geometry);
        road.setTravel(travel+speed*Math.max(0,at-(motionTime??at))/1000,speed,dt);
        path.setEngaged(!!samples.selfdriveState?.decoded.enabled);
        path.update(geometry?.path,null,dt,travel);
        ego.night = state.dark;
        ego.update(car,dt,at,{left:car?.leftBlinker,right:car?.rightBlinker});
        map.update({enabled:true,pose,now:timestamp,dt,low:true,theme:state.dark?'dark':'light',trackPassage:false});
        world.placeCamera();
        if (world.render()) {
          state.frame++;
          state.mapMeshes = map.meshes.size;
          state.ready = !!model && !!pose && map.placed.visible;
          state.loop = replay.loop;
          state.replayTimeMs = at;
          state.modelTimeMs = model ? model.t*1000 : null;
          state.modelFrameId = model?.decoded.frameId ?? null;
          state.submittedAtMs = performance.now();
          state.drawCalls = world.info.calls;
          state.triangles = world.info.triangles;
        }
        lastDraw = timestamp;
      } catch (error) {
        console.error('[projection]',error);
        fail();
        return;
      }
    }
    raf = requestAnimationFrame(draw);
  }

  function resume() {
    if (!raf && !state.error && replay && !document.hidden) raf = requestAnimationFrame(draw);
  }

  window.__carProjection = {update, snapshot:()=>({...state})};
  update(host);
  window.addEventListener('pagehide',cancel);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',()=>document.hidden?cancel():resume());
  try {
    const theme = engine.themes[state.dark?'dark':'light'];
    world = new engine.World(surface,theme,{interactive:false});
    world.setMaxDpr(1);
    world.setEgoLength(engine.vehicle.length);
    world.setParked(false,true);
    world.setReverse(false,true);
    const resize = new ResizeObserver(updateViewport);
    resize.observe(surface);
    world.renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      fail();
    });
    updateViewport();
    road = new engine.Road(world,theme);
    road.setFlowEnabled(false);
    road.setLevel(1);
    path = new engine.PathRibbon(world,engine.accent,theme);
    path.setLevel(1);
    ego = new engine.Ego(world,theme);
    ego.setSceneLevel(1);
    map = new SceneryMapLayer(engine.mapEngine,world.scene,{showStatus:false});
    const ticket = generation;
    const [raw, geojson, vehicle] = await Promise.all([
      packagedText('./demo/map-demo.ndjson'),
      packagedText('./demo/map-demo.geojson'),
      engine.loadVehicle('./models/'+engine.vehicle.file,'ego'),
    ]);
    if (generation !== ticket) return;
    ego.setTemplate(vehicle,engine.vehicle);
    ego.setColor('#f0efeb');
    map.use(parseSceneryMap(geojson),'demo');
    replay = new ProjectionReplay(engine.parseReplay(raw), record => {
      if (record.service === 'modelV2') {
        geometry = engine.roadGeometry(record.decoded);
        lanes.observe(geometry,record.t*1000);
      } else if (record.service === 'carState') {
        const next = record.t*1000;
        if (motionTime !== null) travel += speed*(next-motionTime)/1000;
        motionTime = next;
        speed = Math.max(0,record.decoded.vEgo || 0);
      }
    }, () => {
      lanes.reset();
      map.resetPose();
      motionTime = null;
      travel = speed = 0;
      geometry = null;
    });
    resume();
  } catch (error) {
    console.error('[projection]',error);
    fail();
  }
}
