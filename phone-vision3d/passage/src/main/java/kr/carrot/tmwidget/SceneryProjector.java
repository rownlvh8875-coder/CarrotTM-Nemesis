package kr.carrot.tmwidget;

import java.util.Arrays;
import java.util.Comparator;

/** Projects only nearby saved features. A retained track can reproject the same map at a new station. */
final class SceneryProjector {
    static final int MAX_RING = 64;
    private static final double BACK = -42, FRONT = 125, SIDE = 62;
    // Extend the polygon clip beyond the selection window so tall facades at its edge remain continuous.
    private static final float[] CLIP = {-74, 157, -94, 94};
    private final float[][] scratchX = {new float[MAX_RING * 16], new float[MAX_RING * 16]};
    private final float[][] scratchY = {new float[MAX_RING * 16], new float[MAX_RING * 16]};
    private final Selection buildings = new Selection(18), trees = new Selection(14), woods = new Selection(4);
    private Index previousIndex;
    private double bestScore, nextScore;
    private boolean locked;
    private boolean ambiguousMatch;
    boolean ambiguousMatch() { return ambiguousMatch; }
    private int segment, direction;
    private double station;
    private Geometry matched;
    private float entryM, exitM;
    private double egoE, egoN, cos, sin, heading;
    private Scenery previous = Scenery.EMPTY;

    Scenery project(Scenery.Area area, double lat, double lon, float headingDeg) {
        if (area == null || !area.contains(lat, lon) || !(headingDeg >= 0 && headingDeg <= 360)) {
            previousIndex = null;
            ambiguousMatch = false;
            previous = Scenery.EMPTY;
            return previous;
        }
        return local(area.index, (lon-area.centerLon)*area.metresLon, (lat-area.centerLat)*area.metresLat,
                headingDeg == 360 ? 0 : headingDeg, true);
    }

    Scenery local(Index index, double east, double north, double degrees, boolean osm) {
        if (previousIndex == index && egoE == east && egoN == north && heading == degrees) return previous;
        previousIndex = index;
        previous = render(index, east, north, degrees, osm, null, false);
        return previous;
    }

    Scenery along(Track track, boolean recovering) {
        previousIndex = null;
        return render(track.index, track.east(), track.north(), track.bearing+track.headingBias,
                true, track, recovering);
    }

    private Scenery render(Index index, double east, double north, double degrees, boolean osm,
                           Track track, boolean recovering) {
        egoE = east;
        egoN = north;
        heading = degrees;
        double angle = Math.toRadians(degrees);
        sin = Math.sin(angle);
        cos = Math.cos(angle);
        buildings.count = trees.count = woods.count = 0;
        bestScore = nextScore = Double.POSITIVE_INFINITY;
        locked = track != null;
        ambiguousMatch = false;
        matched = locked ? track.line : null;
        if (locked) select(track.line, track.segment, track.station, track.direction);

        // Axis-aligned envelope of the rotated ego window. The BVH rejects distant subtrees.
        double mid = (FRONT + BACK)*.5, len = (FRONT - BACK)*.5;
        double centerE = east + mid*sin, centerN = north + mid*cos;
        double extentE = len*Math.abs(sin) + SIDE*Math.abs(cos);
        double extentN = len*Math.abs(cos) + SIDE*Math.abs(sin);
        query(index, index.root, centerE-extentE, centerN-extentN, centerE+extentE, centerN+extentN);
        Scenery.Item[] items = new Scenery.Item[buildings.count + trees.count + woods.count];
        int used = emit(woods, items, 0);
        used = emit(buildings, items, used);
        used = emit(trees, items, used);
        if (!locked && osm && matched!=null) {
            // A second way within the lateral match window plus heading penalty is plausible too.
            if (nextScore<=5.1 || nextScore-bestScore<=2 || overlappingStation()) {
                ambiguousMatch=true;
                matched=null;
            } else if (!(direction>0 ? matched.ambiguousEnd : matched.ambiguousStart)) {
                Track aligned=new Track(index,matched,station,direction,segment,0,0,0);
                double e=egoE-aligned.east(), n=egoN-aligned.north();
                double left=-e*aligned.cos+n*aligned.sin, forward=e*aligned.sin+n*aligned.cos;
                track=aligned.at(station,left,forward,angleDifference(heading-aligned.bearing));
            }
        }
        Scenery.Passage passage = projectedPassage(track, locked, recovering);
        return used == 0 && passage == null ? Scenery.EMPTY
                : new Scenery(used == items.length ? items : Arrays.copyOf(items, used), osm, passage);
    }

    private void query(Index index, Node node, double left, double bottom, double right, double top) {
        if (node == null || node.hiE < left || node.hiN < bottom || node.loE > right || node.loN > top) return;
        if (node.a != null) {
            query(index, node.a, left, bottom, right, top);
            query(index, node.b, left, bottom, right, top);
            return;
        }
        for (int i=node.first; i<node.end; i++) {
            Geometry g = index.features[i];
            double de = g.centerE-egoE, dn = g.centerN-egoN;
            double x = sin*de + cos*dn, y = -cos*de + sin*dn;
            double ex = Math.abs(sin)*g.extentE + Math.abs(cos)*g.extentN;
            double ey = Math.abs(cos)*g.extentE + Math.abs(sin)*g.extentN;
            if (x+ex < BACK || x-ex > FRONT || Math.abs(y)-ey > SIDE) continue;
            if (Scenery.isPassage(g.kind)) {
                if (!locked) matchPassage(g);
                continue;
            }
            double nearestX = Math.max(0, Math.abs(x)-ex), nearestY = Math.max(0, Math.abs(y)-ey);
            Selection pick = g.kind == Scenery.BUILDING ? buildings : g.kind == Scenery.TREE ? trees : woods;
            pick.add(g, nearestX*nearestX + nearestY*nearestY);
        }
    }

    // Use the closest part of the way, then test its heading. A distant aligned segment
    // of a bending or crossing road cannot override its nearer, transverse segment.
    private void matchPassage(Geometry g) {
        int best = -1;
        double bestD2 = Double.POSITIVE_INFINITY, offset = 0, alignment = 0;
        for (int i=1; i<g.e.length; i++) {
            double len = g.station[i]-g.station[i-1];
            if (len < .05) continue;
            double e = egoE-g.e[i-1], n = egoN-g.n[i-1];
            double de = g.e[i]-g.e[i-1], dn = g.n[i]-g.n[i-1];
            double along = (e*de+n*dn)/len;
            double t = Math.max(0, Math.min(1, along/len));
            double a = e-de*t, b = n-dn*t, d2 = a*a+b*b;
            if (d2>bestD2+1e-6) continue;
            // Adjacent segments may have the same closest vertex. Use the heading to select the leg.
            double candidateAlignment=(sin*de+cos*dn)/len;
            if (d2<bestD2-1e-6 || Math.abs(candidateAlignment)>Math.abs(alignment)) {
                bestD2=d2; best=i; offset=along; alignment=candidateAlignment;
            }
        }
        if (best < 0) return;
        double len=g.station[best]-g.station[best-1];
        double de=(g.e[best]-g.e[best-1])/len, dn=(g.n[best]-g.n[best-1])/len;
        if (Math.abs(alignment)<.93) return;
        if (offset < 0 && best!=1 || offset > len && best!=g.e.length-1) {
            // An outside lane on a bend projects onto the shared vertex, between the two tangents.
            if (bestD2>4.5*4.5) return;
            offset=Math.max(0,Math.min(len,offset));
        }
        double lateral=Math.abs((egoE-g.e[best-1])*dn - (egoN-g.n[best-1])*de);
        if (lateral>4.5) return;
        double station=g.station[best-1]+offset, length=g.station[g.station.length-1];
        double entry=alignment>0 ? -station : station-length;
        double exit=alignment>0 ? length-station : station;
        if (entry>75 || exit< -35) return;
        // For approach previews, require the entrance to lie close to the current heading ray too.
        if (entry>0) {
            int portal=alignment>0 ? 0 : g.e.length-1;
            if (Math.abs(-cos*(g.e[portal]-egoE)+sin*(g.n[portal]-egoN))>5) return;
        }
        double score=Math.sqrt(bestD2)+8*(1-Math.abs(alignment));
        if (score>=bestScore) { nextScore=Math.min(nextScore,score); return; }
        nextScore=bestScore;
        bestScore=score;
        int direction=alignment>0 ? 1 : -1;
        select(g,best,station,direction);
    }

    private void select(Geometry way, int leg, double along, int dir) {
        matched=way; segment=leg; station=along; direction=dir;
        double length=way.station[way.station.length-1];
        entryM=(float)(dir>0 ? -along : along-length);
        exitM=(float)(dir>0 ? length-along : along);
    }

    // A folded way can put two physically distinct stations alongside the same observed pose.
    private boolean overlappingStation() {
        Geometry g=matched;
        for (int i=1;i<g.e.length;i++) {
            if (i==segment) continue;
            double length=g.station[i]-g.station[i-1];
            if (length<.05) continue;
            double de=(g.e[i]-g.e[i-1])/length, dn=(g.n[i]-g.n[i-1])/length;
            if (Math.abs(sin*de+cos*dn)<.93) continue;
            double e=egoE-g.e[i-1], n=egoN-g.n[i-1];
            double along=Math.max(0,Math.min(length,e*de+n*dn));
            if (Math.abs(g.station[i-1]+along-station)>12 && Math.hypot(e-along*de,n-along*dn)<=4.5)
                return true;
        }
        return false;
    }

    private Scenery.Passage projectedPassage(Track track, boolean estimated, boolean recovering) {
        if (matched==null) return null;
        Scenery.Passage p=new Scenery.Passage(matched.kind,entryM,exitM,matched.infoAt(segment),
                track,estimated,false,recovering,new float[20]);
        Arrays.fill(p.center,Float.NaN);
        double prevX=0,prevY=0;
        int begin=Track.segmentAt(matched,station-225)-1, end=Track.segmentAt(matched,station+225);
        for (int k=begin;k<=end;k++) {
            double e=matched.e[k]-egoE,n=matched.n[k]-egoN;
            double x=e*sin+n*cos,y=-e*cos+n*sin;
            if (k>begin && Math.abs(x-prevX)>.01) {
                int first=Math.max(0,(int)Math.ceil((Math.min(x,prevX)+24)/8));
                int last=Math.min(p.center.length-1,(int)Math.floor((Math.max(x,prevX)+24)/8));
                for (int i=first;i<=last;i++) {
                    float lateral=(float)(prevY+(y-prevY)*(8*i-24-prevX)/(x-prevX));
                    if (Float.isNaN(p.center[i]) || Math.abs(lateral)<Math.abs(p.center[i])) p.center[i]=lateral;
                }
            }
            prevX=x; prevY=y;
        }
        int first=0;
        while (first<p.center.length && Float.isNaN(p.center[first])) first++;
        if (first==p.center.length) {
            // Very short underpasses may fall entirely between samples.
            double e=matched.e[segment-1]-egoE,n=matched.n[segment-1]-egoN;
            Arrays.fill(p.center,(float)(-e*cos+n*sin));
        } else {
            Arrays.fill(p.center,0,first,p.center[first]);
            for (int i=first+1;i<p.center.length;i++) if (Float.isNaN(p.center[i])) p.center[i]=p.center[i-1];
        }
        return p;
    }

    static double angleDifference(double degrees) {
        return ((degrees+540)%360)-180;
    }

    /** Pose on one immutable local map, measured in OSM vertex order, in either driving direction. */
    static final class Track {
        final Index index;
        final Geometry line;
        final int direction, segment;
        final double station, lateral, forward, headingBias;
        final double bearing, sin, cos;

        private Track(Index index, Geometry line, double station, int direction, int segment,
                      double lateral, double forward, double headingBias) {
            this.index=index; this.line=line; this.station=station; this.direction=direction;
            this.segment=segment; this.lateral=lateral; this.forward=forward; this.headingBias=headingBias;
            // Turn both the heading and the vehicle's observed displacement continuously at vertices.
            int a=segmentAt(line,station-4), b=segmentAt(line,station+4);
            double e=coordinate(line.e,b,station+4)-coordinate(line.e,a,station-4);
            double n=coordinate(line.n,b,station+4)-coordinate(line.n,a,station-4);
            if (Math.hypot(e,n)<.05) {
                e=line.e[segment]-line.e[segment-1]; n=line.n[segment]-line.n[segment-1];
            }
            double angle=Math.atan2(direction*e,direction*n);
            bearing=Math.toDegrees(angle); sin=Math.sin(angle); cos=Math.cos(angle);
        }

        boolean sameRoad(Track other) {
            return other!=null && index==other.index && line==other.line && direction==other.direction;
        }

        Track at(double along, double left, double forward, double bias) {
            return new Track(index,line,along,direction,segmentAt(line,along),left,forward,bias);
        }

        // Permit extension on the portal tangent. The gap tracker bounds that extension to 50 m.
        static int segmentAt(Geometry g, double along) {
            int end=g.station.length-1, lo=1, hi=end;
            while (lo<hi) {
                int mid=(lo+hi)>>>1;
                if (g.station[mid]<along) lo=mid+1; else hi=mid;
            }
            while (lo<end && g.station[lo]<=g.station[lo-1]) lo++;
            while (lo>1 && g.station[lo]<=g.station[lo-1]) lo--;
            return lo;
        }

        private double coordinate(float[] values, int leg, double along) {
            double start=line.station[leg-1], length=line.station[leg]-start;
            return values[leg-1]+(values[leg]-values[leg-1])*(along-start)/length;
        }

        double east() {
            return coordinate(line.e,segment,station)+forward*sin-lateral*cos;
        }

        double north() {
            return coordinate(line.n,segment,station)+forward*cos+lateral*sin;
        }
    }

    private int emit(Selection picked, Scenery.Item[] items, int used) {
        for (int i=0; i<picked.count; i++) {
            Geometry g = picked.features[i];
            int n = g.e.length;
            boolean clip = false;
            for (int k=0; k<n; k++) {
                double e = g.e[k]-egoE, north = g.n[k]-egoN;
                float x = (float)(e*sin+north*cos), y = (float)(-e*cos+north*sin);
                scratchX[0][k] = x; scratchY[0][k] = y;
                clip |= x < CLIP[0] || x > CLIP[1] || y < CLIP[2] || y > CLIP[3];
            }
            if (clip && g.kind != Scenery.TREE) {
                for (int edge=0; edge<4 && n >= 3; edge++) n = clip(edge, n);
                if (n < 3) continue;
            }
            float[] x = Arrays.copyOf(scratchX[0], n);
            float[] y = Arrays.copyOf(scratchY[0], n);
            if (n > MAX_RING) {
                int[] keep = simplify(x, y, MAX_RING);
                x = gather(x, keep); y = gather(y, keep);
            }
            items[used++] = new Scenery.Item(g, g.kind, x, y, g.height);
        }
        return used;
    }

    private int clip(int edge, int n) {
        int src = edge & 1, dst = 1-src, used = 0;
        float[] x = scratchX[src], y = scratchY[src];
        float[] ox = scratchX[dst], oy = scratchY[dst];
        float[] coord = edge < 2 ? x : y;
        float limit = CLIP[edge];
        int j = n-1;
        boolean previousInside = (edge & 1) == 0 ? coord[j]>=limit : coord[j]<=limit;
        for (int i=0; i<n; j=i++) {
            boolean inside = (edge & 1) == 0 ? coord[i]>=limit : coord[i]<=limit;
            if (inside != previousInside) {
                double t = (limit-coord[j]) / (double)(coord[i]-coord[j]);
                ox[used] = (float)(x[j]+(x[i]-x[j])*t);
                oy[used++] = (float)(y[j]+(y[i]-y[j])*t);
            }
            if (inside) { ox[used] = x[i]; oy[used++] = y[i]; }
            previousInside = inside;
        }
        return used;
    }

    private static final class Selection {
        final Geometry[] features;
        final double[] score;
        int count;
        Selection(int limit) { features = new Geometry[limit]; score = new double[limit]; }

        void add(Geometry g, double distance) {
            int i = count;
            if (i == score.length) {
                if (distance >= score[i-1]) return;
                i--;
            } else count++;
            while (i>0 && distance < score[i-1]) {
                score[i] = score[i-1]; features[i] = features[i-1]; i--;
            }
            score[i] = distance; features[i] = g;
        }
    }

    /** Bounded ring approximation retains corners with the largest deviation from current chords. */
    private static int[] simplify(float[] x, float[] y, int limit) {
        int n=x.length;
        int far=1;
        double span=-1;
        for (int i=1;i<n;i++) {
            double dx=x[i]-x[0], dy=y[i]-y[0], d=dx*dx+dy*dy;
            if(d>span) {span=d; far=i;}
        }
        boolean[] keep=new boolean[n]; keep[0]=keep[far]=true;
        int count=2;
        while (count < limit) {
            int best=-1; double error=0;
            int begin=0;
            while(begin<n) {
                int end=begin+1;
                while(end<n && !keep[end]) end++;
                int last=end==n ? 0 : end;
                double dx=x[last]-x[begin], dy=y[last]-y[begin], denom=dx*dx+dy*dy;
                for(int j=begin+1;j<end;j++) {
                    double ax=x[j]-x[begin], ay=y[j]-y[begin];
                    double t=denom==0 ? 0 : Math.max(0,Math.min(1,(ax*dx+ay*dy)/denom));
                    double ex=ax-t*dx, ey=ay-t*dy, d=ex*ex+ey*ey;
                    if(d>error) {error=d; best=j;}
                }
                begin=end;
            }
            if(best<0 || (count>=3 && error<.04)) break; // already within 20 cm
            keep[best]=true; count++;
        }
        int[] ids=new int[count]; int j=0;
        for(int i=0;i<n;i++) if(keep[i]) ids[j++]=i;
        return ids;
    }

    private static float[] gather(float[] source, int[] indices) {
        float[] out=new float[indices.length];
        for(int i=0;i<out.length;i++) out[i]=source[indices[i]];
        return out;
    }

    static final class Geometry {
        final int kind;
        final float[] e,n;
        final double[] station;
        final float height;
        final double centerE,centerN,extentE,extentN;
        final Scenery.PassageInfo info;
        private Scenery.PassageInfo[] sections;
        boolean ambiguousStart, ambiguousEnd;

        Scenery.PassageInfo infoAt(int segmentEnd) {
            return sections == null ? info : sections[segmentEnd - 1];
        }

        Geometry(int kind,float[] east,float[] north,float height) {
            this(kind, east, north, height, Scenery.PassageInfo.NONE);
        }

        Geometry(int kind, float[] east, float[] north, float height, Scenery.PassageInfo info) {
            this.info = info;
            this.kind=kind; this.height=height;
            if(east.length>MAX_RING && !Scenery.isPassage(kind)) {
                int[] ids=simplify(east,north,MAX_RING);
                east=gather(east,ids); north=gather(north,ids);
            }
            e=east; n=north;
            station=Scenery.isPassage(kind) ? new double[e.length] : null;
            if (station!=null) for (int i=1;i<e.length;i++)
                station[i]=station[i-1]+Math.hypot(e[i]-e[i-1],n[i]-n[i-1]);
            float minE=e[0],maxE=e[0],minN=n[0],maxN=n[0];
            for(int i=1;i<e.length;i++) {
                minE=Math.min(minE,e[i]); maxE=Math.max(maxE,e[i]);
                minN=Math.min(minN,n[i]); maxN=Math.max(maxN,n[i]);
            }
            centerE=(minE+maxE)*.5; centerN=(minN+maxN)*.5;
            extentE=(maxE-minE)*.5; extentN=(maxN-minN)*.5;
        }
    }

    static final class Index {
        final Geometry[] features;
        final Node root;
        Index(Scenery.Area area) {
            Geometry[] valid=new Geometry[area.features.length];
            int used=0;
            for(Scenery.Feature f:area.features) {
                Geometry g=convert(area,f);
                if(g!=null) valid[used++]=g;
            }
            features=joinPassages(Arrays.copyOf(valid,used));
            root=features.length==0?null:new Node(features,0,features.length);
        }

        Index(Geometry[] local) {
            features=local;
            root=local.length==0?null:new Node(local,0,local.length);
        }

        // OSM frequently splits a tunnel at speed/lanes changes. Stitch only unbranched
        // compatible endpoints, before spatial indexing, so these seams never become portals.
        private static Geometry[] joinPassages(Geometry[] all) {
            java.util.HashMap<Long,Integer> ends = new java.util.HashMap<Long,Integer>();
            int[] link = new int[2*all.length];
            int[] nextEnd = new int[link.length];
            Arrays.fill(link,-1);
            for (int i=0; i<all.length; i++) {
                Geometry g=all[i];
                if (g.station==null) continue;
                for (int end=0; end<2; end++) {
                    int p=end==0 ? 0 : g.e.length-1, id=2*i+end;
                    long key=((long)Float.floatToIntBits(g.e[p])<<32) | (Float.floatToIntBits(g.n[p]) & 0xffffffffL);
                    Integer previous=ends.put(key,id);
                    nextEnd[id]=previous==null ? -1 : previous;
                }
            }
            for (int first : ends.values()) {
                int second=nextEnd[first];
                if (second<0) continue;
                if (nextEnd[second]>=0 || first/2==second/2) {
                    for (int id=first; id>=0; id=nextEnd[id]) markAmbiguous(all,id);
                } else if ((all[first/2].kind==Scenery.CUTTING)==(all[second/2].kind==Scenery.CUTTING)) {
                    link[first]=second;
                    link[second]=first;
                }
                // A single cutting meeting a covered way is a portal, with one known route onward.
            }
            // An unnamed covered continuation is parsed as TUNNEL even when it belongs to a
            // named underpass. Extend that identity only on a chain with no contrary named type.
            boolean[] inspected=new boolean[all.length];
            for (int i=0; i<all.length; i++) {
                boolean openStart=link[2*i]<0, openEnd=link[2*i+1]<0;
                if (inspected[i] || openStart==openEnd) continue;
                int start=openStart ? 2*i : 2*i+1;
                boolean underpass=false, namedTunnel=false;
                for (int id=start; id>=0; id=link[id^1]) {
                    Geometry g=all[id/2];
                    inspected[id/2]=true;
                    underpass |= g.kind==Scenery.UNDERPASS;
                    namedTunnel |= g.kind==Scenery.TUNNEL && !g.info.name.isEmpty();
                }
                if (!underpass || !namedTunnel) continue;
                for (int id=start; id>=0;) {
                    int next=link[id^1];
                    if (next>=0 && all[id/2].kind!=all[next/2].kind) {
                        link[id^1]=link[next]=-1;
                        markAmbiguous(all,id^1);
                        markAmbiguous(all,next);
                    }
                    id=next;
                }
            }
            boolean[] used=new boolean[all.length];
            java.util.ArrayList<Geometry> out=new java.util.ArrayList<Geometry>();
            for (int i=0; i<all.length; i++) {
                if (used[i]) continue;
                if (link[2*i]<0 && link[2*i+1]<0) { used[i]=true; out.add(all[i]); continue; }
                if (link[2*i]>=0 && link[2*i+1]>=0) continue;
                int start=link[2*i]<0 ? 2*i : 2*i+1, count=1;
                // A missing tag may inherit a unanimous value. Conflicting sections keep their own tags.
                String name="";
                float width=0;
                int lanes=0, last=start, kind=all[i].kind;
                for (int id=start; id>=0; id=link[id^1]) {
                    Geometry g=all[id/2];
                    last=id;
                    if (g.kind==Scenery.UNDERPASS) kind=Scenery.UNDERPASS;
                    count+=g.e.length-1;
                    Scenery.PassageInfo info=g.info;
                    if (name!=null && !info.name.isEmpty()) name=name.isEmpty() || name.equals(info.name) ? info.name : null;
                    if (info.widthM>0 && width!=info.widthM) width=width==0 ? info.widthM : -1;
                    if (info.lanes>0 && lanes!=info.lanes) lanes=lanes==0 ? info.lanes : -1;
                }
                Scenery.PassageInfo common=new Scenery.PassageInfo(name==null ? "" : name,
                        lanes<0 ? 0 : Math.max(0,width), Math.max(0,lanes));
                float[] east=new float[count], north=new float[count];
                Scenery.PassageInfo[] sections=new Scenery.PassageInfo[count-1];
                int j=0;
                for (int id=start; id>=0; id=link[id^1]) {
                    Geometry g=all[id/2]; used[id/2]=true;
                    Scenery.PassageInfo info=new Scenery.PassageInfo(g.info.name.isEmpty() ? common.name : g.info.name,
                            g.info.widthM==0 ? common.widthM : g.info.widthM,
                            g.info.lanes==0 ? common.lanes : g.info.lanes);
                    for (int k=j==0?0:1; k<g.e.length; k++) {
                        int p=(id&1)==0 ? k : g.e.length-1-k;
                        if (j>0) sections[j-1]=info;
                        east[j]=g.e[p]; north[j++]=g.n[p];
                    }
                }
                Geometry joined=new Geometry(kind,east,north,0,common);
                joined.sections=sections;
                joined.ambiguousStart=ambiguous(all,start);
                joined.ambiguousEnd=ambiguous(all,last^1);
                out.add(joined);
            }
            // Closed tunnel loops have no unambiguous entrance or exit.
            return out.toArray(new Geometry[out.size()]);
        }

        private static void markAmbiguous(Geometry[] all, int endpoint) {
            if ((endpoint & 1)==0) all[endpoint/2].ambiguousStart=true;
            else all[endpoint/2].ambiguousEnd=true;
        }

        private static boolean ambiguous(Geometry[] all, int endpoint) {
            return (endpoint & 1)==0 ? all[endpoint/2].ambiguousStart : all[endpoint/2].ambiguousEnd;
        }

        private static Geometry convert(Scenery.Area area,Scenery.Feature f) {
            if(f==null || f.lat==null || f.lon==null || f.lat.length!=f.lon.length) return null;
            int count=f.lat.length;
            if(f.kind==Scenery.TREE) {
                if(count!=1) return null;
            } else if (Scenery.isPassage(f.kind)) {
                if (count<2) return null;
            } else {
                if(f.kind!=Scenery.BUILDING && f.kind!=Scenery.WOOD || count<3) return null;
                if(f.lat[0]==f.lat[count-1] && f.lon[0]==f.lon[count-1]) count--;
                if(count<3) return null;
            }
            float[] e=new float[count], n=new float[count];
            double twiceArea=0;
            for(int i=0;i<count;i++) {
                if(!(Math.abs(f.lat[i])<=90 && Math.abs(f.lon[i])<=180)) return null;
                e[i]=(float)((f.lon[i]-area.centerLon)*area.metresLon);
                n[i]=(float)((f.lat[i]-area.centerLat)*area.metresLat);
                if(i>=2) twiceArea+=(e[i-1]-e[0])*(double)(n[i]-n[0])-(e[i]-e[0])*(double)(n[i-1]-n[0]);
            }
            if(count>1 && !Scenery.isPassage(f.kind) && Math.abs(twiceArea)<.01) return null;
            float height=f.height;
            if(!(height>0) || Float.isInfinite(height)) height=f.kind==Scenery.TREE ? 6 : 7;
            height=f.kind==Scenery.WOOD ? 0 : Math.min(height, f.kind==Scenery.TREE ? 45 : 180);
            return new Geometry(f.kind,e,n,height,f.info);
        }
    }

    private static final Comparator<Geometry> EAST=new Comparator<Geometry>() {
        public int compare(Geometry a, Geometry b){return Double.compare(a.centerE,b.centerE);}
    };
    private static final Comparator<Geometry> NORTH=new Comparator<Geometry>() {
        public int compare(Geometry a, Geometry b){return Double.compare(a.centerN,b.centerN);}
    };

    private static final class Node {
        final int first,end;
        final Node a,b;
        double loE=Double.POSITIVE_INFINITY,loN=Double.POSITIVE_INFINITY;
        double hiE=Double.NEGATIVE_INFINITY,hiN=Double.NEGATIVE_INFINITY;
        Node(Geometry[] entries,int first,int end) {
            this.first=first; this.end=end;
            for(int i=first;i<end;i++) {
                Geometry g=entries[i];
                loE=Math.min(loE,g.centerE-g.extentE); hiE=Math.max(hiE,g.centerE+g.extentE);
                loN=Math.min(loN,g.centerN-g.extentN); hiN=Math.max(hiN,g.centerN+g.extentN);
            }
            if(end-first>12) {
                Arrays.sort(entries,first,end,hiE-loE>=hiN-loN?EAST:NORTH);
                int mid=(first+end)>>>1;
                a=new Node(entries,first,mid); b=new Node(entries,mid,end);
            } else {a=b=null;}
        }
    }
}
