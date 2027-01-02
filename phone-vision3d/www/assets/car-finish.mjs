// Light on the cars around: the sky in paint and glass, and shade towards the road.
// Three short terms in the shader that runs anyway: no texture, no second pass.

// Reuse the same contact texture on different wheelbases. The 4x4
// vertices lie at the four texture borders and tyre patch centres.
export function fitContact(plane,sites,length,width) {
  if (sites?.length!==4) return false;
  const xs=sites.map(s=>s.x), zs=sites.map(s=>s.z);
  const left=Math.min(...xs), right=Math.max(...xs);
  const front=-Math.min(...zs)-length/2, rear=-Math.max(...zs)-length/2;
  if (!(left<0 && right>0 && -left<=width/2 && right<=width/2 &&
        front>0 && rear<0 && front<length/2 && -rear<length/2)) return false;
  const {position,uv}=plane.attributes;
  const x=[-(width+.7)/2,left,right,(width+.7)/2];
  const y=[(length+.9)/2,front,rear,-(length+.9)/2];
  for(let row=0;row<4;row++) for(let col=0;col<4;col++) {
    const index=row*4+col;
    if ((row===0||row===3) && (col===0||col===3)) continue;
    position.setXY(index,x[col],y[row]);
    uv.setXY(index,[0,.145,.855,1][col],[1,.755,.245,0][row]);
  }
  return true;
}

const finishes = {
  lens: `
    diffuseColor.rgb *= .7+.3*smoothstep(-.3,.65,vCarUp);`,
  rubber: `
    // Use instance space so the tyre's contact shade does not spin.
    float wheelY = vCarHeight;
    diffuseColor.rgb *= .58+.42*smoothstep(.015,.24,wheelY);`,
  // Upright and low panels get less light than the roof. At a flat angle paint mirrors the sky.
  paint: `
	diffuseColor.rgb *= mix(.46, 1.0, smoothstep(.12, .95, vCarHeight)) * mix(.74, 1.0, smoothstep(.05, .85, vCarUp));`,
  glass: `
    // Road-facing glass is darker than glass facing the sky.
    diffuseColor.rgb *= mix(.68, 1.0, smoothstep(-.15,.65,vCarUp)) * mix(.76,1.,smoothstep(.91,1.47,vCarHeight));`,
};
const mirrors = {
  lens: `
    // The lens catches skylight without simulating a brake event.
    float lensRim=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
    float lensDetail=1.-smoothstep(.028,.095,fwidth(vCarHeight));
    float lensFlute=cos(164.*vCarHeight)*lensDetail;
    diffuseColor.rgb*=1.+lensFlute*.075;
    totalEmissiveRadiance *= .91+.09*smoothstep(.32,.68,vCarHeight);
    totalEmissiveRadiance += carSky*.035*vInstOpacity*lensRim*lensRim;`,
  rubber: `
    float tyreBelt = smoothstep(.06,.19,vCarHeight)*(1.-smoothstep(.19,.38,vCarHeight));
    diffuseColor.rgb *= .92+.12*tyreBelt;
    diffuseColor.rgb*=1.-.09*(1.-smoothstep(.025,.24,abs(vCarUp)));
    float rubberRim=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
    totalEmissiveRadiance+=carSky*vInstOpacity*.028*rubberRim*rubberRim*smoothstep(.06,.34,vCarHeight);`,
  paint: `
	// Painted rocker panels pick up a soft ground shadow with a narrow upper edge.
    float rocker=1.-smoothstep(.025,.14,abs(vCarHeight-.37));
    diffuseColor.rgb *= 1.-.19*rocker*(1.-smoothstep(.1,.65,abs(vCarUp)));
    // A narrow shoulder reflection follows the view, even on flat body panels.
    vec3 reflected = reflect(-normalize(vViewPosition), normal);
    float paintDetail=1.-smoothstep(.045,.21,fwidth(vCarHeight));
    float sillGlint = paintDetail*(1.0-smoothstep(.01,.11,abs(vCarHeight-.79))) * (1.-smoothstep(.1,.52,abs(vCarUp)));
    totalEmissiveRadiance += carSky * vInstOpacity * sillGlint * .060;
    float paintAngle=dot(reflected,viewMatrix[1].xyz);
    float groundTint=(1.-smoothstep(-.22,.02,paintAngle))*smoothstep(.22,.68,vCarHeight);
    totalEmissiveRadiance+=groundTint*vec3(.010,.012,.015)*vInstOpacity;
    float skyLineDetail=paintDetail*(1.-smoothstep(.012,.095,abs(paintAngle-.31)));
    totalEmissiveRadiance += carSky*vInstOpacity*skyLineDetail*.042*smoothstep(.45,.96,vCarHeight);
    float shoulder = 1.0 - smoothstep(.015,.16,abs(paintAngle-.12));
    float carEdge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
	totalEmissiveRadiance += carSky * vInstOpacity * (carEdge * .34 + shoulder * .085) * smoothstep(.3, .9, vCarHeight);`,
  glass: `
	vec3 carBounce = reflect(-normalize(vViewPosition), normal);
	float horizon = dot(carBounce,viewMatrix[1].xyz);
    // Graduated sun strip follows the top part of the glazing.
    float glassBase=1.-smoothstep(.86,1.08,vCarHeight);
    diffuseColor.rgb *= mix(vec3(1.),vec3(.73,.8,.86),glassBase);
    float upperTint = smoothstep(1.24,1.75,vCarHeight);
    diffuseColor.rgb *= mix(vec3(1.),vec3(.71,.81,.88),upperTint);
    totalEmissiveRadiance += carSky * vInstOpacity * .075 * upperTint * smoothstep(.0,.5,horizon);
    float softEdge=min(.12,fwidth(horizon));
    float skyline = smoothstep(.045-softEdge,.15,horizon)*(1.-smoothstep(.15,.21+softEdge,horizon));
    skyline *= 1.-.6*smoothstep(.02,.12,softEdge);
    totalEmissiveRadiance += carSky * vInstOpacity * skyline * .086 * smoothstep(.87,1.3,vCarHeight);
    // The ground reflection falls off below the skyline. The outer rim
    // still picks up light at a grazing angle.
    diffuseColor.rgb *= mix(vec3(.58,.64,.69),vec3(1.),smoothstep(-.55,.06,horizon));
    float carBand = 1.0 - smoothstep(.03, .2, abs(horizon - .42));
    float rim = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
	totalEmissiveRadiance += carSky * vInstOpacity * (.20 * smoothstep(-.15, .9, horizon) + .16 * carBand + .14 * rim * rim + .055 * smoothstep(.71,.79,horizon)) * mix(.62, 1.0, smoothstep(.86,1.48,vCarHeight));`,
};

export function carFinish(shader, kind, sky) {
  shader.uniforms.carSky = sky;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vCarHeight;\nvarying float vCarUp;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCarHeight = position.y;\nvCarUp = normal.y;");
  if (kind==="rubber") shader.vertexShader=shader.vertexShader.replace("vCarHeight = position.y;","vCarHeight = (instanceMatrix * vec4(position,1.)).y;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vCarHeight;\nvarying float vCarUp;\nuniform vec3 carSky;")
    .replace("#include <color_fragment>", "#include <color_fragment>" + finishes[kind])
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>" + mirrors[kind]);
}

// Normalised, symmetric footprint. The soft penumbra and tyre contact patches
// share the existing canvas alpha map, calculated just once at startup.
export function contactShade(x,z) {
  const fade = (d,inner) => {
    const u=Math.max(0,Math.min(1,(1-d)/(1-inner)));
    return u*u*(3-2*u);
  };
  const side=Math.abs(x), end=Math.abs(z);
  const body=fade(side,.44)*fade(end,.60);
  const tyre=fade(Math.hypot((side-.63)/.28,(end-.51)/.24),.15);
  // Broaden the contact near the outside shoulder of each tyre.
  const edge=fade(Math.hypot((side-.73)/.21,(end-.51)/.19),.26);
  return Math.min(1,body*(1-.23*side*side)+.32*tyre+.23*edge);
}

// Display-only steering for nearby passenger cars. Wheel sites are front first.
export function axleAngle(speed, yawRear, yawFront, length) {
  const bend = yawFront-yawRear;
  if (!(speed>1 && length>=3 && length<=6 && Math.abs(bend)<.36)) return 0;
  return Math.max(-.13,Math.min(.13,Math.atan(.6*bend))) * Math.min(1,(speed-1)/3);
}

// Approximate Ackermann steering using the model's actual wheel sites.
// Positive yaw turns toward -X. Rear wheels retain their roll axis.
export function frontSteer(central,x,wheelbase) {
  if (!central || !(wheelbase>1 && wheelbase<5)) return central;
  const slope=Math.tan(central);
  return Math.atan(slope/(1+x*slope/wheelbase));
}

// Dampen only rotation. The measured rear bumper, range and brake indication
// stay on the current frame. Never interpolate between opposite directions.
export function trafficYaw(previous,target,dt,length) {
  if (!Number.isFinite(previous) || !(dt>0 && dt<=.15)) return target;
  const delta=target-previous;
  if(Math.abs(delta)>.43) return target;
  const heavy=length>6;
  // Follow decisive cut-ins promptly, still suppress tiny heading changes.
  const turn=Math.min(1,Math.abs(delta)/.09);
  const limit=(heavy ? .68:1.12)*dt;
  return previous + Math.max(-limit,Math.min(limit,delta*(1-Math.exp(-((heavy?8:11)+turn*6)*dt))));
}

// Offset only the soft body component. Preserve tyre contact and leave
// the texture perimeter transparent even on the long side of the penumbra.
export function projectedShade(x,z){
 const contact=contactShade(x,z);
 const body=contactShade(x/(x>0?1:.84),z/(z<0?1:.91));
 const foot=Math.max(0,1-((Math.abs(x)-.71)/.155)**2-((Math.abs(z)-.51)/.128)**2);
 return Math.min(1,.65*contact+.35*body+.24*foot*foot);
}

// Estimate body heading only. Never snap a radar point to a lane centre.
// Require both boundaries to span the entire vehicle and agree on width.
export function laneBodyYaw(car,length,lanes,at,fallback,opposite=false) {
  const rear=car.xf, front=rear+length;
  if(!(rear>=0 && front<65 && length>=1.5 && length<16 && lanes?.length>=3) ||
     car.marker || car.rangeOnly || car.handoff || (car.oncoming && !(opposite && car.observation?.radar)) || car.observation?.lost)return fallback;
  for(let j=1;j<lanes.length;j++){
    const l=lanes[j-1],r=lanes[j];
    if(!(l?.prob>.57 && r?.prob>.57 && l.xf?.length>=2 && r.xf?.length>=2 &&
         l.xf[0]<=rear && r.xf[0]<=rear && l.xf.at(-1)>=front && r.xf.at(-1)>=front))continue;
    const a=at(l,rear),b=at(r,rear);
    if(!(a-b>2.45 && a-b<5.5 && car.yl<a-.24 && car.yl>b+.24))continue;
    const c=at(l,front),d=at(r,front);
    if(!(c-d>2.45 && c-d<5.5 && Math.abs(c-d-(a-b))<.85))continue;
    const heading=Math.atan2((c+d-a-b)*.5,length);
    const diff=heading-fallback;
    if(Math.abs(diff)>.38)return fallback;
    const confidence=Math.min(1,(Math.min(l.prob,r.prob)-.57)/.25);
    const centre=Math.min(1,(Math.min(a-car.yl,car.yl-b)-.24)/.75);
    return fallback+diff*confidence*centre;
  }
  return fallback;
}

// Small low-speed complement to the faster lane-change yaw.
// pvy is relative to our moving frame. Never derive a full heading from it.
export function slowTurn(car,length,road){
 const o=car.observation, v=car.vAbs, y=car.vyl;
 if(!o?.radar || o.lost || o.roadside || car.handoff || car.marker ||
   !(v>1.2 && v<8 && Math.abs(road)<.55 && Math.abs(y)>.18 && y*o.vy>0) ||
   Math.abs(o.vy-y)>1.2)return 0;
 const gain=Math.min(1,(v-1.2)/1.8,(8-v)/5,(Math.abs(y)-.18)/.42);
 const limit=length>6?.055:.085;
 return Math.max(-limit,Math.min(limit,Math.atan2(y,v)*.52))*gain;
}

// The near pool stays centred. Ease toward a bounded lateral cue farther
// forward and return to straight if both boundary samples disappear.
export function beamOffset(distance,centre,end){
 if(!centre || !(distance>2 && end>9))return 0;
 const x=Math.min(distance,end,38);
 const side=centre(x);
 if(!Number.isFinite(side))return 0;
 const limit=.31*(x-2);
 return -limit*Math.tanh(side/limit)*Math.min(1,(x-2)/10)*Math.min(1,(end-9)/9);
}
