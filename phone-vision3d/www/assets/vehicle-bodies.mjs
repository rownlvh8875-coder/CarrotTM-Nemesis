import { ic as Box, ac as Cylinder, co as Geometry, Xa as Attribute } from "./three-runtime.js";

// Same material slots and rear-bumper origin as the GLB traffic cars.
// Merge each material once, then let the regular traffic batches instance it.
export function vehicleBody(kind) {
  const [width,length,height,radius] = {
    suv:[1.92,4.66,1.78,.36], van:[1.98,5.10,2.08,.35], bus:[2.48,10.6,3.14,.49],
    truck:[2.08,5.8,2.58,.39], heavy:[2.48,9.3,3.48,.51], bike:[.8,2.06,1.53,.29],
  }[kind];
  const groups = new Map();
  function add(name,geo,x,y,z) {
    const part=geo.translate(x,y,-z).toNonIndexed();
    const group=groups.get(name) || {p:[],n:[]};
    group.p.push(...part.attributes.position.array);
    group.n.push(...part.attributes.normal.array);
    groups.set(name,group);
    geo.dispose();
    part.dispose();
  }
  const panel=(name,x,y,z,w,h,l)=>add(name,new Box(w,h,l),x,y,z);
  const tube=(name,x,y,z,r,t)=>add(name,new Cylinder(r,r,t,16).rotateZ(Math.PI/2),x,y,z);
  const half=width/2;
  if (kind==="bike") {
    for (const z of [.31,length-.31]) {
      tube("Tire",0,radius,z,radius,.16);
      tube("Rim",0,radius,z,radius*.58,.17);
    }
    panel("Body",0,.56,.97,.44,.32,1.58);
    panel("Trim",0,.77,.83,.4,.11,.96);
    panel("Body",0,1.08,.96,.49,.55,.4);
    tube("Glass",0,1.49,1.03,.2,.32);
    panel("Trim",0,1,1.49,.78,.065,.1);
    panel("Taillight",0,.64,.16,.3,.13,.045);
  } else {
    const bus=kind==="bus", truck=kind==="truck" || kind==="heavy";
    const bed=radius*1.65;
    const floor=radius*.8;
    panel("Trim",0,floor,length/2,width*.93,.18,length-.04);
    panel("Body",0,(bed+floor)/2,length/2,width,bed-floor,length);
    if (truck) {
      const cab=length*.31;
      const box=length-cab-.10;
      panel("Body",0,(bed+height)/2,box/2,width,height-bed,box);
      panel("Trim",0,(bed+height)/2,-.012,.038,height-bed,.03);
      for (const s of [-1,1]) {
        panel("Trim",s*width*.37,(bed+height)/2,-.014,.032,height-bed-.16,.035);
        panel("Rim",s*width*.37,bed+.30,-.035,.14,.045,.035);
      }
      const front=length-cab/2;
      panel("Body",0,height*.53,front,width*.95,height*.68,cab);
      panel("Glass",0,height*.7,front+.04,width*.958,height*.22,cab-.05);
      panel("Body",0,height*.86,front,width*.97,.15,cab+.03);
    } else {
      const cabin=length*(bus ? .99 : kind==="van" ? .88 : .75);
      const belt=height*(bus ? .45 : .61);
      panel("Body",0,(bed+belt)/2,length/2,width,belt-bed,length);
      panel("Glass",0,(height+belt-.10)/2,cabin/2+.055,width-.09,height-belt-.10,cabin);
      panel("Body",0,height-.08,cabin/2+.055,width-.065,.16,cabin+.025);
      // Readable even with the same paint and night palette. A tall,
      // straight D pillar, vertical lamps and sliding-door rails on the van.
      if (kind==="van") {
        for (const s of [-1,1]) {
          panel("Body",s*(half-.105),height*.789,.035,.18,height*.395,.11);
          panel("Taillight",s*(half-.12),height*.632,-.033,.115,height*.37,.055);
          panel("Trim",s*(half+.006),belt-.09,1.46,.025,.046,2.25);
        }
        panel("Trim",0,height*.617,-.015,width*.78,.064,.035);
        panel("Taillight",0,height-.11,-.014,.62,.044,.05);
      } else if (kind==="suv") {
        // Short rear spoiler and roof rails above a lower, inset greenhouse.
        for (const s of [-1,1]) {
          panel("Trim",s*width*.376,height+.024,1.88,.065,.069,2.65);
          panel("Trim",s*width*.376,height-.02,.6,.085,.11,.16);
          panel("Trim",s*width*.376,height-.02,3.14,.085,.11,.16);
        }
        panel("Trim",0,height-.065,.015,width*.94,.092,.20);
        panel("Taillight",0,belt-.13,-.03,width*.86,.055,.042);
        panel("Trim",0,floor+.055,-.025,width*.83,.14,.05);
      }
      const pillars=bus ? 7 : kind==="van" ? 4 : 3;
      for (let i=0;i<=pillars;i++) for (const s of [-1,1])
        panel(i===0 || i===pillars ? "Body":"Trim",s*(half-.054),(height+belt)/2,
          .075+i*(cabin-.05)/pillars,.064,height-belt,.09);
      if (bus) {
        panel("Trim",0,height-.44,.042,1.57,.37,.04);
        panel("Headlight",0,height-.44,.015,.77,.10,.022);
        panel("Body",0,height+.06,length*.52,1.61,.15,2.32);
        for (let i=0;i<3;i++) panel("Trim",0,.92+i*.10,-.012,1.25,.034,.026);
      }
    }
    panel("Rim",0,bed*.91,-.013,.48,.125,.033);
    for (const s of [-1,1]) {
      if (kind!=="van") panel("Taillight",s*(half-.19),truck ? bed*.85 : kind==="suv" ? height*.61-.13 : height*.46,
        -.016,kind==="suv" ? .39 : .27,bus ? .54 : .13,.045);
      panel("Headlight",s*(half-.22),bed*.85,length,.31,.13,.045);
      for (const z of [length*.2,length*.80,...(kind==="heavy" ? [length*.33] : [])]) {
        tube("Tire",s*(half-.085),radius,z,radius,.22);
        tube("Rim",s*(half+.03),radius,z,radius*.56,.028);
      }
    }
  }
  const parts=[];
  for (const [name,{p,n}] of groups) {
    const geometry=new Geometry();
    geometry.setAttribute("position",new Attribute(p,3));
    geometry.setAttribute("normal",new Attribute(n,3));
    parts.push({name,geometry});
  }
  return {width,length,height,parts};
}
