package kr.carrot.tmwidget;

import java.util.Arrays;
import java.util.Comparator;

/** Projects only nearby saved features. No pose estimation or network access lives here. */
final class SceneryProjector {
    static final int MAX_RING = 64;
    private static final double BACK = -42, FRONT = 125, SIDE = 62;
    // Extend the polygon clip beyond the selection window so tall facades at its edge remain continuous.
    private static final float[] CLIP = {-74, 157, -94, 94};
    private final float[][] scratchX = {new float[MAX_RING * 16], new float[MAX_RING * 16]};
    private final float[][] scratchY = {new float[MAX_RING * 16], new float[MAX_RING * 16]};
    private final Selection buildings = new Selection(18), trees = new Selection(14), woods = new Selection(4);
    private Index previousIndex;
    private double egoE, egoN, cos, sin, heading;
    private Scenery previous = Scenery.EMPTY;

    Scenery project(Scenery.Area area, double lat, double lon, float headingDeg) {
        if (area == null || !area.contains(lat, lon) || !(headingDeg >= 0 && headingDeg <= 360)) {
            previousIndex = null;
            previous = Scenery.EMPTY;
            return previous;
        }
        return local(area.index, (lon-area.centerLon)*area.metresLon, (lat-area.centerLat)*area.metresLat,
                headingDeg == 360 ? 0 : headingDeg, true);
    }

    Scenery local(Index index, double east, double north, double degrees, boolean osm) {
        if (previousIndex == index && egoE == east && egoN == north && heading == degrees) return previous;
        previousIndex = index;
        egoE = east;
        egoN = north;
        heading = degrees;
        double angle = Math.toRadians(degrees);
        sin = Math.sin(angle);
        cos = Math.cos(angle);
        buildings.count = trees.count = woods.count = 0;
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
        previous = used == 0 ? Scenery.EMPTY : new Scenery(used == items.length ? items : Arrays.copyOf(items, used), osm);
        return previous;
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
            double nearestX = Math.max(0, Math.abs(x)-ex), nearestY = Math.max(0, Math.abs(y)-ey);
            Selection pick = g.kind == Scenery.BUILDING ? buildings : g.kind == Scenery.TREE ? trees : woods;
            pick.add(g, nearestX*nearestX + nearestY*nearestY);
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
        final float height;
        final double centerE,centerN,extentE,extentN;
        Geometry(int kind,float[] east,float[] north,float height) {
            this.kind=kind; this.height=height;
            if(east.length>MAX_RING) {
                int[] ids=simplify(east,north,MAX_RING);
                east=gather(east,ids); north=gather(north,ids);
            }
            e=east; n=north;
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
            features=Arrays.copyOf(valid,used);
            root=used==0?null:new Node(features,0,used);
        }

        Index(Geometry[] local) {
            features=local;
            root=local.length==0?null:new Node(local,0,local.length);
        }

        private static Geometry convert(Scenery.Area area,Scenery.Feature f) {
            if(f==null || f.lat==null || f.lon==null || f.lat.length!=f.lon.length) return null;
            int count=f.lat.length;
            if(f.kind==Scenery.TREE) {
                if(count!=1) return null;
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
            if(count>1 && Math.abs(twiceArea)<.01) return null;
            float height=f.height;
            if(!(height>0) || Float.isInfinite(height)) height=f.kind==Scenery.TREE ? 6 : 7;
            height=f.kind==Scenery.WOOD ? 0 : Math.min(height, f.kind==Scenery.TREE ? 45 : 180);
            return new Geometry(f.kind,e,n,height);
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
