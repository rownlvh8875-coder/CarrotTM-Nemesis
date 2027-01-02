// Light on the mapped surroundings: windows on houses and soft shade where things stand on
// the ground. Drawn from the outline and the number of floors only, nothing is loaded.

// Window size as a part of its field, and the width of one field in metres.
const looks = { home: { type: 1, field: 3.6 }, neutral: { type: 1, field: 3.9 }, office: { type: 2, field: 2.6 }, plain: { type: 0, field: 4 } };

/** Fields along a wall of this length: whole ones only, so no window is cut at a corner. */
export function wallFields(facade, metres) {
  const { type, field } = looks[facade] ?? looks.neutral;
  return { type: metres < field * .8 ? 0 : type, count: Math.max(1, Math.round(metres / field)) };
}

// Decorative joints only on mapped noise barriers. At distance the
// panel pattern dissolves instead of producing flickering stripes.
const acousticPanels = `
  if(vFacade.z<-.5){
    vec2 gridWall=abs(fract(vFacade.xy+.5)-.5);
    vec2 pxWall=max(fwidth(vFacade.xy),vec2(.001));
    vec2 seamWall=(1.-smoothstep(vec2(.009),vec2(.014)+pxWall,gridWall))*(1.-smoothstep(vec2(.035),vec2(.22),pxWall));
    float postLip=(1.-smoothstep(.004,.012+pxWall.x,abs(gridWall.x-.023)))*(1.-smoothstep(.012,.085,pxWall.x));
    float panelBase=1.-smoothstep(.035,.28,vFacade.y);
    float ribFoot=1.-smoothstep(.035,.33+pxWall.x,gridWall.x);
    float ribAO=ribFoot*(1.-smoothstep(.06,.34,pxWall.x));
    diffuseColor.rgb*=1.-.12*ribAO-.14*(1.-smoothstep(.08,.88,vFacade.y));
    float panelLip=(1.-smoothstep(.01,.07+pxWall.y,abs(fract(vFacade.y)-.925)))*(1.-smoothstep(.03,.18,pxWall.y));
    diffuseColor.rgb*=1.+.075*panelLip;
    diffuseColor.rgb*=1.-.44*seamWall.x-.18*seamWall.y+.145*postLip-.19*panelBase;
    diffuseColor.a=mix(diffuseColor.a,1.,.34*seamWall.x*diffuseColor.a);
  }`;

export function glassPanels(shader) {
  shader.vertexShader=shader.vertexShader.replace("void main() {","attribute vec3 facade; varying vec3 vFacade; void main() { vFacade=facade;");
  shader.fragmentShader="varying vec3 vFacade;\n"+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n"+acousticPanels);
}

export function addWindows(material, night, detail = { value: 1 }) {
  material.onBeforeCompile = shader => {
    shader.uniforms.windowNight = night;
    shader.uniforms.wallDetail = detail;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute vec3 facade;\nvarying vec3 vFacade;\nvoid main() {\n\tvFacade = facade;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying vec3 vFacade;\nuniform float windowNight;\nuniform float wallDetail;\nvoid main() {")
      .replace("#include <color_fragment>", `#include <color_fragment>
	${acousticPanels}
    if(vFacade.z>.1) diffuseColor.rgb*=mix(.81,1.,smoothstep(.0,.82,vFacade.y));
	if (abs(fract(vFacade.z) - .25) < .1 && vFacade.y < 1.0) {
		// Ground floor with shops: glass from the floor up, and a sign board over each one.
		float wide = vFacade.z > 1.5 ? 3.0 : 2.0, shop = floor(vFacade.x / wide);
		vec2 at = vec2(fract(vFacade.x / wide), vFacade.y), px = max(fwidth(vec2(vFacade.x / wide, vFacade.y)), vec2(.0001));
		float far = smoothstep(.2, .6, max(px.x, px.y));
		vec4 own = fract(sin(shop * vec4(12.9898, 39.346, 63.726, 7.331) + 1.7) * 43758.5453);
		vec2 board = 1. - smoothstep(vec2(.47, .125) - px * .5, vec2(.47, .125) + px * .5, abs(at - vec2(.5, .82)));
		vec2 open = 1. - smoothstep(vec2(.455, .31) - px * .5, vec2(.455, .31) + px * .5, abs(at - vec2(.5, .35)));
		float sign = mix(board.x * board.y, .23, far), glass = mix(open.x * open.y, .56, far);
		vec3 paint = own.x < .2 ? vec3(.16, .38, .30) : own.x < .4 ? vec3(.17, .27, .45) : own.x < .55 ? vec3(.62, .23, .18) : own.x < .7 ? vec3(.80, .60, .26) : own.x < .85 ? vec3(.25, .26, .28) : vec3(.88, .87, .84);
		// Something written, too small to read.
		float bits = step(.35, fract(sin(floor(at.x * 26.0) * 91.7 + shop) * 437.58)) * (1.0 - smoothstep(.01, .05, px.x));
		float text = bits * step(abs(at.x - .5), .12 + .16 * own.y) * step(abs(at.y - .82), .055);
		// Distant shops cover a fraction of one pixel. Filter their colour as
        // well as their geometry to avoid changing the sign each frame.
        vec3 board3 = mix(paint, own.x < .85 ? vec3(.95) : vec3(.2), text * .8);
        board3 = mix(board3,vec3(.46,.44,.41),far);
		float bar = (1.0 - smoothstep(.006, .006 + px.x, abs(fract(at.x * 3.0) - .5) / 3.0)) * (1.0 - far);
		vec3 window = mix(mix(vec3(.30, .34, .38), vec3(.55, .62, .68), at.y * 1.2), vec3(.86), bar * .6);
		// Recessed entrance, upper overhang and reflected daylight on shop glass.
        float door = 1.-smoothstep(.108,.12+px.x,abs(at.x-mix(.21,.79,step(.5,own.w))));
        float overhang = smoothstep(.46,.66,at.y);
        float skyLine = 1.-smoothstep(.02,.12+px.y,abs(at.y-.43-.07*at.x));
        // Recessed shop entrances with a narrow transom, threshold and
        // side jambs. Suppress details smaller than the projected pixel.
        float recess = 1.-smoothstep(.17,.20+px.x,abs(at.x-.5));
        float transom = 1.-smoothstep(.013,.021+px.y,abs(at.y-.54));
        float basePanel = 1.-smoothstep(.05,.16+px.y,at.y);
        float frameDetail = (1.-far)*wallDetail;
        window *= 1.-(.22*door+.27*overhang)*(1.-far);
        window *= 1.-frameDetail*.16*(1.-smoothstep(.09,.27,at.y));
        window *= 1.-frameDetail*(.28*transom+.22*basePanel+.13*recess);
        window += vec3(.06,.065,.07)*frameDetail*recess*step(.5,at.y);
        window += vec3(.066,.08,.09)*skyLine*(1.-windowNight)*(1.-far);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, window, glass), board3, sign);
		float lights = mix(step(own.z, .72),.72,far) * windowNight;
		totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.0), .8 * max(sign, glass));
		totalEmissiveRadiance += lights * (glass * (1.0 - .6 * bar) * mix(vec3(.36, .25, .13), vec3(.24, .26, .27), step(.7, own.w)) * (.45 + .75 * mix(at.y,.5,far)) * (1.-.24*door*(1.-far)) + sign * board3 * .34);
	} else if (vFacade.z > .5) {
		bool apartment = vFacade.z>1.4 && vFacade.z<1.5;
        vec2 size = vFacade.z > 1.5 ? vec2(.43, .33) : (apartment ? vec2(.39,.32) : vec2(.24,.26));
		vec2 blur = max(fwidth(vFacade.xy), vec2(.0001));
		vec2 edge = 1.0 - smoothstep(size - blur * .5, size + blur * .5, abs(fract(vFacade.xy) - .5));
		// Far away single windows would flicker: only their average is left.
		float glass = mix(edge.x * edge.y, 4.0 * size.x * size.y, smoothstep(.25, .7, max(blur.x, blur.y)));
		// Offices tend to light adjoining rooms. Keep distant light density consistent.
        vec2 roomCell = floor(vFacade.xy);
        if (vFacade.z > 1.5) roomCell.x = floor(roomCell.x * .5);
        float lit = step(.58, fract(sin(dot(roomCell, vec2(12.9898, 78.233))) * 43758.5453));
		vec3 pane = mix(vec3(.62, .69, .76), vec3(.55, .6, .68), windowNight);
		float clear = wallDetail * (1.0 - smoothstep(.12, .4, max(blur.x, blur.y)));
		if (clear > .01) {
			vec2 at = fract(vFacade.xy), off = at - .5;
			// The sky in the glass: lighter to the top, a little different in every window.
			float own = fract(sin(dot(floor(vFacade.xy), vec2(39.346, 11.135))) * 24634.6345);
			vec3 sky = mix(vec3(.40, .47, .55), vec3(.74, .84, .93), clamp(at.y * .9 + own * .3 - .1, 0.0, 1.0));
			// Set back into the wall: shade below the upper edge and beside the left one.
			sky *= 1.0 - .38 * smoothstep(size.y - .07, size.y, off.y) - .2 * smoothstep(size.x - .05, size.x, -off.x);
			// Vary blinds per room, fixed to the building and filtered at distance.
            float blindEdge = .53 + .36*own;
            float blind = step(.47,own)*smoothstep(blindEdge-blur.y,blindEdge+blur.y,at.y);
            sky = mix(sky,vec3(.53,.55,.56),blind*.59);
            // Frame between two panes.
			float bar = 1.0 - smoothstep(.012, .012 + blur.x, abs(vFacade.z > 1.5 ? abs(off.x) - .22 : off.x));
			pane = mix(pane, mix(mix(sky, vec3(.95), bar * .7), pane * (1.0 - .3 * bar), windowNight), clear);
			// A ledge below the window, a joint at every floor and a darker foot.
			vec2 sill = 1.0 - smoothstep(vec2(size.x + .03, .018), vec2(size.x + .03, .018) + blur, abs(off + vec2(0.0, size.y + .03)));
			float joint = 1.0 - smoothstep(.014, .014 + blur.y, min(at.y, 1.0 - at.y));
			float foot = 1.0 - smoothstep(.13, .13 + blur.y, vFacade.y);
			diffuseColor.rgb *= 1.0 - clear * (.2 * sill.x * sill.y + .12 * joint + .2 * foot);
		}
		if (apartment && clear>.01) {
            // Shaded balcony slab and vertical bay divisions, fixed to the footprint.
            float floorY = fract(vFacade.y);
            float slab = 1.-smoothstep(.034,.034+blur.y,abs(floorY-.14));
            float shade = smoothstep(.7,.96,floorY);
            float bay = 1.-smoothstep(.018,.018+blur.x,abs(fract(vFacade.x*.5)-.5));
            diffuseColor.rgb *= 1.+clear*(.13*slab-.25*shade-.14*bay);
            float railing = 1.-smoothstep(.013,.013+blur.y,abs(floorY-.36));
            float picket = 1.-smoothstep(.012,.012+blur.x,abs(fract(vFacade.x*4.)-.5)*.25);
            float front = smoothstep(.12,.19,floorY)*(1.-smoothstep(.34,.39,floorY));
            float gate = clear*(1.-smoothstep(.025,.13,blur.x))*step(1.,vFacade.y);
            pane *= mix(vec3(1.),vec3(.79,.9,.96),clear*.7);
            float balconyPost=1.-smoothstep(.018,.029+blur.x,abs(fract(vFacade.x/3.)-.5)*3.);
            float shadeBand=smoothstep(.22,.32,floorY)*(1.-smoothstep(.68,.8,floorY));
            float recessBay=1.-smoothstep(.08,.20+blur.x,abs(fract(vFacade.x/4.)-.5)*4.);
            float apron=smoothstep(.08,.13,floorY)*(1.-smoothstep(.24,.31,floorY));
            diffuseColor.rgb*=1.-gate*(.16*recessBay+.12*apron);
            pane *= 1.-gate*(.42*balconyPost+.085*shadeBand+.15*recessBay);
            pane = mix(pane,vec3(.41,.46,.49),gate*max(railing,.65*picket*front));
            glass *= 1.-gate*.52*railing;
        } else if(abs(vFacade.z-1.1)<.02 && clear>.01) {
            vec2 tile=vFacade.xy*vec2(7.,12.);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 mortar=abs(fract(tile)-.5);
            float closeUp=1.-smoothstep(.012,.05,max(blur.x,blur.y));
            float jointLine=smoothstep(.38,.49,max(mortar.x,mortar.y));
            diffuseColor.rgb*=mix(vec3(1.),vec3(.92,.72,.62)+jointLine*.12,clear*(.43+.57*closeUp));
        } else if (vFacade.z>1.5) {
            float mullion = 1.-smoothstep(.018,.018+blur.x,abs(fract(vFacade.x)-.5));
            float officeSpandrel=1.-smoothstep(.065,.14+blur.y,abs(fract(vFacade.y+.5)-.5));
            diffuseColor.rgb *= 1.-clear*(mullion*.16+.23*officeSpandrel);
            float fin=1.-smoothstep(.016,.06+blur.x,abs(fract(vFacade.x)-.08));
            pane *= 1.-.24*clear*fin;
            float skyBand = smoothstep(.26,.92,fract(vFacade.y*.18+.07*vFacade.x));
            pane *= mix(vec3(1.),vec3(.64,.82,.96)+skyBand*.18,clear*(.8-.56*windowNight));
        }
        diffuseColor.rgb *= mix(vec3(1.0), pane, glass);
		// Warm and cool rooms; far away the average of all of them, so that a town keeps its lights.
		float room = fract(sin(dot(floor(vFacade.xy), vec2(63.7264, 10.873))) * 31415.926);
		float far = smoothstep(.25, .7, max(blur.x, blur.y));
		vec3 lamp = mix(mix(vec3(.44, .29, .12), vec3(.24, .27, .30), step(.72, room)) * (.55 + .75 * room), vec3(.42, .32, .19), far);
		totalEmissiveRadiance += lamp * windowNight * mix(lit * edge.x * edge.y, .42 * glass, far);
	}`);
  };
}

const reach = 2.6;

// One flat mesh for all: around each house, and under each road overhead.
export function shadeGeometry(engine, items, scale) {
  const vertices = [], colors = [], indices = [];
  const add = (x, north, alpha, y) => { vertices.push(x, y, -north); colors.push(0, 0, 0, alpha); return vertices.length / 3 - 1; };
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (const item of items) {
    if (item.kind === "building") {
      const ring = item.rings[0];
      // Closed GeoJSON rings repeat the first vertex. A zero-length last edge
      // leaves the penumbra open at exactly this corner.
      const n = ring.length - Number(ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]);
      if (n < 3) continue;
      let area = 0;
      for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      const out = area > 0 ? 1 : -1, normals = (n === ring.length ? ring : ring.slice(0,n)).map((a, i) => {
        const b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / l * out, -(b[0] - a[0]) / l * out];
      });
      const inner = [], outer = [], width = Math.min(1, item.height / 6) * reach / scale, extension = Math.min(2.8,Math.max(0,item.height-6)*.14)/scale;
      for (let i = 0; i < n; i++) {
        const p = normals[(i + n - 1) % n], q = normals[i];
        const join = Math.max(.6, 1 + p[0] * q[0] + p[1] * q[1]);
        // A soft ambient foot and a longer penumbra on the shaded side.
        const shade = Math.max(-1,Math.min(1,(p[0]+q[0])*.35-(p[1]+q[1])*.22));
        const f=(width+extension*Math.max(0,shade))/join;
        inner.push(add(ring[i][0], ring[i][1], .34 + .06*shade, -.004));
        outer.push(add(ring[i][0] + (p[0] + q[0]) * f*(1+.4*shade), ring[i][1] + (p[1] + q[1]) * f*(1+.4*shade), 0, -.004));
      }
      for (let i = 0; i < n; i++) quad(inner[i], outer[i], outer[(i + 1) % n], inner[(i + 1) % n]);
    } else if (item.kind === "deck" && item.raise > 0) {
      // Contact shade only at a mapped pier actually drawn on this level.
      if (item.raise === 1 && !item.rings?.[0]?.some(p=>p[4]>0)) for (const [x,y] of item.piers ?? []) {
        const center=add(x,y,.52,.019);
        for(let k=0;k<12;k++){
          const angle=k*Math.PI/6;
          add(x+2.1*Math.cos(angle)/scale,y+2.1*Math.sin(angle)/scale,0,.019);
          indices.push(center,center+1+k,center+1+(k+1)%12);
        }
      }
      const path = item.rings[0].filter(p => p[2] >= .999), half = item.width / 2, soft = Math.min(half*.8,(1.7 + .5*item.raise) / scale);
      let before = null;
      for (let i = 0; i < path.length && path.length > 1; i++) {
        const a = path[i-1] ?? item.prior ?? path[i], b = path[i+1] ?? item.next ?? path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
        const radius=half*(path[i][3] ?? 1), fade=Math.min(soft,radius*.8);
        // Bias the soft deck edge along the same map-space axis as the buildings.
        const height=Math.max(0,item.raise-(path[i][4]??0));
        const shade=.4*Math.min(1,height)/(1+.13*Math.max(0,height-1));
        const shift = deckShadeShift(nx,ny,height,fade);
        const row = [[-radius - fade, 0], [-radius + fade, shade], [radius - fade, shade], [radius + fade, 0]]
          .map(([d, alpha]) => add(path[i][0] + nx * (d+shift), path[i][1] + ny * (d+shift), alpha, .016));
        if (before) for (let k = 0; k < 3; k++) quad(before[k], before[k + 1], row[k + 1], row[k]);
        before = row;
      }
    }
  }
  const geometry = new engine.Geometry();
  geometry.setAttribute("position", new engine.Attribute(new Float32Array(vertices), 3));
  geometry.setAttribute("color", new engine.Attribute(new Float32Array(colors), 4));
  geometry.setIndex(indices);
  return geometry;
}

// Distinct fractional codes preserve the existing storefront and roof masks.
export function frontageCode(type, shops, floors, count) {
  if (!type || count<2) return type;
  if (shops) return type+.25;
  if (type===1 && floors>=1 && floors<=3) return 1.1;
  return type===1 && floors>=5 && count>=3 ? 1.45 : type;
}

// Regional weather affects contrast, never the positions of mapped objects.
export function shadowDiffusion(previous=1,mist,wet,cover,night,dt) {
  const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
  const scatter=Math.max(unit(mist),unit(wet)*.75,unit(cover)*.65);
  const target=1-(night?.12:0)-scatter*(night?.26:.34);
  return previous+(target-previous)*(1-Math.exp(-Math.min(.1,unit(dt))*2.4));
}

export function deckShadeShift(nx,ny,level,fade){
 return Math.min(1,level*.65)*fade*(nx*.62-ny*.39);
}
