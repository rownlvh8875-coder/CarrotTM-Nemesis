import test from "node:test";
import assert from "node:assert/strict";
import {collectUsers,placeUser,HorizonTrim,RoadUsers} from "../www/assets/road-users.mjs";
import { stride, walkPose } from "../www/assets/road-user-figures.mjs";

const w=526,h=330;
/** The picture of something `tall` metres high standing at xf, yl. */
function seen(xf,yl,tall=1.7,kind="person",shift=0) {
  const s=.77*w/(xf+1.5), cx=w*.51-yl*s, b=h*(.445+shift)+1.4*s, half=.28*s;
  return {kind,score:.8,x:cx-half,r:cx+half,y:b-tall*s,b};
}
function raw(list) {
  const out=new Float32Array(3549*85);
  list.forEach(({id,x,y,r,b,score=.9},n)=>{
    // Level 8, 52 columns.
    const k=416/w, cx=(x+r)/2*k/8, cy=(y+b)/2*k/8, gx=Math.floor(cx), gy=Math.floor(cy), i=(gy*52+gx)*85;
    out.set([cx-gx,cy-gy,Math.log((r-x)*k/8),Math.log((b-y)*k/8),1],i);
    out[i+5+id]=score;
  });
  return out;
}

test("the foot of the box gives the place on the road",()=>{
  for(const [xf,yl] of [[6,2],[15,-4],[30,5]]){
    const p=placeUser(seen(xf,yl),w,h);
    assert.ok(Math.abs(p.xf-xf)<.01 && Math.abs(p.yl-yl)<.01);
  }
});
test("an impossible height, a cut-off foot and anything beyond 40 m are not placed",()=>{
  assert.equal(placeUser(seen(15,0,4),w,h),null);
  assert.equal(placeUser(seen(15,0,.4),w,h),null);
  assert.equal(placeUser(seen(48,0),w,h),null);
  assert.equal(placeUser({...seen(6,0),b:h},w,h),null);
  assert.equal(placeUser({...seen(20,0),b:h*.4},w,h),null);
});
test("cars measured by radar correct the horizon",()=>{
  const t=new HorizonTrim(), shift=.02;
  assert.equal(t.value,0);
  for(let i=0;i<8;i++) t.observe([{xf:20,box:seen(20,0,1.5,"person",shift)}],w,h);
  assert.ok(Math.abs(t.value-shift)<.001);
  assert.ok(Math.abs(placeUser(seen(25,1,1.7,"person",shift),w,h,t.value).xf-25)<.1);
  t.observe([{xf:20,box:seen(20,0,1.5,"person",.2)}],w,h);
  assert.ok(Math.abs(t.value-shift)<.001,"a wrong pair does not move it");
});
test("people and riders are taken from the detector, drivers behind glass are not",()=>{
  const person={id:0,x:100,r:120,y:120,b:190};
  const car={id:2,x:250,r:400,y:110,b:230}, driver={id:0,x:300,r:330,y:120,b:160};
  assert.deepEqual(collectUsers(raw([person,car,driver]),w,h,416).map(u=>u.kind),["person"]);
  const bike={id:1,x:195,r:232,y:160,b:205}, rider={id:0,x:200,r:226,y:115,b:185};
  const [one,...rest]=collectUsers(raw([bike,rider]),w,h,416);
  assert.equal(rest.length,0);
  assert.equal(one.kind,"bike");
  assert.ok(one.y<117 && one.b>203,"rider and bicycle together");
  assert.deepEqual(collectUsers(raw([bike]),w,h,416),[],"a parked bicycle is not a road user");
  assert.deepEqual(collectUsers(raw([{...person,score:.2}]),w,h,416),[]);
  const doubtful=raw([{...person,score:.57}]);
  assert.equal(collectUsers(doubtful,w,h,416,60).length,1);
  assert.deepEqual(collectUsers(doubtful,w,h,416,15),[],"a dark car park needs more certainty");
});

function walk(list,{speed=0,from=0}={}) {
  const users=new RoadUsers();
  list.forEach((boxes,i)=>users.observe(boxes,w,h,from+i*250,from+i*250+100,speed));
  return users;
}
test("three sightings in a row are needed, and it stays fainter than a car",()=>{
  const still=[seen(15,3)];
  assert.equal(walk([still,still]).sample(400,0,[]).length,0);
  assert.equal(walk([still,[],still,still]).sample(900,0,[]).length,0);
  const users=walk([still,still,still]);
  users.sample(600,0,[]);
  const [u]=users.sample(1000,0,[]);
  assert.ok(u.opacity>.4 && u.opacity<=.8);
  assert.ok(Math.abs(u.xf-15)<.5 && Math.abs(u.yl-3)<.2);
  assert.equal(u.kind,"person");
});
test("a standing person comes closer at the speed of the car between pictures",()=>{
  const speed=10, boxes=[0,1,2,3].map(i=>[seen(30-i*2.5,4)]);
  const users=walk(boxes,{speed});
  const a=users.sample(850,speed,[])[0].xf, b=users.sample(950,speed,[])[0].xf;
  assert.ok(Math.abs(a-b-1)<.15);
  assert.ok(Math.abs(b-20.5)<1.2);
});
test("a person keeping up with traffic is drawn as a rider",()=>{
  const speed=12, users=walk(Array.from({length:12},(_,i)=>[seen(12+i*.02,-2)]),{speed});
  users.sample(2800,speed,[]);
  assert.equal(users.sample(2850,speed,[])[0].kind,"bike");
});
test("someone who is no longer seen fades and is gone within 1.2 seconds",()=>{
  const still=[seen(15,3)], users=walk([still,still,still,still]);
  users.sample(800,0,[]);
  const before=users.sample(1100,0,[])[0].opacity;
  const fading=users.sample(1600,0,[])[0];
  assert.ok(!fading || fading.opacity<before);
  assert.equal(users.sample(1990,0,[]).length,0);
});
test("a motorcycle the radar already shows is not drawn twice",()=>{
  const still=[seen(15,1,1.6,"bike")], users=walk([still,still,still]);
  users.sample(600,0,[]);
  assert.equal(users.sample(700,0,[{xf:15.5,yl:1.2,opacity:1}]).length,0);
  assert.equal(users.sample(710,0,[{xf:15.5,yl:-3,opacity:1}]).length,1);
});
test("late or reordered pictures are ignored",()=>{
  const users=new RoadUsers(), still=[seen(15,3)];
  for(let i=0;i<4;i++) users.observe(still,w,h,1000,1100,0);
  users.observe(still,w,h,1200,2100,0);
  assert.equal(users.sample(2100,0,[]).length,0);
});
test("steps are shown for a lasting movement only",()=>{
  const follow=(place,speed=0)=>{
    const users=new RoadUsers(); let last;
    for (let t=0;t<=5000;t+=50) {
      if (t%250===0) users.observe([seen(...place(t/1000))],w,h,t,t+40,speed);
      last=users.sample(t+45,speed,[])[0] ?? last;
    }
    return last;
  };
  const still=follow(()=>[15,3]);
  assert.deepEqual([still.along,still.side],[0,0]);
  const shaky=follow(t=>[15+(Math.round(t*4)%2 ? .25 : -.25),3+(Math.round(t*4)%2 ? .08 : -.08)]);
  assert.deepEqual([shaky.along,shaky.side],[0,0],"an unsteady outline is not a step");
  const crossing=follow(t=>[12,-4+1.4*t]);
  assert.ok(crossing.side>1 && crossing.side<1.8,"crossing to the left "+crossing.side);
  assert.equal(follow(t=>[30-8*t*.5,-4+1.4*t],4).side,0,"not while the own car moves");
});
test("a step keeps both feet near the ground and swings legs and arms apart",()=>{
  for (let i=0;i<16;i++) {
    const w=i/16*Math.PI*2, one=stride(Math.sin(w),Math.max(0,Math.cos(w)),-1), two=stride(Math.sin(w+Math.PI),Math.max(0,Math.cos(w+Math.PI)),1);
    assert.ok(Math.min(one.foot[1],two.foot[1])<.1,"one foot carries");
    assert.ok(Math.max(one.foot[1],two.foot[1])<.3);
    if (Math.abs(Math.sin(w))>.5) assert.ok(one.foot[2]*two.foot[2]<0 && one.foot[2]*one.hand[2]<0);
  }
  assert.equal(walkPose(0),0);
  assert.equal(walkPose(1.25*.5),8);
  assert.ok(walkPose(-.1)>=0 && walkPose(-.1)<16);
});

import {matchCamera} from "../www/assets/camera-fusion.mjs";
test("recent radar horizon vetoes a disputed pairing without creating a car",()=>{
  const h=new HorizonTrim(), xf=18.5, f=640*.77/20;
  const box={x:304,r:349,b:360*.445+1.4*f-25,y:135,type:"car",score:.92};
  for(let i=0;i<5;i++) h.observe([{xf,box:{b:360*.474+1.4*f}}],640,360,100*i);
  const trim=h.recent(500), radar=[{xf,yl:0,id:1}];
  assert.ok(trim>.028);
  assert.equal(matchCamera(radar,[box],640,360).length,1);
  assert.equal(matchCamera(radar,[box],640,360,trim).length,0);
  assert.equal(matchCamera([],[box],640,360,trim).length,0);
  assert.equal(h.recent(1700),0);
});

test("pedestrian projection only uses a consistent, bounded radar horizon",async()=>{
  const {VehicleCamera}=await import("../www/assets/vehicle-camera.mjs");
  for(const [shifts,expected] of [
    [[.04,.04,.04,-.04,-.04],0],[[.04,.04,.04,.04,.04],.03],
    [[-.02,-.02,-.02,-.02,-.02],-.02]
  ]){
    const horizon=new HorizonTrim(),at=performance.now()-100;
    for(const shift of shifts)horizon.observe([{xf:20,box:seen(20,0,1.5,"person",shift)}],w,h,at);
    let used;
    const host={pending:{at,cars:[],width:w,height:h,speed:0},cropLimit:4,fastFrames:0,nextFrame:0,
      horizon,fusion:{observe:()=>[]},users:{observe(...args){used=args.at(-1)}},setStatus(){}};
    VehicleCamera.prototype.receive.call(host,{boxes:[],users:[],elapsed:75});
    assert.ok(Math.abs(used-expected)<.001,"projection correction "+used+" expected "+expected);
  }
});

test("repeated and reordered frames cannot erase the radar horizon or count as worker recovery",async()=>{
  const {VehicleCamera}=await import("../www/assets/vehicle-camera.mjs");
  const {CameraFusion}=await import("../www/assets/camera-fusion.mjs");
  const horizon=new HorizonTrim(),base=performance.now()-200;
  const host={horizon,users:new RoadUsers(),fusion:new CameraFusion(),baseOnly:true,recovery:0,
    cropLimit:1,fastFrames:0,nextFrame:0,setStatus(){}};
  const receive=at=>{
    host.pending={at,cars:[],width:w,height:h,speed:0};
    VehicleCamera.prototype.receive.call(host,{boxes:[],users:[],elapsed:75});
    assert.equal(host.pending,null);
  };
  receive(base);
  for(let i=0;i<5;i++) horizon.observe([{xf:20,box:seen(20,0,1.5,"person",.02)}],w,h,base);
  for(const at of [base-50,base,NaN,performance.now()+5000])receive(at);
  assert.ok(horizon.recent(base+50)>.019);
  assert.equal(host.recovery,1);
  assert.equal(host.baseOnly,true);
  receive(base+50);
  receive(base+100);
  assert.equal(host.baseOnly,false);
});
