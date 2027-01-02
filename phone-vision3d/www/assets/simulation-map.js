import {approachLane,exitLane,loopRamp} from "./demo-interchange.mjs";
import {edgeAt,laneShift} from './demo-boulevard.mjs';
import {demoSite} from "./demo-tour.mjs";
import { lapType } from './demo-corners.mjs';
import { sceneryObject, addRoadLevels } from './map-scenery.js';
import { RoadNet, roadWay, assignPiers } from './road-levels.mjs';

const sampleStep = 2;
const blockLength = 44;
const chunkLength = blockLength * 4;
// A loop of road features to look at: a junction, an overpass, a way out and a way in.
const circuit = chunkLength * 6;
const places = { junction: 220, overpass: 400, exit: 590, merge: 960 };

/** Metres to the next way out of the loop. */
export const nextExit = s => ((places.exit - s) % circuit + circuit) % circuit;

function variation(block, side, salt) {
  let value = Math.imul(block * 2 + (side > 0 ? 1 : 0) + salt * 923, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

export class SimulationMap {
  constructor(roadHeading, roadEdges) {
    this.roadHeading = roadHeading;
    this.roadEdges = roadEdges;
    this.map = { origin: [0, 0], objects: [], attribution: '' };
    this.reset();
  }

  reset() {
    this.firstSample = -chunkLength / sampleStep;
    this.road = [[0, 0]];
    this.chunks = new Map();
    this.nearbyChunk = null;
    this.map.objects = [];
    this.map.net = null;
  }

  fillRoad(until) {
    let index = this.firstSample + this.road.length - 1;
    while (index * sampleStep < until) {
      const [east, north] = this.road.at(-1);
      const angle = this.roadHeading((index + 0.5) * sampleStep);
      this.road.push([east + Math.cos(angle) * sampleStep, north + Math.sin(angle) * sampleStep]);
      index++;
    }
  }

  point(station, lateral) {
    const step = station / sampleStep;
    const index = Math.floor(step);
    const [eastA, northA] = this.road[index - this.firstSample];
    const [eastB, northB] = this.road[index + 1 - this.firstSample];
    const weight = step - index;
    const angle = this.roadHeading(station);
    return [eastA + (eastB - eastA) * weight - Math.sin(angle) * lateral,
      northA + (northB - northA) * weight + Math.cos(angle) * lateral];
  }

  buildChunk(chunk) {
    const features = [];
    const start = chunk * chunkLength;
    for (let block = start / blockLength; block < (start + chunkLength) / blockLength; block++) {
      const station = block * blockLength;
      // Continue the synthetic asphalt beneath the sensor ribbons.
      // Beyond their shared horizon only this unmarked map surface remains.
      const at=station%circuit;
      if(lapType(station)===2 && at>=440 && at<616)continue;
      if(lapType(station) && at>=88 && at<660 && (lapType(station)!==1||at>=440)){
        const path=Array.from({length:12},(_,i)=>this.point(station+i*4,0));
        features.push(sceneryObject('road',false,[path],0,
          Math.abs(this.roadEdges[0]-this.roadEdges[1])-.12));
      }
      for (const edge of this.roadEdges) {
        const sign = Math.sign(edge);
        const sidewalkCenter = edge + sign * 1.9;
        const pavement = [];
        for (let offset = 0; offset <= blockLength; offset += 4) {
          if (this.paved(station + offset, sign)) pavement.push(this.point(station + offset, sidewalkCenter));
        }
        const taken = this.taken(station, sign);
        const sidewalk = pavement.length > 1 && sceneryObject('sidewalk', false, [pavement], 0, 2);
        if (sidewalk) features.push(sidewalk);

        // A town around the junction, scattered houses elsewhere.
        const town = this.town(station);
        const setback = edge + sign * (10.5 + 2.7 * variation(block, sign, 1));
        const farEdge = setback + sign * ((town ? 15 : 8.5) + 7 * variation(block, sign, 2));
        const front = station + (town ? 2 : 7) + 4 * variation(block, sign, 3);
        const back = front + (town ? 30 : 13) + (town ? 7 : 11) * variation(block, sign, 4);
        const height = town ? 11 + 26 * variation(block, sign, 5) : 4.5 + 8 * variation(block, sign, 5);
        const ring = [
          this.point(front, setback), this.point(back, setback),
          this.point(back, farEdge), this.point(front, farEdge),
        ];
        const building = !taken && sceneryObject('building', true, [ring], height, 0);
        if (building) features.push({...building, shade: variation(block, sign, 6), levels: Math.max(1,Math.round(height/3.3)),
          facade: town ? (variation(block,sign,7)>.55 ? 'office' : height>21 ? 'home' : 'neutral') : 'home'});
      }
    }
    return features;
  }

  town(station) { return ((station % circuit) + circuit) % circuit < 360; }

  // The sidewalk ends at the corner of a street and leaves room for a ramp.
  paved(station, sign) {
    const at = ((station % circuit) + circuit) % circuit;
    if(at>=424&&at<=675)return false;
    if(lapType(station)===1 && at>=80&&at<=455)return false;
    if(lapType(station) && at>178 && at<402)return false;
    if ((at>=675 && at<=886) || at>=984 || (at>=52 && at<=200)) return false;
    return Math.abs(at - places.junction) > 15 && !(sign < 0 && (at > places.exit - 4 && at < places.exit + 150 || at > places.merge - 150 && at < places.merge + 4));
  }

  // Blocks that a side road or a ramp runs through stay free of houses.
  taken(station, sign) {
    const at = ((station % circuit) + circuit) % circuit, near = (from, to) => at + blockLength > from && at < to;
    if(!lapType(station)&&sign<0&&near(300,447))return true;
    if(lapType(station)===1&&near(65,455))return true;
    if(lapType(station)&&near(165,410))return true;
    return near(48,202) || near(665,891) || near(983,1056) || (sign>0 && (near(240,380) || near(429,642))) || near(places.junction - 12, places.junction + 12) || near(places.overpass - 16, places.overpass + 16) ||
      sign < 0 && (near(places.exit - 108, places.exit + 150) || near(places.merge - 150, places.merge + 10));
  }

  // The same road net a downloaded map gives, for the stretch in memory.
  roads(first, last) {
    const net = new RoadNet(), objects = [], from = first * chunkLength, to = (last + 3) * chunkLength;
    const lane = -this.roadEdges[0] > 0 ? this.roadEdges[0] : this.roadEdges[1];
    const piers = [];
    const middle = (this.roadEdges[0] + this.roadEdges[1]) / 2, crossings = [];
    const add = (tags, points, keys) => {
      const way = net.add({...roadWay(tags), scale: 1}, points, keys.map((k, i) => k ?? `${tags.id}/${i}`));
      if (way.deck) return;
      if (tags.id !== 'main' && !tags.id.startsWith('arm')) objects.push({...sceneryObject('road', false, [points], 0, way.width), way});
    };
    const main = [], mainKeys = [], joints = new Map();
    this.map.entrances=[];
    for (let loop = Math.floor(from / circuit) - 1; loop <= Math.ceil(to / circuit); loop++) {
      // Keep the coast, railway and town on the same repeating route.
      // Only create complete features within the sampled road buffer.
      const base = loop * circuit;
      const pt = (at, side) => this.point(base + at, side);
      const fits = (a,b) => base+a >= from && base+b < to;
      if(loop%3===2 && fits(435,585)){
        demoSite(objects,pt,sceneryObject);
        this.map.entrances.push(pt(550,0));
      }
      if(loop%3===0 && fits(490,520)){
        net.tolls??=new Map();
        net.tolls.set('m'+(base+506),true);
      }
      if (fits(432,636)) {
        const shore = [];
        for (let i=0; i<=17; i++) shore.push(pt(432+12*i, 19+2*Math.sin(i*.55)));
        for (let i=17; i>=0; i--) shore.push(pt(432+12*i, 115));
        objects.push({...sceneryObject('water',true,[shore],0,0), marine:true});
        for(let s=432; s<636; s+=12) {
          const rail=[pt(s,14.8),pt(s+12,14.8),pt(s+12,15),pt(s,15)];
          objects.push({...sceneryObject('rail',true,[rail],.85,.2), barrier:'guard_rail'});
        }
      }
      if(loop%3===1){
        if(fits(140,146)){
          objects.push({...sceneryObject("stop",false,[[pt(136,6.55)]],3.1,.72),barrier:"stop",demoCanopy:pt(145,6.55)});
          const alley=[pt(143,-8.65),pt(143,-28),pt(143,-47)];
          objects.push(sceneryObject("road",false,[alley],0,5.7));
        }
        const outside=(at,sign,d)=>pt(at,edgeAt(at,sign)+sign*d);
        // Keep the approaches and the block between junctions on the same
        // fixed survey as the curve. Leave all four sight triangles clear.
        for(const [front,back] of [[118,140],[146,169],[254,272],[275,291],[367,388],[395,414]]){
          if(!fits(front,back))continue;
          for(const sign of [-1,1]){
            const height=3+variation(front,sign,3)*12;
            const ring=[outside(front,sign,5),outside(back,sign,5),outside(back,sign,15),outside(front,sign,15)];
            objects.push({...sceneryObject('building',true,[ring],height,0),facade:'office',
              levels:Math.max(1,Math.round(height/3)),shade:variation(front,sign,4)});
            objects.push(sceneryObject('sidewalk',false,[[outside(front,sign,1.12),outside(back,sign,1.12)]],0,2.2));
          }
        }
        // Pairs are spaced along the pavement, not over the crossing.
        for(const at of [138,169,257,283,373,403]){
          if(!fits(at-2,at+2))continue;
          for(const side of [-1,1]){
            const lamp=sceneryObject('lamp',false,[[outside(at,side,1.75)]],5.8,0);
            objects.push({...lamp,barrier:'lamp',lit:true});
          }
        }
        // Continue the two tangents through each bend to form the other
        // two arms of the intersection. Keep markings across straight lanes.
        for(const at of [220,327]){
          if(!fits(at-38,at+38))continue;
          const s=base+at;
          joints.set(s,'turn'+s);
          for(const path of cornerWalks(pt(at-24,laneShift(at)+3.5),pt(at+24,laneShift(at)+3.5),
              this.roadHeading(s-24),this.roadHeading(s+24),10.4)){
            objects.push({...sceneryObject('sidewalk',false,[path],0,2.35),demoCorner:true});
          }
          const inner=at===220?10.4:-3.4;
          const arc=Array.from({length:31},(_,i)=>pt(at-30+2*i,inner));
          objects.push({...sceneryObject('sidewalk',false,[arc],0,2.3),demoCorner:true});
          for(const side of [-1,1]){
            const edge=at+side*24;
            const p=pt(edge,0),theta=this.roadHeading(base+edge);
            const toward=d=>[p[0]-side*d*Math.cos(theta),p[1]-side*d*Math.sin(theta)];
            add({id:'arm'+s+'-'+side,highway:'secondary',lanes:'5'},[p,toward(22),toward(150)],[null,null,null]);
            crossings.push([-1,1].map(sign=>pt(at+side*34,edgeAt(at+side*34,sign))));
            // The two city junctions share a block. Only build along
            // the open ends of each arm, outside the turning envelope.
            const lot=(d,l)=>{
              const [x,y]=toward(d);
              l+=laneShift(at)+3.5+3.5*Math.sign(l);
              return [x-l*Math.sin(theta),y+l*Math.cos(theta)];
            };
            for(const sign of [-1,1]){
              const walk=[lot(44,7.35*sign),lot(132,7.35*sign)];
              objects.push(sceneryObject('sidewalk',false,[walk],0,1.8));
              for(const d of [47,74,104]){
                const depth=sign*23;
                const ring=[lot(d,11*sign),lot(d+19,11*sign),lot(d+19,depth),lot(d,depth)];
                const levels=3+((at+d+(sign+1)*2)%6);
                objects.push({...sceneryObject('building',true,[ring],levels*3.2,0),
                  levels,shade:variation(at+d,sign,6),facade:d===74?'office':'home'});
              }
            }
            crossings.push([-1,1].map(sign=>lot(at===327&&side<0?51:44,5.75*sign)));
          }
        }
      }
      if(loop%3===2 && fits(263,337)){
        const [x,y]=pt(300,27.7);
        const ring=Array.from({length:40},(_,i)=>{
          const a=i*Math.PI/20;
          return [x+17*Math.cos(a),y+17*Math.sin(a)];
        });
        objects.push({...sceneryObject('island',true,[ring],0,0),demoGarden:true});
        for(const at of [279,321]) {
          const arm=[pt(at,0),pt(at,-16),pt(at,-48)];
          add({id:'rotary'+(base+at),highway:'secondary',lanes:'2'},arm,[null,null,null]);
        }
      }
      if (!lapType(base) && fits(245,374)) {
        for(const [kind,side] of [['track',15],['bank',19]]) {
          const points=Array.from({length:13},(_,i)=>pt(245+10*i,side));
          objects.push(sceneryObject(kind,false,[points],0,2));
        }
        const island=[pt(249,-8),pt(265,-8),pt(257,-9.5)];
        objects.push(sceneryObject('island',true,[island],0,0));
        for (let s=250; s<=370; s+=30) {
          objects.push({...sceneryObject('lamp',false,[[pt(s,9)]],6,0),barrier:'lamp',lit:true});
        }
        objects.push({...sceneryObject("stop",false,[[pt(314,-8.4)]],3.1,.72),barrier:"stop"});
        net.signs.set('m'+(base+308),{traffic_sign:'KR:133'});
      }
      // The demonstration route alone has a synthetic river crossing.
      const bank = loop*circuit+705;
      if(bank>=from && bank+144<to) {
        const ring=[];
        for(const side of [1,-1]) for(let k=0;k<=12;k++) {
          const t=side>0?k:12-k;
          ring.push(this.point(bank+t*12,side*(112+5*Math.sin(.6*t))));
        }
        const river=sceneryObject('water',true,[ring],0,0);
        if (river) objects.push(river);
      }
      for (const [name, at] of Object.entries(places)) {
        if(loop%3===2 && name==='exit')continue;
        if(lapType(base) && (name==='junction'||name==='overpass'))continue;
        const s = loop * circuit + at;
        if (s < from + 170 && name === 'merge' || s < from + 30 || s > to - 190) continue;
        if (name !== 'overpass') joints.set(s, name + s);
        const line = (list) => list.map(([ds, d]) => this.point(s + ds, d));
        if (name === 'junction') {
          add({id: name + s, highway: 'secondary', lanes: '4'}, line([[0, 120], [0, 60], [0, middle], [0, -60], [0, -120]]), [null, null, name + s, null, null]);
          for (const ds of [-11, 11]) crossings.push([this.point(s + ds, this.roadEdges[0]), this.point(s + ds, this.roadEdges[1])]);
          // Across the side street too, in line with the pavement.
          for (const edge of this.roadEdges) {
            const d = edge + Math.sign(edge) * 4.2;
            crossings.push([this.point(s - 6.4, d), this.point(s + 6.4, d)]);
          }
        } else if (name === 'overpass') {
          piers.push(...line([[6,30],[2.2,11],[-2.2,-11],[-6,-30]]));
          // Demonstration only: a narrow inlet runs under the outer pier
          // and shares the coast edge. Keep the through carriageway dry.
          const inlet=line([[-15,112],[-12,87],[-19,62],[-17,48],[-11,35],[-6,29],
            [1,25],[9,23],[16,22],[24,19],[32,14],[32,43],[21,41],[14,37],
            [9,36],[4,38],[-1,44],[-4,57],[3,82],[5,112]]);
          objects.push(sceneryObject("water",true,[inlet],0,0));
          add({id: 'west' + s, highway: 'primary', lanes: '4'}, line([[24, 150], [18, 90]]), [null, 'west' + s]);
          add({id: name + s, highway: 'primary', lanes: '4', bridge: 'yes', layer: '1'}, line([[18, 90], [6, 30], [-6, -30], [-18, -90]]), ['west' + s, null, null, 'east' + s]);
          if(s-90>=from){
            const path=loopRamp().map(([ds,d,h,w])=>[...this.point(s+ds,d),h,w]);
            const loopDeck=sceneryObject("deck",false,[path],0,4.4);
            objects.push({...loopDeck,way:net.ways.at(-1),demoLoop:true});
          }
          add({id: 'east' + s, highway: 'primary', lanes: '4'}, line([[-18, -90], [-24, -150]]), ['east' + s, null]);
        } else {
          const out = exitLane();
          const path = name === 'exit' ? out : [...approachLane().slice(0,-8),[0,middle]];
          add({id: name + s, highway: 'trunk_link', lanes:name==='exit'?'2':'1', width:name==='exit'?'6.9':'4.2', destination: name==='exit' ? '모의 분기' : '', oneway: 'yes'}, line(path),
            path.map((_, i) => i === (name === 'exit' ? 0 : path.length - 1) ? name + s : null));
        }
      }
    }
    const stops = new Set(joints.keys());
    for (let s = from; s <= to - sampleStep; s += 22) {
      stops.add(s);
      if(lapType(s)&&s%circuit>=154&&s%circuit<=396){
        for(let d=4;d<22&&s+d<=to-sampleStep;d+=4)stops.add(s+d);
      }
    }
    for (const s of [...stops].sort((a, b) => a - b)) { main.push(this.point(s, middle)); mainKeys.push(joints.get(s) ?? 'm' + s); }
    add({id: 'main', highway: 'trunk', oneway: 'yes', lanes: '3'}, main, mainKeys);
    addRoadLevels(net, objects, { bridge: 0, crossing: 0 });
    if(piers.length) assignPiers(objects.filter(o=>!o.demoLoop),piers);
    for (const line of crossings) objects.push({...sceneryObject('crossing', false, [line], 0, 3.4), ladder:true, step: .86});
    this.map.net = net;
    return objects.filter(item => item.kind !== 'patch');
  }

  prepare(station) {
    const chunk = Math.floor(station / chunkLength);
    if (chunk === this.nearbyChunk) return;
    if ((chunk - 1) * chunkLength / sampleStep < this.firstSample) this.reset();

    const first = Math.max(-1, chunk - 1);
    const last = chunk + 1;
    this.fillRoad((last + 3) * chunkLength + sampleStep);
    for (const key of this.chunks.keys()) {
      if (key < first || key > last) this.chunks.delete(key);
    }
    for (let index = first; index <= last; index++) {
      if (!this.chunks.has(index)) this.chunks.set(index, this.buildChunk(index));
    }
    this.map.objects = [...this.chunks.values()].flat().concat(this.roads(first, last));
    this.nearbyChunk = chunk;

    const cutoff = first * chunkLength / sampleStep;
    if (cutoff > this.firstSample) {
      this.road.splice(0, cutoff - this.firstSample);
      this.firstSample = cutoff;
    }
  }

  pose(ego) {
    if (!Number.isFinite(ego?.s) || ego.s < 0) return null;
    this.prepare(ego.s);
    const [x, y] = this.point(ego.s, ego.d);
    const course = Math.PI / 2 - this.roadHeading(ego.s) - Math.atan2(ego.vd, Math.max(1, ego.v));
    return { x, y, course, scale: 1 };
  }
}


export function structurePreview(source) {
  const at = source.ego.s % circuit;
  const bridge = at >= 675 && at < 886 ? 886-at : 0;
  const garage=lapType(source.ego.s)===2 && at>=474 && at<610;
  const underpass = garage || at >= 868; // 126 m, the passage mesh horizon
  const entry = (garage ? 550 : underpass ? 994 : 65)-at, exit = (garage ? 585 : underpass ? 1032 : 196)-at;
  const tunnel = (underpass||!lapType(source.ego.s)) && exit > -24 ? {entry, exit, underpass, garage,
    center: x => -source.toEgo(source.ego.s+x,0).yl} : null;
  // Preview a crest at each end of the river crossing.
  return {bridge,tunnel,slope:previewSlope(at+22),farSlope:previewSlope(at+54)};
}

export function structureZone(s) {
  const at = ((s % circuit) + circuit) % circuit;
  return at>=983 || (at>=48 && at<=202) || (at>=379 && at<=421) || (at>=665 && at<=891);
}

// Simulated pedestrians should not walk inside a portal, on a ramp or on the river.
export function onTownStreet(s) {
  const at = s % circuit;
  if(lapType(s)&&at<425)return false;
  return (at >= 240 && at <= 370);
}

export function previewSlope(at) {
  const lobe = center => Math.abs(at-center) >= 40 ? 0 : .5+.5*Math.cos((at-center)*Math.PI/40);
  return .55*(lobe(613)-lobe(685)-lobe(874)+lobe(941))-.54*lobe(985)+.46*lobe(1045);
}

// Round the three outside corners. The inside one is occupied by the
// continuous turning road. Work from the two surveyed tangents.
export function cornerWalks(a,b,heading,exit,width=7.35){
  const u=[Math.cos(heading),Math.sin(heading)], v=[Math.cos(exit),Math.sin(exit)];
  const det=u[0]*v[1]-u[1]*v[0];
  if(Math.abs(det)<.94)return [];
  const t=((b[0]-a[0])*v[1]-(b[1]-a[1])*v[0])/det;
  const origin=a.map((x,i)=>x+t*u[i]);
  return [[1,1],[1,-1],[-1,-1]].map(([su,sv])=>{
    const point=(x,y)=>origin.map((p,i)=>p+(x+width-7.35)*su*u[i]+(y+width-7.35)*sv*v[i]);
    const path=[point(19,7.35)];
    for(let i=0;i<=10;i++){
      const angle=i*Math.PI/20;
      path.push(point(12-4.65*Math.sin(angle),12-4.65*Math.cos(angle)));
    }
    path.push(point(7.35,19));
    return path;
  });
}
