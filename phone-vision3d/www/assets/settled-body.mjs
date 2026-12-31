// Sedan and SUV votes alternate on hatchbacks and compact SUVs. Once one
// side clearly leads over several seconds on the same radar track, a short
// run of the other cannot flip the mesh. A lasting change still wins.
const windowMs=8000;

export class SettledBody {
  constructor() { this.tracks=new Map(); }
  clear() { this.tracks.clear(); }
  forget(id) { this.tracks.delete(id); }

  observe(id,box,at) {
    const votes=(this.tracks.get(id)||[]).filter(v=>at-v.at<=windowMs);
    // Unreviewed boxes carry a default label and say nothing here.
    const look=box?.appearance;
    if (look && !box.generic) {
      // Night tail lamps turn many van views into sedan votes. Any repeated
      // van outline keeps this rule from cementing that mistake.
      const van=box.type==="van" || look[2]>=Math.max(look[0],look[1]);
      if (van) votes.push({at,type:"van"});
      else if (box.type==="car" || box.type==="suv") votes.push({at,type:box.type});
    }
    if (!votes.length) {
      this.tracks.delete(id);
      return null;
    }
    this.tracks.set(id,votes);
    if (votes.length<8 || at-votes[0].at<3000) return null;
    const van=votes.filter(v=>v.type==="van").length;
    if (van>=2 && van>=.08*votes.length) return null;
    const suv=votes.filter(v=>v.type==="suv").length;
    if (suv>=.65*votes.length) return "suv";
    return votes.length-suv-van>=.65*votes.length ? "car" : null;
  }
}
