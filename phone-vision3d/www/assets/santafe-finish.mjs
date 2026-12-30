// Finish the supplied mesh in its own coordinates. One material program
// per existing slot, with no image downloads or additional draw calls.
// p.x is transverse, p.y height, p.z longitudinal (positive forward).
const tools=`
  varying vec3 vTM;
  float tmBox(vec2 p, vec2 centre, vec2 halfSize) {
    vec2 d = abs(p-centre)-halfSize;
    return max(d.x,d.y);
  }
  float tmFill(float d,float aa) { return 1.-smoothstep(-aa,aa,d); }
`;

const body=`
  vec3 tmPaint=diffuseColor.rgb;
  float tmSide=smoothstep(.72,.86,tmW);
  // Wheel opening, arch cladding and sill. Use the actual axle stations.
  float tmArch=length(vec2(abs(tmX)-1.3825,tmY-.365));
  float tmWheel=tmFill(tmArch-.439,tmAA)*tmSide;
  float tmSkirt=tmFill(tmY-.405,tmAA);
  vec3 tmTrim=vec3(.018,.022,.027)+.012*smoothstep(.38,.44,tmArch);
  diffuseColor.rgb=mix(tmPaint,tmTrim,max(tmWheel,tmSkirt));
  diffuseColor.rgb*=1.-.29*tmSide*tmFill(abs(tmArch-.45)-.005,tmAA);
  if(tmW>.80 && tmY>.38 && tmY<1.14 && abs(tmX)<2.26) {
    float seams=min(min(abs(tmX+.127-.065*(tmY-.6)),abs(tmX-.918+.14*(tmY-.95))),
      abs(tmX+1.119+.46*max(0.,tmY-.768)));
    float crease=tmY-(.913-.016*tmX);
    diffuseColor.rgb*=1.+.17*tmFill(abs(crease)-.009,tmAA)-.12*tmFill(abs(crease+.034)-.019,tmAA);
    diffuseColor.rgb*=1.-.73*tmFill(seams-.005,tmAA)*(1.-tmWheel);
    diffuseColor.rgb*=1.-.14*tmFill(abs(tmY-.52)-.042,tmAA)*tmFill(abs(tmX)-.964,tmAA);
  }
  if(tmX < -2.24) {
    vec2 at=vec2(tmW,tmY);
    float gate=max(tmW-.688-.11*(tmY-.74),.594-tmY);
    diffuseColor.rgb*=1.-.48*tmFill(abs(gate)-.006,tmAA);
    float recess=tmBox(at,vec2(0.,.739),vec2(.30,.089));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.029,.034),tmFill(recess,tmAA));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.68,.72),tmFill(recess+.019,tmAA));
    diffuseColor.rgb*=1.-.44*tmFill(abs(tmY-.839)-.012,tmAA)*tmFill(tmW-.335,tmAA);
    float oval=length(vec2(tmW/.078,(tmY-.899)/.036));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.4,.43),tmFill(abs(oval-1.)-.19,tmAA*19.));
    float lower=tmFill(tmY-.551,tmAA);
    diffuseColor.rgb=mix(diffuseColor.rgb,tmTrim,lower);
    float red=tmBox(at,vec2(.694,.53),vec2(.082,.024));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.018,.015),tmFill(red,tmAA));
  }
  if(tmX>2.217) {
    float slot=tmBox(vec2(tmW,tmY),vec2(0.,.486),vec2(.576+.4*(tmY-.486),.064));
    diffuseColor.rgb=mix(diffuseColor.rgb,tmTrim,tmFill(slot,tmAA));
    float outline=tmBox(vec2(tmW,tmY),vec2(.732,.733),vec2(.157,.145));
    diffuseColor.rgb=mix(diffuseColor.rgb,tmTrim,tmFill(outline,tmAA));
  }
  if(tmX>1.28 && tmY>.956)
    diffuseColor.rgb*=1.-.28*tmFill(abs(tmW-(.553+.176*(tmX-1.28)))-.007,tmAA);
  if(tmY>1.618 && tmW<.53) {
    float top=tmBox(vec2(tmW,tmX),vec2(0.,-.47),vec2(.481,.758));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.027,.034,.043),tmFill(top,tmAA));
  }
`;

const glass=`
  // The GLB cabin is a single continuous shell. Separate windscreens and
  // side windows in the finish and keep the pillars fixed to the shell.
  float tmDoor=max(max(1.109-.013*tmX-tmY,tmY-1.555+.037*tmX*tmX),
                   max(tmX-1.176+1.37*(tmY-1.09),-tmX-2.06+.95*(tmY-1.1)));
  tmDoor=max(tmDoor,.731-tmW);
  float tmFront=max(max(.46-tmX,1.153-tmY),tmW-.741+.24*(tmY-1.15));
  float tmRear=max(max(1.637+tmX,1.168-tmY),tmW-.67+.28*(tmY-1.168));
  float tmOutline=min(tmDoor,min(tmFront,tmRear));
  float tmPost=min(abs(tmX+.094-.093*(tmY-1.1))-.055,abs(tmX+1.19-.135*(tmY-1.1))-.052);
  float tmPillar=max(tmDoor,tmPost);
  vec3 tmSky=mix(vec3(.011,.016,.022),vec3(.048,.065,.082),smoothstep(1.1,1.58,tmY));
  tmSky*=1.-.25*tmFill(-.12-tmX,tmAA);
  float tmTrim=tmFill(tmOutline-.024,tmAA);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.018,.021),tmTrim);
  diffuseColor.rgb=mix(diffuseColor.rgb,tmSky,tmFill(tmOutline,tmAA));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.009,.014),tmFill(tmPillar,tmAA));
  float chrome=tmFill(abs(tmDoor-.024)-.009,tmAA);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.35,.39),chrome);
  if(tmX < -1.7){
    float wiper=tmBox(vec2(vTM.x,tmY),vec2(-.125,1.199),vec2(.325,.014));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004),tmFill(wiper,tmAA));
  }
`;

const grille=`
  vec2 tmGrid=vec2(vTM.x/.096,(tmY-.742)/.058);
  tmGrid.x+=.5*mod(floor(tmGrid.y),2.);
  vec2 tmCell=abs(fract(tmGrid)-.5);
  float tmRim=max(tmCell.y,tmCell.x+.31*tmCell.y);
  float tmHole=tmFill(tmRim-.39,min(.46,tmAA*12.));
  float tmEdge=min(.567+.15*(tmY-.72)-tmW,.152-abs(tmY-.741));
  float tmLogo=length(vec2(tmW/.118,(tmY-.774)/.059));
  float tmPlate=tmBox(vec2(tmW,tmY),vec2(0.,.627),vec2(.242,.046));
  diffuseColor.rgb=mix(vec3(.135,.149,.168),vec3(.007,.009,.012),tmHole);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.022,.03),tmFill(tmLogo-1.04,tmAA*12.));
  float tmBright=max(tmFill(tmPlate,tmAA),max(tmFill(tmEdge,tmAA),tmFill(abs(tmLogo-1.)-.115,tmAA*13.)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.59,.62),tmBright);
`;
const head=`
  float tmLens=step(.852,tmY);
  float tmDRL=tmFill(abs(tmW-(.672+.117*(tmY-.736)))-.022,tmAA);
  float tmBulb=tmFill(length(vec2(tmW-.769,abs(tmY-.746)-.046))-.028,tmAA);
  float tmPower=max(tmLens,max(tmDRL,tmBulb));
  diffuseColor.rgb=mix(vec3(.016,.021,.03),vec3(.89,.957,1.),tmPower);
`;
const tail=`
  float tmStripe=tmFill(abs(tmY-.992-.035*(tmW-.66))-.012,tmAA);
  float tmCell=tmFill(abs(fract((tmW-.31)*10.)-.5)-.37,min(.42,tmAA*10.));
  float tmPower=max(tmStripe,tmCell*tmFill(abs(tmY-.956)-.012,tmAA)*step(.42,tmW));
  diffuseColor.rgb*=.39+.61*tmPower;
`;

export function finishSantaFe(materials) {
  for(const [slot,code] of Object.entries({Body:body, Glass:glass, Grille:grille, Headlight:head, Taillight:tail})){
    const material=materials[slot];
    const prepare=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.onBeforeCompile=function(shader,renderer) {
      prepare.call(this,shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vTM;')
        .replace('#include <begin_vertex>',`#include <begin_vertex>
        vTM=vec3(position.xy,2.3925-position.z);
        `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+tools)
        .replace('#include <color_fragment>',`#include <color_fragment>
          float tmX=vTM.z,tmW=abs(vTM.x),tmY=vTM.y;
          float tmAA=clamp(.68*length(fwidth(vTM)),.001,.04);
          ${code}`);
      if(slot==='Headlight'||slot==='Taillight')
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .07+.93*tmPower;');
    };
    material.customProgramCacheKey=()=>key+'-tm-'+slot;
  }
  return materials;
}
