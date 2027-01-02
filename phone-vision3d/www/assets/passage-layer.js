import * as geometry from './generated/passage.js';
import { passageKinds } from './passage-tags.js';

export function fixGap(a,b) {
  return 111320*Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos(a.lat*Math.PI/180));
}

const kindNames = {4: '터널', 5: '지하차도', 6: '절개지'};

// Distance is integrated from both received carState endpoints, independently of render FPS.
export class PassageMotion {
  constructor() { this.reset(); }
  reset() {
    this.epoch = (this.epoch || 0) + 1;
    this.last = null;
  }
  observe(speed, now) {
    if (!Number.isFinite(speed) || speed < 0 || speed > 50) {
      this.reset();
      return;
    }
    const dt = now - this.last?.at;
    if (!(dt >= 0 && dt < 1000)) this.reset();
    const metres = this.last ? this.last.metres + (this.last.speed + speed) * .0005 * dt : 0;
    this.last = {speed, at: now, epoch: this.epoch, metres};
  }
  at(now) {
    return this.last && now >= this.last.at && now - this.last.at < 1000 ? this.last : null;
  }
}

export function passageYawRate(pose, age) {
  if (!(age >= 0 && age < 250 && pose?.inputsOK && pose.posenetOK && pose.sensorsOK)) return NaN;
  const tilt = pose.orientationNED;
  const gyro = pose.angularVelocityDevice;
  if (!tilt?.valid || !gyro?.valid || !(Math.abs(tilt.x) <= .6 && Math.abs(tilt.y) <= .6)) return NaN;
  if (![tilt.xStd, tilt.yStd, gyro.yStd, gyro.zStd].every(s => s >= 0 && s <= .12 && Number.isFinite(s))) return NaN;
  const yaw = (gyro.y * Math.sin(tilt.x) + gyro.z * Math.cos(tilt.x)) / Math.cos(tilt.y);
  return Math.abs(yaw) <= 1.2 ? yaw : NaN;
}

// Cross-section in local metres. Only mapped tunnels receive a rounded crown.
export function crown(kind, half, u) {
  return kind === passageKinds.tunnel
    ? 4.7 + Math.min(2.3, half * .35) * (1 - u*u) : 4.7;
}

// Fixed near-field cuts avoid retessellating every bay as a portal moves.
// 2 rear + 18 close + 10 distant bays fit the original 3600 vertices.
export function nextLiningCut(x,end) {
  if (x < -12) return Math.min(end,x < -18 ? -18 : -12);
  if (x < 42) return Math.min(end,3*(Math.floor(x/3)+1));
  // Integer fifths prevent an extra near-zero slice at a fractional cut.
  let i=Math.max(1,Math.floor((x-42)*5/42)+1);
  if ((210+42*i)/5<=x) i++;
  return Math.min(end,(210+42*i)/5);
}

export class PassageLayer {
  constructor(engine, scene) {
    this.badge = document.getElementById('passageStatus');
    this.material = new engine.BasicMaterial({color: '#758998', vertexColors:true, transparent:true, side:2, forceSinglePass:true});
    const shape = new engine.Geometry();
    this.positions = new engine.Attribute(new Float32Array(3600 * 3), 3);
    this.tints = new engine.Attribute(new Float32Array(this.positions.array.length), 3);
    shape.setAttribute('color', this.tints);
    this.coords = new engine.Attribute(new Float32Array(this.positions.array.length), 3);
    shape.setAttribute('lining', this.coords);
    this.portalSpan = {value:0};
    this.daylight = {value:0};
    this.fixture={value:1};
    this.material.onBeforeCompile = shader => {
      shader.uniforms.portalSpan = this.portalSpan;
      shader.uniforms.portalDay = this.daylight;
      shader.uniforms.fixtureContrast=this.fixture;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lining; varying vec3 vLining;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLining = lining;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float portalSpan, portalDay, fixtureContrast; varying vec3 vLining;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        // Sheet normals point out of the tunnel. Never show the outer skin
        // between a high orbit camera and the vehicles it is looking at.
        if (vLining.z > 1.5 && gl_FrontFacing) discard;
        if (vLining.z < -2.5) {
          vec3 grass=mix(vec3(.028,.053,.037),vec3(.23,.34,.135),portalDay);
          diffuseColor.rgb=grass*(.7+.36*vLining.y+.08*sin(vLining.x*.86));
        } else if (vLining.z < -1.5) {
          float y = vLining.y;
          float cap = smoothstep(.84,.96,y);
          float stepAt = abs(fract(vLining.x/4.5+.5)-.5);
          float seam = (1.-smoothstep(.006,.018+fwidth(stepAt),stepAt))*(1.-smoothstep(.1,.3,fwidth(vLining.x)));
          diffuseColor.rgb *= (.28 + .52*y + .63*cap)*(1.-.26*seam);
        } else if (vLining.z < -.5) diffuseColor.rgb *= .14;
        if (vLining.z > .5) {
          float station = abs(fract(vLining.x / 9.0)-.5);
          float edge = abs(vLining.y);
          float mouth = min(vLining.x,portalSpan-vLining.x);
          float daylight = portalDay*(1.-smoothstep(0.,28.,max(0.,mouth)));
          float skylight=portalDay*(1.-smoothstep(0.,9.,max(0.,mouth)));
          float spread = clamp(fwidth(vLining.x)/9.,.001,.45);
          float clarity = (1.-smoothstep(.12,.45,spread))*fixtureContrast;
          float pool = mix(.46,1.-smoothstep(.0,.46,station),clarity);
          float bandAA=min(.18,.5*fwidth(edge));
          float stripe = (1.-smoothstep(.10-bandAA,.14+bandAA,abs(edge-1.05)))*(1.-smoothstep(.08,.18,bandAA));
          // Conserve average illumination when a pixel spans several fixtures.
          float phase=mix(.25,station,clarity);
          float lamps = mix(.29,1.-smoothstep(.13-.4*spread,.16+.4*spread,station),clarity);
          // Light falloff at the first lining panels, fixed to both portals.
          float apron=smoothstep(0.,3.,mouth)*(1.-smoothstep(4.,17.,mouth));
          float frameWidth=max(.008,fwidth(vLining.x));
          float lip=(1.-smoothstep(.09,.13+frameWidth,abs(mouth-.6)))
            *(1.-smoothstep(.15,.85,frameWidth));
          diffuseColor.rgb*=1.-.21*lip;
          diffuseColor.rgb+=vec3(.046,.05,.054)*apron*portalDay;
          float lampHalo=1.-smoothstep(.02,.19+bandAA,abs(edge-.54));
          float lamp = lamps*(1.-smoothstep(.023,.04+min(.04,fwidth(edge)),abs(edge-.54)));
          if (vLining.z > 1.5) {
            if (vLining.z>2.5) {
              // Transverse recessed beams on the flat ceiling only.
              float seam=1.-smoothstep(.022,.024+max(.01,fwidth(vLining.x)/9.),.5-station);
              diffuseColor.rgb *= 1.-.28*seam*(1.-smoothstep(.3,1.6,fwidth(vLining.x)));
            }
            // Shallow transverse arch joints with a lit leading edge.
            float ribDistance=abs(fract(vLining.x/6.+.5)-.5)*6.;
            float ribFade=1.-smoothstep(.12,.85,frameWidth);
            float archJoint=(1.-smoothstep(.045,.065+frameWidth,ribDistance))*ribFade;
            float archTrim=(1.-smoothstep(.035,.06+frameWidth,abs(ribDistance-.145)))*ribFade;
            if(vLining.z<2.5) diffuseColor.rgb*=1.-.24*archJoint+.095*archTrim;
            // Two recessed conduits bracket the light rows. Fade at subpixel size.
            float groove = (1.-smoothstep(.009,.018+fwidth(edge),abs(edge-.76)))*clarity;
            diffuseColor.rgb *= 1.-.32*groove;
            diffuseColor.rgb *= .28 + .5*edge + .18*(1.0-phase*2.0);
            diffuseColor.rgb += vec3(.094,.086,.065)*pool*(1.-.55*daylight)*(1.-smoothstep(.04,.34,abs(edge-.54)));
            diffuseColor.rgb += vec3(.085,.081,.068)*lampHalo*pool*(1.-.7*daylight);
            diffuseColor.rgb += vec3(.92,.89,.74)*lamp + vec3(.08,.075,.06)*lamp*(1.0-edge);
          } else {
            diffuseColor.rgb *= (.42 + .58*smoothstep(.0,1.6,edge))*(1.06-.5*phase);
            vec2 tile = vec2(vLining.x/1.5,edge/.55);
            vec2 grid = abs(fract(tile+.5)-.5);
            vec2 aa = max(fwidth(tile),vec2(.001));
            vec2 seam = (1.-smoothstep(vec2(.012),vec2(.014)+aa,grid))*(1.-smoothstep(vec2(.025),vec2(.23),aa));
            diffuseColor.rgb *= 1.-.23*max(seam.x,seam.y);
            float plinth=(1.-smoothstep(.23,.36+bandAA,edge));
            float toe=1.-smoothstep(.018,.051+bandAA,abs(edge-.34));
            diffuseColor.rgb *= 1.-.29*plinth+.12*toe*clarity;
            float sheen = max(0.,1.-abs(edge-2.65)*.51);
            diffuseColor.rgb += vec3(.076,.066,.047)*pool*(1.-.55*daylight)*smoothstep(1.,4.,edge);
            diffuseColor.rgb += vec3(.040,.045,.048)*sheen*sheen*(.3+pool)*(1.-daylight);
            // Shadow where the ceiling meets the wall, lifted near daylight.
            float haunch=smoothstep(3.65,4.7,edge)*(1.-.72*daylight);
            diffuseColor.rgb*=1.-.33*haunch;
            diffuseColor.rgb += stripe * vec3(.17,.19,.20);
            diffuseColor.rgb += stripe * mix(.055,1.0-smoothstep(.02,.04+spread*.4,station),clarity)*vec3(.78,.55,.18);
          }
          // A broad bounce at the bottom of each fixture, merging at distance.
          float bounce = mix(.48,pool,clarity)*(1.-daylight);
          diffuseColor.rgb += bounce*vec3(.036,.032,.024)*smoothstep(.42,1.5,edge);
          diffuseColor.rgb += daylight*vec3(.16,.18,.19)+skylight*vec3(.064,.069,.08);
        }`);
    };
    shape.setAttribute('position', this.positions);
    shape.setDrawRange(0, 0);
    this.mesh = new engine.Mesh(shape, this.material);
    this.mesh.name = "mapped-road-passage";
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.reset();
  }

  use(ways) {
    geometry.clearMap();
    for (const way of ways ?? []) {
      geometry.addWay(passageKinds[way.kind], way.name, way.width, way.lanes,
        way.points.map(p => p[1]), way.points.map(p => p[0]));
    }
    geometry.finishMap();
    this.hasWays = Boolean(ways?.length);
    this.reset();
  }

  reset() {
    geometry.resetPassage();
    this.revision = -1;
    this.returnFix = null;
    this.state = null;
    this.active = false;
    this.independent = false;
    this.mesh.visible = false;
    this.badge.hidden = true;
  }

  update(enabled, pose, motion, yawRate, now, theme) {
    if (!enabled || !this.hasWays) {
      if (this.active) this.reset();
      return null;
    }
    this.active = true;
    // Service 5 can repeat an extrapolated position after an independent provider drops.
    let fixed = !!pose && (!this.independent || pose.source !== 'carrotMan');
    // After a tunnel, a single reflected fix may be on an entirely different road.
    // Hold that outlier briefly, but never pin the scene to a stale tunnel.
    if (fixed && (this.state?.estimated || this.state?.held) && fixGap(this.state,pose)>40) {
      const last=this.returnFix;
      if (!last || now < last.at || fixGap(last,pose)>55) {
        this.returnFix={lat:pose.lat,lon:pose.lon,at:now,receipt:pose.receipt};
        fixed=false;
      } else if (now-last.at<300 || (Number.isFinite(last.receipt) &&
          pose.source==="gpsLocationExternal" && !(pose.receipt>last.receipt))) {
        // Extrapolating one GPS sample for several frames is not a second fix.
        fixed=false;
      }
    } else this.returnFix=null;
    // Keep the corroborated anchor throughout the 500 ms blend. Clearing
    // it on the first accepted frame would restart the gate on every tick.
    const kind = geometry.updatePassage(fixed, pose?.lat ?? NaN, pose?.lon ?? NaN,
      pose?.heading ?? NaN, motion?.speed ?? NaN, yawRate, now, motion?.epoch ?? 0, motion?.metres ?? NaN);
    if (!kind || !geometry.hasTrack()) {
      this.returnFix=null;
      if (fixed) this.independent = false;
      this.state = null;
      this.badge.hidden = true;
      this.mesh.visible = false;
      return null;
    }
    const estimated = geometry.passageEstimated();
    const held = geometry.passageHeld();
    const recovering = geometry.passageRecovering();
    if (fixed && !recovering) this.returnFix=null;
    const entry = geometry.passageEntry();
    const exit = geometry.passageExit();
    const inside = kind !== passageKinds.cutting && entry < 0 && exit > 0;
    // This flag describes the last confirmed interior and persists across the bounded gap.
    const confirmedInside = fixed && !recovering && !estimated ? inside : !!this.state?.confirmedInside;
    if (fixed && !recovering && !estimated) this.independent = inside && pose.source !== 'carrotMan';
    const lossMs = geometry.passageLossMs();
    const lossStart = !fixed ? now - lossMs : recovering ? this.state?.lossStart ?? null : null;
    const state = {kind, name: geometry.passageName(), entry, exit, estimated, held, recovering,
      // The last confirmed fix stays inside for position recovery. Only
      // keep the visual roof effects while the model still covers the ego.
      confirmedInside, interiorLighting: confirmedInside && exit>0, lat: geometry.passageLat(), lon: geometry.passageLon(), heading: geometry.passageHeading(),
      alpha: geometry.passageAlpha(), lossStart};
    this.state = state;
    if(this.daylight) this.daylight.value = theme==='light' ? 1 : .08;
    const revision = geometry.sceneRevision();
    if (revision !== this.revision) {
      this.draw(kind, entry, exit);
      this.revision = revision;
    }
    this.material.color.set(theme === 'light' ? '#7f888b' : '#577081');
    this.material.opacity = state.alpha;
    this.mesh.visible = state.alpha > 0;
    const label = structureLabel(kind,state.name);
    const past = exit<=0 && confirmedInside && (held || estimated || recovering);
    const distance = past ? '출구 통과 추정' : entry > 0 ? '입구 ' + Math.round(entry) + ' m' : '출구까지 ' + Math.max(0, Math.round(exit)) + ' m';
    const tracking = recovering ? ' · 위치 복귀 중' : held ? ' · 위치 고정' : estimated && !past ? ' · 위치 추정' : '';
    const text = label + ' · ' + distance + tracking + (lossMs > 0 ? ' · 신호 끊김 ' + Math.floor(lossMs / 1000) + '초' : '');
    if (this.badge.textContent !== text) this.badge.textContent = text;
    // A cutting is only drawn. A tunnel is named once it is near enough to matter.
    // Keep the rear portal in the scene without counting down to a passed exit.
    this.badge.hidden = kind === passageKinds.cutting || entry > 600 || (exit <= 0 && !past);
    return state;
  }

  // An open cross-section keeps the car, path and detected vehicles in view.
  // The cap and walls share the projected centreline and measured OSM width.
  preview(profile,theme) {
    const {entry,exit} = profile;
    this.active = true;
    if(this.daylight) this.daylight.value = theme==='light' ? 1 : .08;
    const kind = profile.underpass ? passageKinds.underpass : passageKinds.tunnel;
    this.draw(kind,entry,exit,profile);
    this.material.color.set(theme === 'light' ? '#7f888b' : '#577081');
    // Show the opening through the haze before announcing it. The
    // junction at 960 m still needs the merge notice until we pass it.
    const fade=profile.underpass?Math.min(1,Math.max(0,(126-entry)/30)):1;
    this.material.opacity = fade*fade*(3-2*fade);
    this.mesh.visible = true;
    this.badge.hidden = exit <= 0 || (profile.underpass && entry>34);
    const text = (profile.garage ? '모의 지하주차장 · ' : profile.underpass ? '모의 지하차도 · ' : '모의 터널 · ') + (entry>0 ? '입구 '+Math.round(entry) : '출구까지 '+Math.max(0,Math.round(exit))) + ' m';
    if(this.badge.textContent!==text) this.badge.textContent=text;
    return this.state = {kind,entry,exit,alpha:1,confirmedInside:entry<=0 && exit>=0,interiorLighting:entry<=0 && exit>0};
  }

  draw(kind, entry, exit, profile=null) {
    if(this.portalSpan) this.portalSpan.value = Math.max(0,exit-entry);
    const start = Math.max(-24, entry);
    const end = Math.min(126, exit);
    const width = profile?.garage ? 3.55 : profile ? 6.8 : geometry.widthMetres() / 2;
    const covered = kind !== passageKinds.cutting;
    const height = profile?.garage ? 3.1 : covered ? 4.7 : 2.4;
    let i = 0;
    const steps = kind === passageKinds.tunnel ? (this.low ? 6 : 12) : 1;
    const vertex = (v, offset, surface, tone) => {
      this.coords.setXYZ(i, -v[2]-entry, offset, surface);
      this.tints.setXYZ(i, tone,tone,tone);
      this.positions.setXYZ(i++, v[0],v[1],v[2]);
    };
    const writeQuad = (a, b, c, d, tone = 1, surface = 0, lo = 0, hi = 0) => {
      vertex(a,lo,surface,tone); vertex(b,hi,surface,tone); vertex(c,hi,surface,tone);
      vertex(a,lo,surface,tone); vertex(c,hi,surface,tone); vertex(d,lo,surface,tone);
    };
    const cross = x => {
      const center = profile ? profile.center(x) : -geometry.centerLeft(x);
      const floor = profile ? 0 : geometry.floorHeight(x);
      const lip = covered ? 0 : 1.4;
      return [[center-width, floor, -x], [center-width-lip, floor+height, -x],
        [center+width+lip, floor+height, -x], [center+width, floor, -x]];
    };
    if (start < end) {
      let a = cross(start);
      for (let x = start; x < end;) {
        x = profile ? Math.min(end,x+5) : nextLiningCut(x,end);
        const b = cross(x);
        const wall = covered ? 1 : 0;
        writeQuad(a[0], a[1], b[1], b[0],1,wall,0,height);
        writeQuad(a[3], a[2], b[2], b[3],1,wall,0,height);
        if (covered) {
          // Below measured asphalt but above the landscape, including the
          // short stretch behind the vehicle visible in a tall viewport.
          const bed = point => [point[0],-.012,point[2]];
          writeQuad(bed(a[0]),bed(a[3]),bed(b[3]),bed(b[0]),1,-1);
          const roof = (section,u) => [section[0][0]+width*(1+u),
            section[0][1]+crown(kind,width,u),section[0][2]];
          let left = a[1], right = b[1];
          for(let j=1;j<=steps;j++){
            const u=2*j/steps-1;
            const top=roof(a,u), far=roof(b,u);
            writeQuad(left,top,far,right,1,kind===passageKinds.underpass ? 3 : 2,u-2/steps,u);
            left=top; right=far;
          }
          // A single sloped face per side keeps the worst case within 3600 vertices.
          const toe=(v,side)=>[v[0]-side*.23,v[1]+.015,v[2]];
          const cap=(v,side)=>[v[0]-side*.085,v[1]+.76,v[2]];
          for(const side of [-1,1]) {
            const k=side<0?0:3;
            writeQuad(toe(a[k],side),cap(a[k],side),cap(b[k],side),toe(b[k],side),1,-2,0,1);
          }
        }
        a = b;
      }
      if (covered) for (const x of [entry, exit]) {
        if (x < -24 || x > 126) continue;
        const center = profile ? profile.center(x) : -geometry.centerLeft(x), floor = profile ? 0 : geometry.floorHeight(x);
        const depth = Math.min(.85, (exit-entry)/3) * (x === entry ? 1 : -1);
        const rim = (u,outer=0,z=0) => [center + (width+outer)*u, floor+crown(kind,width,u)+outer, -x-z];
        const crest = floor + crown(kind,width,0) + .96;
        // Only the synthetic route has known embankments. Live terrain
        // outside a portal cannot be inferred from the tunnel tag.
        const hill = profile && kind===passageKinds.tunnel;
        const topEdge = u => [center+(width+.58)*u,crest,-x];
        for (let j=0;j<steps;j++) {
          const u=2*j/steps-1, v=2*(j+1)/steps-1;
          writeQuad(rim(u),rim(v),rim(v,.58),rim(u,.58),1.45);
          writeQuad(rim(u,.58),rim(v,.58),topEdge(v),topEdge(u),.94);
          // The continuous ceiling already covers the inside of this lip.
          if (!hill) writeQuad(rim(u,.58),rim(v,.58),rim(v,.58,depth),rim(u,.58,depth),1.8);
        }
        for(const side of [-1,1]) {
          const base=[center+side*width,floor,-x];
          const outer=[base[0]+side*.58,floor,-x];
          const shoulder = outer[0]+side*(kind===passageKinds.underpass ? .74 : 1.35);
          writeQuad(outer,[shoulder+side*.7,floor,-x],[shoulder,crest,-x],topEdge(side),.83);
          writeQuad(base,outer,rim(side,.58),rim(side),1.28);
          // Flare outside the opening, without extending into the observed lane.
          const box=kind===passageKinds.underpass;
          if(box && profile?.underpass){
            // End the right approach wall before the merge lane. Follow
            // the same centre as the road, including the exit bend.
            const direction=x===entry?-1:1;
            const reach=direction<0?32:22;
            const wall=(d,h)=>{
              const z=x+direction*d;
              const ratio=d/reach;
              const edge=profile.center(z)+side*(width+1.32+ratio*1.25);
              return [edge+side*.32*h,.015+h*(.24+(crest-.24)*(1-ratio)),-z];
            };
            for(let k=0;k<8;k++){
              const a=k*reach/8,b=(k+1)*reach/8;
              const ha=wall(a,1),hb=wall(b,1);
              writeQuad(wall(a,0),ha,hb,wall(b,0),.98,-2,0,1);
              writeQuad(ha,[ha[0]+side*.45,ha[1],ha[2]],[hb[0]+side*.45,hb[1],hb[2]],hb,1.45);
            }
            const lip=(d,h)=>[center+side*d,crest+h,-x];
            writeQuad(lip(0,0),lip(0,.72),lip(36,.72),lip(36,0),1.17,-2,0,1);
            writeQuad(lip(width+1.32,0),lip(width+1.32,-crest),lip(36,-crest),lip(36,0),.7,-3,0,1);
            continue;
          }
          const wing=[shoulder+side*(box?2.8:3.8),floor,-x+(x===entry?1:-1)*(box?6:2.4)];
          const head=[wing[0],floor+(box ? .58:1.12),wing[2]];
          writeQuad([shoulder+side*.7,floor,-x],[shoulder,crest,-x],head,wing,.95,-2,0,1);
          const back=v=>[v[0]+side*.38,v[1],v[2]];
          const high=[shoulder,crest,-x];
          writeQuad(high,back(high),back(head),head,1.48);
          if (hill) {
            const away=depth>0 ? -1 : 1;
            const ridge=[center+side*10,crest+(side===1?3:4),-x+away*6];
            const summit=[center,crest+4.8,-x+away*8];
            const foot=[center+side*25,floor,-x+away*4];
            const flank=[center+side*17,crest-.3,-x+away*5];
            writeQuad(topEdge(0),summit,ridge,high,1,-3,0,1);
            writeQuad(high,ridge,flank,head,1,-3,0,1);
            writeQuad(head,flank,wing,wing,1,-3,.4,1);
            writeQuad(wing,flank,foot,foot,1,-3,0,1);
            // The existing concrete wing joins this slope.
          }
          // The wing covers the outer return of the entrance jamb.
        }
      }
    }
    // Only the visible prefix changed. Offscreen updates may accumulate before a render.
    for (const attr of [this.coords,this.tints,this.positions]) {
      attr.clearUpdateRanges();
      if (i) {
        attr.addUpdateRange(0,i*3);
        attr.needsUpdate = true;
      }
    }
    this.mesh.geometry.setDrawRange(0, i);
  }
}

// x/y are road-relative coordinates of the portals. Maintain a separate
// envelope for the eye adapting and the shadow cast on the road itself.
export function portalLight(window, passage, dt) {
  const valid = passage && passage.kind !== passageKinds.cutting &&
    Number.isFinite(passage.entry) && Number.isFinite(passage.exit) &&
    passage.exit > passage.entry && passage.entry < 150 && passage.exit > -25;
  const mix = 1-Math.exp(-Math.min(.1,Math.max(0,dt))*5);
  if (valid) {
    window.x=passage.entry;
    window.y=passage.exit;
  }
  window.z+=((valid ? Math.min(1,Math.max(0,passage.alpha ?? 1)) : 0)-window.z)*mix;
  if (window.z < .001 && !valid) window.z=0;
  return valid && passage.confirmedInside ? portalExposure(passage.exit) : 0;
}


export function structureLabel(kind,name){
  const type=kindNames[kind]||"";
  const title=String(name||"").trim();
  if (!title || title===type) return type;
  const full=title.includes(type) ? title : type+" "+title;
  return full.length<=16 ? full : full.slice(0,15)+"…";
}

// Zero slope at either end keeps exposure steady as a portal enters/leaves view.
export function portalExposure(remaining) {
  const x=Math.max(0,Math.min(1,remaining/18));
  return x*x*(3-2*x);
}

// The eye starts adapting earlier at speed. Do not brighten an estimated
// exit until the tunnel interior has actually been confirmed.
export function portalAdapt(eye,passage,speed){
 // A daytime entry opens gradually over the first few metres. Never
 // brighten an unconfirmed or dead-reckoned entrance.
 if (passage?.confirmedInside && !passage.estimated && !passage.recovering &&
     Number.isFinite(passage.entry) && passage.entry<=0 && passage.entry>-10) {
   eye*=.68+.32*portalExposure(-passage.entry*1.8);
 }
 if(!passage?.confirmedInside || passage.estimated || passage.recovering ||
    !Number.isFinite(passage.exit) || !(speed>12))return eye;
 // Ramp the additional lead distance in gently at the speed threshold.
 const advance=Math.min(18,(speed-12)*.9)*portalExposure((speed-12)*3);
 const weight=portalExposure((speed-12)*3);
 return eye*(1-.45*weight*(1-portalExposure(passage.exit*18/(18+advance))));

}

// Fade the outside grass colour into the raised concrete shoulder only on
// the part covered by the tunnel. Do not paint the open road past the exit.
export function enclosedVerge(span,distance){
  if(!(span.z>0 && distance>=span.x && distance<=span.y))return 0;
  const u=Math.min(1,(distance-span.x)/4,(span.y-distance)/4);
  return u*u*(3-2*u)*Math.min(1,span.z);
}
