import { ac as Cylinder } from "./three-runtime.js";
import { shellBuilder } from "./shell-geometry.mjs";

export function passengerShell(van) {
  const length=van?5.12:4.82, width=van?1.99:1.96, height=van?1.98:1.79;
  const h=width/2, H=height, L=length, belt=van?1.09:1.04, radius=van ? .353:.382;
  const {patch,solid,block,skin,ring,finish}=shellBuilder();
  // The passenger cell tapers in plan and profile. The van's straight rear
  // pillar leaves room for the sliding doors. The SUV has a longer hood.
  const rear=van ? .067:.135, front=van?L-.64:L-1.13;
  const backRoof=van ? .20:.52, frontRoof=van?L-1.35:L-1.94;
  const sill=h-.052, roof=h-(van ? .146:.19);
  skin("Trim",[[.155,h-.18,.16,L-.18,.22,.25],[.203,h-.08,.076,L-.08,.24,.24],
    [.25,h-.018,.042,L-.04,.20,.24],[.325,h-.012,.031,L-.045,.20,.25]]);
  skin("Body",[[.299,h-.025,.035,L-.043,.22,.26],[.36,h-.009,.004,L-.01,.23,.24],
    [.48,h,0,L,.21,.245],[.56,h-.006,.018,L-.007,.2,.24],
    [.625,h-.015,.043,L-.024,.2,.25],[.85,h-.006,.035,L-.045,.21,.28],
    [.943,h-.003,.043,L-.087,.236,.304],[belt-.035,h-.026,.056,L-.147,.245,.32],
    [belt,h-.054,rear,L-.25,.24,.305]]);
  skin("Body",[[belt-.002,h-.06,rear+.01,L-.26,.236,.30],
    [belt+.032,h-.087,rear+.04,front+.055,.218,.19]]);
  skin("Trim",[[belt-.018,sill+.006,rear-.002,front+.05,.216,.18],
    [belt+.048,sill-.005,rear+.006,front,.213,.162]]);
  const windows=[[belt+.042,sill,rear,front,.19,.173],
    [belt+.135,sill-.01,rear+.018,front-.075,.19,.174],
    [H-.193,roof+.032,backRoof-.046,frontRoof+.14,.188,.208],
    [H-.113,roof,backRoof,frontRoof,.173,.205]];
  skin("Glass",windows);
  skin("Body",[[H-.124,roof+.006,backRoof-.032,frontRoof+.01,.178,.21],
    [H-.074,roof+.005,backRoof-.029,frontRoof+.001,.175,.211],
    [H-.024,roof-.041,backRoof+.03,frontRoof-.05,.192,.215],
    [H,roof-.147,backRoof+.166,frontRoof-.17,.22,.228]]);
  // A recessed seal and centre rail separate the two roof panes.
  const sun=van?2.64:1.95;
  skin("Trim",[[H-.013,roof-.168,sun-.66,sun+.64,.075,.075],
    [H+.0015,roof-.18,sun-.63,sun+.61,.069,.069]]);
  block("Trim",0,H+.005,sun-.09,(roof-.212)*2,.008,.046);
  skin("Glass",[[H-.02,roof-.19,sun-.63,sun+.61,.068,.068],
    [H+.003,roof-.22,sun-.6,sun+.58,.066,.066]]);
  skin("Body",[[H-.123,roof+.007,backRoof-(van ? .18:.235),backRoof+.16,.072,.055],
    [H-.078,roof+.004,backRoof-(van ? .18:.225),backRoof+.16,.08,.065],
    [H-.045,roof-.02,backRoof-.134,backRoof+.17,.09,.061]]);
  block("Trim",0,H-.134,backRoof-(van ? .102:.144),roof*1.91,.034,.18);
  if(van)block("Taillight",0,H-.127,backRoof-.198,.56,.027,.024);
  else {
    skin("Trim",[[H-.016,.055,backRoof+.26,backRoof+.52,.04,.055],
      [H+.074,.014,backRoof+.28,backRoof+.342,.01,.01]]);
  }
  // Rear wiper and spindle sit just behind the lower edge of the glass.
  block("Trim",.085,belt+.082,rear-.012,.54,.023,.027);
  block("Trim",-.145,belt+.063,rear-.014,.073,.052,.036);

  const wiper=van ? .064:.149;
  block("Trim",-.14,belt+.087,wiper,.57,.026,.019);
  block("Trim",.116,belt+.078,wiper,.085,.054,.026);
  // Flush tailgate, recessed plate and lower valance.
  block("Trim",0,.375,-.009,width*.71,.092,.03);
  block("Rim",0,.332,-.024,width*.56,.031,.018);
  // A stepped lower valance and inset corner reflectors, using existing batches.
  for(const side of [-1,1]) {
    const corner=side*width*.325;
    block("Trim",corner,.451,-.009,.302,.074,.036);
    block("Rim",corner,.408,-.026,.27,.012,.016);
    block("Trim",side*.41,.286,.026,.029,.081,.173);
  }
  block("Trim",0,.7,.019,.577,.166,.038);
  block("Rim",0,.702,-.006,.498,.114,.022);
  block("Rim",0,.836,.023,.126,.036,.035);
  block("Trim",0,belt-.086,.026,width*.76,.067,.036);
  if (!van) {
    block("Taillight",0,belt-.078,-.004,1.04,.023,.016);
    for(const s of [-1,1]) block("Taillight",s*.391,belt-.111,-.004,.258,.016,.014);
  }
  // The grille and DRL outline are separate from the bodywork.
  block("Trim",0,.674,L-.013,1.178,.371,.082);
  block("Trim",0,.389,L-.008,1.492,.123,.036);
  for(let j=0;j<5;j++)block("Rim",0,.546+j*.061,L+.031,1.061,.013,.009);
  block("Rim",0,.67,L+.04,.179,.048,.017);
  if (van)block("Headlight",0,.914,L-.044,1.50,.023,.036);

  for(const side of [-1,1]){
    const panel=(name,a,b,c,d)=>patch(name,[a,b,c,d],side>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]);
    // Follow all four glass contours. A straight chord would disappear
    // inside the cabin at the convex belt and leave gaps at the roof.
    const contours=windows.map(([y,w,z,f,a,b],i)=>{
      const r=ring(y,w+.006,z-.006,f+.006,a,b);
      return r.map(([x,v,t])=>[side*x,v+(i===0?-.005:i===3?.002:0),t]);
    });
    function pillar(z0,z1,w0,w1,mat) {
      const rows=contours.map(row=>{
        const [x,y]=row[5], t=(y-belt-.037)/(H-belt-.148);
        const z=z0+t*(z1-z0), w=w0+t*(w1-w0);
        return [[x,y,z],[x,y,z+w]];
      });
      for(let j=1;j<rows.length;j++) panel(mat,rows[j-1][0],rows[j-1][1],rows[j][1],rows[j][0]);
    }
    for(let j=1;j<contours.length;j++) {
      const a=contours[j-1],b=contours[j];
      for(const i of [2,3,4,6,7,8]) panel("Body",a[i],a[i+1],b[i+1],b[i]);
      const offset=([x,y,z],d)=>[x,y,z+d];
      const w=[.046,.067,van ? .092:.182,van ? .092:.195];
      panel("Body",a[5],offset(a[5],w[j-1]),offset(b[5],w[j]),b[5]);
      panel("Body",offset(a[6],-.06),a[6],b[6],offset(b[6],-.06));
    }
    const cut=van?2.937:2.325;
    pillar(cut-.055,cut-.073,.134,.155,"Trim");
    pillar(van?1.42:1.116,van?1.48:1.265,.089,.115,"Trim");
    block("Rim",side*(sill+.007),belt+.019,(rear+front)/2,.018,.024,front-rear-.354);
    const axle=L-(van ? .941:.932);
    for(const z of [cut,van?1.449:1.009,front-.13]){
      const end=z<1.5 ? .774:.365;
      const rows=[[end,h-.006],[.85,h-.001],[.945,h],[belt,sill+.009]];
      for(let i=1;i<rows.length;i++) {
        const [a,x]=rows[i-1],[b,y]=rows[i];
        panel("Trim",[side*x,a,z],[side*x,a,z+.009],[side*y,b,z+.009],[side*y,b,z]);
      }
    }
    for(const z of [cut+.212,van?cut-.19:1.51]){
      block("Trim",side*h,.922,z,.022,.043,.189);
      block("Rim",side*(h+.018),.937,z,.037,.024,.174);
    }
    if(van) block("Trim",side*(h+.005),.866,1.10,.024,.025,1.56);
    block("Trim",side*(h-.016),.323,L*.5,.061,.093,L-.55);
    block("Rim",side*h,.365,L*.5,.02,.021,1.945);
    const mirror=front-.31;
    block("Trim",side*(h+.012),belt+.093,mirror,.191,.046,.097);
    skin("Trim",[[belt+.08,.084,mirror-.048,mirror+.071,.039,.034],
      [belt+.141,.113,mirror-.061,mirror+.091,.051,.062]],true,side*(h+.088));
    skin("Body",[[belt+.139,.113,mirror-.061,mirror+.091,.051,.062],
      [belt+.193,.082,mirror-.048,mirror+.055,.039,.045]],true,side*(h+.088));
    block("Glass",side*(h+.088),belt+.147,mirror-.067,.153,.071,.017);
    // Extend the rear roof edge over the glass, with a dark lower lip.
    const lip=van ? .14 : .24;
    block("Body",side*(roof-.04)*.5,H-.038,backRoof-.25*lip,roof-.04,.052,lip);
    block("Trim",side*(roof-.04)*.5,H-.072,backRoof-.32*lip,roof-.04,.017,lip*.8);
    // Low flush rain channels on a van, raised two-tone rails on an SUV.
    const span=frontRoof-backRoof-.29, mid=(frontRoof+backRoof)/2;
    const edge=side*(roof-.137);
    if (van) {
      block("Trim",edge,H-.006,mid,.036,.018,span);
      block("Body",edge+side*.035,H-.012,mid,.036,.024,span);
    } else {
      block("Trim",edge,H+.019,mid,.056,.041,span);
      block("Rim",edge,H+.042,mid,.047,.009,span-.28);
      for(const z of [backRoof+.239,frontRoof-.23])block("Trim",edge,H-.014,z,.064,.085,.188);
    }
    block("Taillight",side*width*.325,.45,-.029,.23,.043,.012);
    if(van) {
      // Pillar lights taper with the rear corners of the glass.
      for (let j=0;j<7;j++) {
        const strip=(t,w)=>[side*(.829-.086*t+w),.948+t*.787,.026+.111*t];
        const a=j/7,b=(j+1)/7;
        panel("Trim",strip(a,-.061),strip(a,.061),strip(b,.061),strip(b,-.061));
        const lens=(t,w)=>{const p=strip(t,w); p[2]-=.007;return p;};
        panel("Taillight",lens(a+.017,-.04),lens(a+.017,.04),lens(b-.009,.04),lens(b-.009,-.04));
        if(j===5)panel("Taillight",lens(a+.066,-.139),lens(a+.066,0),lens(a+.111,0),lens(a+.111,-.139));
      }
    } else {
      for(const y of [.97,.883]){
        const band=[[.475,.006],[.748,.006],[.835,.022],[.92,.074],[.977,.151],[.985,.26],[.988,.359]];
        for(let k=1;k<band.length;k++){
          const pt=(i,d,t)=>[side*(band[i][0]+t),y+d*(i===band.length-1 ? .47:1),band[i][1]-t];
          for(const [mat,w,t] of [["Trim",.041,0],["Taillight",.022,.006]])
            panel(mat,pt(k-1,-w,t),pt(k,-w,t),pt(k,w,t),pt(k-1,w,t));
        }
      }
    }
    block("Trim",side*.711,.754,L-.064,.227,.263,.087);
    for(let j=0;j<2;j++)block("Headlight",side*.722,.707+j*.086,L-.014,.168,.043,.026);
    block("Headlight",side*.656,.888,L-.043,.382,.038,.044);

    for(const z of [van ? .944:.976,axle]){
      function disk(mat,r,x,w,n=24) {
        solid(mat,new Cylinder(r,r,w,n).rotateZ(Math.PI/2),side*x,radius,z);
      }
      // Bevel the outward shoulder inside the same wheel batch.
      disk("Tire",radius,h-.102,.211);
      const sidewall=new Cylinder(radius*.91,radius,.032,24,1,true);
      solid("Tire",sidewall.rotateZ(-side*Math.PI/2),side*(h+.0195),radius,z);
      // Recess the wheel face and keep a thin bright rim around the spokes.
      disk("Trim",radius*.805,h+.037,.009);
      disk("Rim",radius*.695,h+.044,.012);
      disk("Trim",radius*.61,h+.051,.008);
      disk("Rim",radius*.171,h+.067,.022,12);
      disk("Trim",radius*.116,h+.08,.009,12);
      disk("Rim",radius*.064,h+.087,.007,10);
      const pt=(r,a,x)=>[side*x,radius+Math.cos(a)*r,z+Math.sin(a)*r];
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5+(van?0:(i%2 ? -.103 : .103));
        const sweep=van ? side*.085 : (i%2 ? .054 : -.054);
        panel("Rim",pt(.046,a-.185,h+.068),pt(.046,a+.185,h+.068),
          pt(radius*.648,a+sweep+.085,h+.061),pt(radius*.648,a+sweep-.085,h+.061));
      }
      for(let i=0;i<22;i++){
        const a=-1.868+i*3.736/22,b=a+3.736/22;
        const inner=radius*1.024,outer=radius+(van ? .055:.079);
        panel("Trim",pt(inner,a,h+.026),pt(inner,b,h+.026),
          pt(outer,b,h+.017),pt(outer,a,h+.017));
        panel("Body",pt(outer,a,h+.017),pt(outer,b,h+.017),
          pt(outer+.024,b,h-.018),pt(outer+.024,a,h-.018));
      }
    }
  }
  return {width,length,height,parts:finish()};
}
