// Lorries and buses are detected in only some frames at night. Count votes
// on one radar track across missed frames instead of asking for a run of
// consecutive ones. Radar presence and position are never changed here.
const passenger=["car","suv","van"], windowMs=6000;

// A bus stands about 3 m tall. Small lorries reach the bus detector too.
export const tooLowForBus=(box,car,width)=>box.y>4 &&
  (box.b-box.y)*(car.xf+1.5)/(.77*width)<2.5;

export function voteKind(box,foreign=false,low=false) {
  // The default sedan label of a small, unreviewed box is no evidence.
  if (!box || box.generic) return null;
  if (box.type==="truck" || box.type==="heavy") return "truck";
  if (box.type==="bus") return low ? "maybeTruck" : "bus";
  // A body that looks like no passenger car makes its passenger vote void.
  if (passenger.includes(box.type)) return foreign ? null : "passenger";
  if (box.type || !(box.score>=.40)) return null;
  if (box.id===5) return low ? "maybeTruck" : "maybeBus";
  return box.id===7 ? "maybeTruck" : null;
}

export class CargoMemory {
  constructor() { this.tracks=new Map(); }
  clear() { this.tracks.clear(); }
  forget(id) { this.tracks.delete(id); }

  // Returns the type to keep, "mixed" when large-vehicle votes are
  // contradicted by passenger votes, or null without enough evidence.
  observe(id,kind,at) {
    const votes=(this.tracks.get(id)||[]).filter(v=>at-v.at<=windowMs);
    if (kind) votes.push({at,kind});
    if (!votes.length) {
      this.tracks.delete(id);
      return null;
    }
    this.tracks.set(id,votes);
    const n={truck:0,bus:0,maybeTruck:0,maybeBus:0,passenger:0};
    for (const v of votes) n[v.kind]++;
    const large=n.truck+n.bus+n.maybeTruck+n.maybeBus;
    if (large && n.passenger>=2 && n.passenger>=.5*large) return "mixed";
    if (large<3 || n.passenger>.25*large) return null;
    if (n.bus>=2 && n.bus>n.truck) return "bus";
    return n.truck>=2 && n.truck>=n.bus ? "truck" : null;
  }
}
