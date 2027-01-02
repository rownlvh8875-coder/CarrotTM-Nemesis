import {passengerShell} from "./passenger-shell.mjs";
import {shellBuilder} from "./shell-geometry.mjs";
import { ac as Cylinder, W as Vector, ui as Quaternion } from "./three-runtime.js";

// Same material slots and rear-bumper origin as the GLB traffic cars.
// Merge each material once, then let the regular traffic batches instance it.
export function vehicleBody(kind) {
  if(kind==="van" || kind==="suv") return passengerShell(kind==="van");
  const [width,length,height,radius] = {
    bus:[2.48,10.6,3.14,.49],
    truck:[2.08,5.8,2.58,.39], heavy:[2.48,9.3,3.48,.51], bike:[.8,2.06,1.53,.29],
  }[kind];
  const {block:panel,solid,skin,finish}=shellBuilder();
  const tube=(name,x,y,z,r,t)=>solid(name,new Cylinder(r,r,t,16).rotateZ(Math.PI/2),x,y,z);
  const half=width/2;
  if (kind==="bike") {
    // A narrow footprint, separate wheels and a seated rider keep the
    // two-wheeler distinct even in the small oncoming view.
    const up=new Vector(0,1,0);
    function strut(name,a,b,r,tip=r){
      const axis=new Vector(b[0]-a[0],b[1]-a[1],a[2]-b[2]);
      const shape=new Cylinder(tip,r,axis.length(),9);
      shape.applyQuaternion(new Quaternion().setFromUnitVectors(up,axis.normalize()));
      solid(name,shape,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    }
    for (const z of [.31,length-.31]) {
      tube("Tire",0,radius,z,radius,.143);
      tube("Rim",0,radius,z,radius*.66,.154);
      tube("Trim",0,radius,z,radius*.54,.156);
      tube("Rim",0,radius,z,radius*.23,.184);
    }
    skin("Trim",[[.215,.073,.69,1.23,.055,.06],[.37,.146,.616,1.395,.098,.11],
      [.58,.151,.59,1.414,.104,.114]]);
    skin("Body",[[.543,.118,.555,1.381,.085,.09],[.688,.198,.09,1.583,.11,.14],
      [.778,.189,.119,1.53,.109,.15],[.829,.161,.23,1.474,.106,.128]]);
    skin("Trim",[[.77,.165,.187,.984,.089,.115],[.823,.15,.237,.914,.118,.096]]);
    skin("Body",[[.811,.147,1.248,1.67,.12,.12],[.983,.178,1.402,1.815,.107,.12],
      [1.048,.114,1.524,1.764,.067,.082]]);
    panel("Taillight",0,.729,.102,.267,.071,.044);
    panel("Rim",0,.634,.124,.203,.077,.017);
    panel("Headlight",0,.964,1.803,.195,.078,.04);
    // Helmet, visor and jacket.
    skin("Trim",[[.795,.129,.611,.94,.115,.105],[1.02,.164,.668,1.041,.15,.122],
      [1.232,.213,.724,1.082,.141,.173],[1.296,.105,.858,1.02,.056,.072]]);
    skin("Body",[[1.251,.091,.892,1.119,.08,.067],[1.327,.146,.822,1.188,.115,.115],
      [1.449,.142,.808,1.166,.121,.124],[1.523,.077,.872,1.091,.069,.066],
      [1.534,.043,.94,1.039,.031,.032]]);
    skin("Glass",[[1.345,.143,1.011,1.188,.03,.128],[1.421,.14,1.005,1.201,.035,.13]]);
    for (const s of [-1,1]) {
      strut("Rim",[s*.103,.29,1.75],[s*.115,.918,1.563],.032);
      strut("Trim",[s*.10,.29,.31],[s*.104,.458,.96],.047);
      strut("Trim",[s*.131,.873,.77],[s*.212,.694,1.115],.092,.075);
      strut("Trim",[s*.212,.694,1.115],[s*.205,.318,.886],.071,.058);
      strut("Tire",[s*.205,.321,.812],[s*.21,.301,1.018],.063,.047);
      strut("Trim",[s*.157,1.195,.881],[s*.259,1.013,1.097],.079,.059);
      strut("Trim",[s*.259,1.013,1.097],[s*.269,.998,1.452],.068,.045);
      strut("Rim",[s*.176,.985,1.553],[s*.316,1.126,1.601],.012);
      tube("Glass",s*.341,1.14,1.60,.046,.105);
    }
    strut("Rim",[.192,.407,.171],[.181,.335,.742],.06,.074);
    panel("Trim",0,1,1.49,.644,.045,.072);
  } else {
    const bus=kind==="bus", heavy=kind==="heavy";
    const bed=radius*1.77, floor=radius*.75;
    // Rounded bumpers and inset lower skirt.
    skin("Trim",[[floor-.102,half-.11,.055,length-.058,.17,.19],
      [floor+.055,half-.021,.016,length-.014,.183,.21]]);
    skin("Body",[[floor,half-.065,.04,length-.04,.18,.20],
      [floor+.098,half,0,length,.156,.21],[bed,half-.01,.028,length-.019,.141,.19]]);
    if (bus) {
      // Rear roof vent and recessed grille of the condenser.
      skin("Trim",[[height-.018,.56,1.21,2.11,.09,.094],
        [height+.062,.49,1.28,2.03,.08,.093]]);
      for(let i=0;i<5;i++)panel("Rim",0,height+.064,1.37+i*.14,.82,.013,.048);
      const belt=height*.44;
      skin("Body",[[bed-.005,half-.01,.028,length-.019,.141,.19],
        [belt,half-.009,.032,length-.043,.157,.229]]);
      skin("Glass",[[belt-.015,half-.012,.033,length-.043,.157,.229],
        [height-.24,half-.035,.084,length-.227,.19,.283]]);
      skin("Body",[[height-.254,half-.028,.073,length-.209,.19,.282],
        [height-.12,half-.056,.137,length-.30,.213,.325],
        [height,half-.219,.27,length-.43,.233,.341]]);
      skin("Body",[[height-.039,.86,4.05,6.83,.145,.16],
        [height+.123,.753,4.16,6.67,.187,.19]]);
      for(const x of [-.44,.44]) for (let j=0;j<5;j++)
        panel("Trim",x,height+.125,4.39+j*.107,.46,.009,.051);
      for (const s of [-1,1]) {
        panel("Trim",s*(half-.013),belt-.012,length*.5,.032,.08,length-.55);
        for(let i=0;i<8;i++)
          panel(i===0 || i===7 ? "Body":"Trim",s*(half-.029),(height+belt-.24)/2,
            .32+i*(length-.887)/7,.051,height-belt-.19,i===0 ? .195:.084);
        // Glazed folding doors on the kerb side.
        if(s>0) for (const z of [length-.99,4.84]) {
          panel("Trim",half-.017,1.649,z,.067,2.35,1.038);
          for (const offset of [-.236,.236])
            panel("Glass",half+.019,1.74,z+offset,.018,2.033,.427);
        }
        const x=s*(half-.201);
        panel("Trim",x,1.204,.024,.216,.731,.051);
        for(let j=0;j<3;j++) panel("Taillight",x,.981+j*.223,-.009,.138,.169,.022);
        panel("Headlight",s*(half-.31),.816,length-.003,.44,.08,.04);
      }
      // A shallow rain lip over the rear window, a recessed maintenance
      // panel and its handle. Keep the original bumper origin and materials.
      panel("Body",0,height-.205,.049,width-.43,.062,.16);
      panel("Trim",0,1.06,.017,1.66,.31,.05);
      panel("Body",0,1.06,-.016,1.56,.235,.018);
      panel("Rim",0,1.104,-.032,.24,.034,.02);
      // Recessed rear vent and high marker lenses on a city bus.
      for(let j=0;j<3;j++) panel("Trim",0,1.34+.105*j,-.004,1.32,.044,.036);
      for(const s of [-1,1]) panel("Taillight",s*(half-.32),height-.21,.028,.22,.061,.064);
      panel("Trim",0,height-.495,.061,1.56,.318,.044);
      panel("Rim",0,height-.496,.03,.78,.083,.025);
      panel("Trim",0,1.01,length-.052,1.83,.733,.076);
      panel("Glass",0,1.18,length-.027,1.688,.719,.043);
      for(let i=0;i<4;i++) panel("Trim",0,.972+i*.089,.021,1.261,.042,.03);
    } else {
      const cab=heavy?2.62:1.97, box=length-cab-.10, start=length-cab;
      skin("Body",[[bed-.012,half,.016,box,.093,.105],
        [height-.092,half,.016,box,.093,.105],
        [height,half-.061,.068,box-.055,.083,.094]]);
      for(const y of [bed+.082,height-.072])
        panel("Rim",0,y,box*.5,width+.008,.055,box-.057);
      panel("Trim",0,(bed+height)/2,-.002,.032,height-bed,.036);
      for (const s of [-1,1]) {
        for (let j=0;j<3;j++)
          panel("Rim",s*(half-.153),bed+.307+j*(height-bed-.614)/2,-.005,.207,.071,.045);
        for(const f of [.10,.35])
          panel("Rim",s*width*f,(bed+height)/2,-.017,.033,height-bed-.165,.046);
        panel("Trim",s*width*.29,bed+.357,-.035,.29,.049,.028);
        const x=s*(half-.259);
        panel("Trim",x,bed*.854,.002,.392,.2,.046);
        for(const u of [-.082,.082])panel("Taillight",x+u,bed*.854,-.031,.136,.105,.036);
      }
      // Corner posts and lock collars give the cargo doors depth in rear
      // and side views without another material or transparent decal.
      for (const side of [-1,1]) {
        panel("Rim",side*(half-.024),(height+bed)*.5,.058,.065,height-bed-.09,.096);
        for(const y of [bed+.14,height-.158])
          panel("Trim",side*width*.1,y,-.029,.087,.079,.052);
        for(const t of [.23,.49,.75])
          panel("Body",side*(half+.009),.5*(bed+height),box*t,.031,height-bed-.24,.052);
      }
      // Underride bar with two reflector strips and vertical supports.
      panel("Trim",0,.415,.061,width*.89,.12,.103);
      for (const s of [-1,1]) {
        panel("Rim",s*width*.295,.416,.005,width*.23,.054,.022);
        panel("Trim",s*width*.23,(.44+bed*.77)/2,.104,.07,bed*.77-.44,.076);
      }
      const H=height*.899;
      // Tapered cab fairing, separate from the cargo box.
      skin("Body",[[H-.04,half-.24,start+.16,length-.55,.14,.14],
        [H+.092,half-.29,start+.19,start+cab*.54,.14,.11],
        [height-.045,half-.335,start+.22,start+cab*.285,.09,.065]]);
      for(const s of [-1,1]){
        panel("Trim",s*(half-.225),height-.25,.004,.28,.09,.043);
        panel("Rim",s*(half-.225),height-.25,-.022,.184,.041,.018);
      }
      skin("Body",[[bed-.028,half-.052,start,length-.02,.17,.21],
        [H*.648,half-.043,start,length-.079,.175,.23]]);
      skin("Glass",[[H*.646,half-.051,start+.015,length-.083,.173,.234],
        [H-.204,half-.099,start+.043,length-.242,.177,.246]]);
      skin("Body",[[H-.223,half-.088,start+.028,length-.216,.18,.266],
        [H-.114,half-.114,start+.05,length-.262,.176,.242],
        [H,half-.174,start+.122,length-.342,.175,.236]]);
      for(const s of [-1,1]){
        panel("Body",s*(half-.086),H*.77,start+.297,.089,H*.327,.288);
        panel("Trim",s*(half-.053),H*.52,start+.724,.042,.063,.196);
      }
      panel("Trim",0,H*.472,length-.045,width*.58,H*.309,.083);
      for(let i=0;i<5;i++)panel("Rim",0,H*(.365+.052*i),length+.001,width*.545,.025,.013);
    }
    panel("Rim",0,bed*.837,-.014,.51,.133,.037);
    for(const s of [-1,1]){
      const y=bus ? 2.442:height*.673, z=length-.341;
      panel("Trim",s*(half+.041),y,z,.369,.051,.07);
      panel("Trim",s*(half+.186),y-.17,z,.17,.351,.152);
      panel("Glass",s*(half+.187),y-.17,z-.082,.135,.308,.02);
      panel("Headlight",s*(half-.278),bed*.831,length-.009,.293,.112,.054);
      for(const axle of [length*.204,length*.801,...(heavy?[length*.338]:[])]){
        tube("Trim",s*(half-.047),radius*1.13,axle,radius*1.129,.132);
        tube("Tire",s*(half-.084),radius,axle,radius,.24);
        tube("Rim",s*(half+.036),radius,axle,radius*.611,.033);
        tube("Trim",s*(half+.055),radius,axle,radius*.467,.021);
        tube("Rim",s*(half+.067),radius,axle,radius*.288,.039);
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4;
          tube("Rim",s*(half+.066),radius*(1+.386*Math.cos(a)),
            axle+radius*.386*Math.sin(a),radius*.076,.02);
        }
      }
    }
  }
  return {width,length,height,parts:finish()};
}
