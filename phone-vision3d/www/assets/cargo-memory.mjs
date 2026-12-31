// Lorries and buses are detected in only some frames at night. Count votes
// on one radar track across missed frames instead of asking for a run of
// consecutive ones. Radar presence and position are never changed here.
const passenger=["car","suv","van"], windowMs=6000, outlineMs=30000;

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

// A close, clear view of a car, SUV or van. Lorries almost never get one.
export function clearPassenger(box) {
  const look=box?.appearance;
  return look?.length===4 && box.score>=.45 && look[3]<.15 && Math.max(look[0],look[1],look[2])>=.50;
}

export class CargoMemory {
  constructor() { this.tracks=new Map(); this.outlines=new Map(); }
  clear() { this.tracks.clear(); this.outlines.clear(); }
  forget(id) { this.tracks.delete(id); this.outlines.delete(id); }

  // An SUV pulling away shrinks into lorry-like boxes. What was seen
  // clearly on the same track outlasts the short vote window.
  known(id,box,at) {
    const seen=(this.outlines.get(id)||[]).filter(t=>at-t<=outlineMs);
    if (clearPassenger(box)) seen.push(at);
    if (seen.length) this.outlines.set(id,seen);
    else this.outlines.delete(id);
    return seen.length>=4;
  }

  // Returns the type to keep, "mixed" when large-vehicle votes are
  // contradicted by passenger votes, or null without enough evidence.
  observe(id,kind,at,known=false) {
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
    // Scattered votes stop here. A steady, direct lorry decision still wins.
    if (known || large<3 || n.passenger>.25*large) return null;
    // The rear of a tank or box lorry collects bus votes too.
    if (n.bus>=2 && n.bus>=2*n.truck) return "bus";
    return n.truck>=2 && n.truck>=n.bus ? "truck" : null;
  }
}
