
import test from "node:test";
import assert from "node:assert/strict";
import {SteadyPose} from "../www/assets/steady-pose.mjs";
test("a single remote fix cannot drag the street and a stable relocation is accepted",()=>{
 const pose=(x,y=0)=>({source:"gps",x,y,scale:1,course:0,lat:0,lon:0});
 const s=new SteadyPose();
 s.update([pose(0)],10,0);
 assert.equal(s.update([pose(45)],10,50),null);
 assert.equal(s.update([pose(0,1)],10,100).x,0);
 assert.equal(s.update([pose(48)],10,120),null);
 assert.equal(s.update([pose(92)],10,300),null);
 assert.equal(s.update([pose(92,2)],10,500),null);
 assert.equal(s.update([pose(92,4)],10,680).x,92);
});
test("a missing fix during a relocation does not resurrect old map geometry",()=>{
 const s=new SteadyPose(),p={source:"gps",x:0,y:0,scale:1,course:0,lat:0,lon:0};
 s.update([p],15,0);
 s.update([{...p,x:80}],15,50);
 assert.equal(s.update([],15,130),null);
 assert.equal(s.update([],0,260),null);
 s.reset();
 assert.equal(s.update([p],0,300),p);
});

import {lineOpacity} from "../www/assets/live-depth.mjs";
test("held markings fade on the existing deadline and ease back independently",()=>{
 const a=[];
 assert.equal(lineOpacity(a,1,400,5,.02),1);
 assert.equal(lineOpacity(a,1,400,235,.02),.5);
 assert.equal(lineOpacity(a,2,Infinity,235,.02),1);
 assert.equal(lineOpacity(a,1,400,400,.02),0);
 assert.equal(lineOpacity(a,1,Infinity,401,.02),.12);
 assert.equal(lineOpacity(a,1,Infinity,900,.5),1);
});
