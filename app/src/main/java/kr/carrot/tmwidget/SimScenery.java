package kr.carrot.tmwidget;

import java.util.ArrayList;
import java.util.Arrays;

/** A fictional roadside fixed in the demo world. No map files, coordinates, or live detections are used. */
final class SimScenery {
    private static final int START = -200, END = 550, LAP = 330;
    private static final double[] east = new double[END-START+1];
    private static final double[] north = new double[east.length];
    private static final double[] yaw = new double[east.length]; // positive left, radians
    private static final SceneryProjector.Index MAP = makeStreet();
    private final SceneryProjector projector = new SceneryProjector();
    private Scenery lastMap, lastView;

    Scenery at(double seconds) {
        if (Double.isNaN(seconds) || Double.isInfinite(seconds)) seconds=0;
        double time=(seconds%46+46)%46;
        double station=distance(time);
        double shift=smooth((time-10)/4)-smooth((time-19)/4);
        double bearing=sample(yaw,station);
        // As the demo ego moves right one lane, the road and both sidewalks move left relative to it.
        double right=3.55*shift;
        Scenery scene = projector.local(MAP, sample(east,station)+right*Math.cos(bearing),
                sample(north,station)+right*Math.sin(bearing), -Math.toDegrees(bearing), false);
        if (scene == lastMap) return lastView;
        // In a bend, the 110 m lane preview extends today's tangent curvature; the fixed street
        // curves differently around the next corner. Hide distant scenery that the preview
        // would put on its carriageway without moving a building or tree from its world position.
        double curve = curveAt(time);
        Scenery.Item[] kept = null;
        int count = 0;
        for (Scenery.Item item : scene.items) {
            if (overlapsPreview(item, curve, right)) {
                if (kept == null) kept = Arrays.copyOf(scene.items, scene.items.length);
            } else {
                if (kept != null) kept[count] = item;
                count++;
            }
        }
        lastMap = scene;
        lastView = kept == null ? scene : new Scenery(Arrays.copyOf(kept, count), false, scene.passage);
        return lastView;
    }

    private static boolean overlapsPreview(Scenery.Item item, double curve, double center) {
        int side = 0;
        for (int i = 0; i < item.x.length; i++) {
            double x = item.x[i];
            if (x < 0 || x > 125) continue;
            double lateral = item.y[i] - (center + curve*x*x);
            if (Math.abs(lateral) < 6.5) return true;
            int edge = lateral > 0 ? 1 : -1;
            if (side != 0 && side != edge) return true;
            side = edge;
        }
        return false;
    }

    static double distance(double t) {
        return SimFrames.distanceAt(t);
    }

    private static double smooth(double u) {
        u=Math.max(0,Math.min(1,u));
        return u*u*(3-2*u);
    }

    private static double pulse(double t, double start, double duration) {
        if(t<=start || t>=start+duration) return 0;
        double s=Math.sin(Math.PI*(t-start)/duration);
        return s*s;
    }

    private static double curvature(double station) {
        double s=(station%LAP+LAP)%LAP;
        double t;
        if(s<=220) t=s/10;
        else if(s<=270) {
            // Invert the braking speed integral once when constructing the fixed demo map.
            double lo=22,hi=32;
            for(int i=0;i<18;i++) {
                double mid=(lo+hi)*.5;
                if(distance(mid)<s) lo=mid; else hi=mid;
            }
            t=(lo+hi)*.5;
        }
        else if(s<=310) t=36+Math.sqrt((s-270)/.625);
        else t=44+(s-310)/10;
        return 2*curveAt(t);
    }

    // SimFrames' local lane polynomials are lateral = c * forward^2, with curvature 2*c at ego.
    private static double curveAt(double t) {
        return -.0027*pulse(t,4,17)+.0016*pulse(t,19,13);
    }

    private static double sample(double[] values,double station) {
        double idx=Math.max(0, Math.min(END-START,station-START));
        int i=Math.min(values.length-2,(int)idx);
        return values[i]+(idx-i)*(values[i+1]-values[i]);
    }

    private static SceneryProjector.Index makeStreet() {
        for(int i=1;i<east.length;i++) {
            double bend=curvature(START+i-.5);
            double mid=yaw[i-1]+bend*.5;
            yaw[i]=yaw[i-1]+bend;
            east[i]=east[i-1]-Math.sin(mid);
            north[i]=north[i-1]+Math.cos(mid);
        }
        ArrayList<SceneryProjector.Geometry> items=new ArrayList<SceneryProjector.Geometry>();
        for(int i=-6;i<=17;i++) {
            int style=(i%11+11)%11; // pattern and road shape both repeat over the 330 m lap
            int side=style%2==0 ? 1 : -1;
            double s=i*30;
            building(items,s,side*(21+style%4),13+style%4,8+style%3,6+style%4*2);
            if(style%3!=1) building(items,s+9,-side*28,16,9,5+style%3*3);
        }
        for(int i=-8;i<25;i++) {
            int style=(i%15+15)%15;
            double s=i*22;
            for(int side=-1;side<=1;side+=2) {
                double d=s+(side<0?5:0);
                if (d<START || d>END) continue;
                double left=side*(11.0+style%3);
                add(items,Scenery.TREE,d,new double[]{0},new double[]{left},4.6f+style%4*.65f);
            }
        }
        for(int i=-1;i<3;i++) {
            grove(items,i*LAP+77,42);
            grove(items,i*LAP+245,-46);
        }
        passage(items, Scenery.TUNNEL, 16, 63);
        passage(items, Scenery.UNDERPASS, 145, 191);
        return new SceneryProjector.Index(items.toArray(new SceneryProjector.Geometry[items.size()]));
    }

    private static void passage(ArrayList<SceneryProjector.Geometry> items,int kind,int start,int end) {
        int count=(end-start+4)/5+1;
        float[] e=new float[count], n=new float[count];
        for (int i=0;i<count;i++) {
            int s=Math.min(end,start+5*i);
            e[i]=(float)sample(east,s); n[i]=(float)sample(north,s);
        }
        items.add(new SceneryProjector.Geometry(kind,e,n,0));
    }

    private static void building(ArrayList<SceneryProjector.Geometry> items,double station,double left,
                                 double length,double width,float height) {
        if(station<START || station>END) return;
        double a=length*.5,b=width*.5;
        add(items,Scenery.BUILDING,station,new double[]{-a,a,a,-a},
                new double[]{left-b,left-b,left+b,left+b},height);
    }

    private static void grove(ArrayList<SceneryProjector.Geometry> items,double station,double left) {
        if(station<START || station>END) return;
        add(items,Scenery.WOOD,station,new double[]{-17,-10,9,20,13,-7,-20},
                new double[]{left-5,left-10,left-8,left-1,left+7,left+10,left+4},0);
    }

    private static void add(ArrayList<SceneryProjector.Geometry> items,int kind,double station,
                            double[] forward,double[] left,float height) {
        double a=sample(yaw,station),sin=Math.sin(a),cos=Math.cos(a);
        double e=sample(east,station),n=sample(north,station);
        float[] x=new float[forward.length],y=new float[x.length];
        for(int i=0;i<x.length;i++) {
            x[i]=(float)(e-forward[i]*sin-left[i]*cos);
            y[i]=(float)(n+forward[i]*cos-left[i]*sin);
        }
        items.add(new SceneryProjector.Geometry(kind,x,y,height));
    }
}
