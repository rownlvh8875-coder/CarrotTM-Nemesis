package kr.carrot.tmwidget;

import java.util.ArrayList;

public class SceneryGeometryTest {
    private static final double LAT=37.55,LON=126.98;
    private static void need(boolean pass,String label) { if(!pass) throw new AssertionError(label); }
    private static void close(double actual,double expected,double delta,String label) {
        need(Math.abs(actual-expected)<=delta,label+": "+actual+" vs "+expected);
    }
    private static Scenery.Area area(Scenery.Feature... f) {
        return new Scenery.Area(LAT-.004,LON-.004,LAT+.004,LON+.004,f);
    }
    private static Scenery.Feature tree(double e,double n) {
        return new Scenery.Feature(Scenery.TREE,new double[]{LAT+n/110985},
                new double[]{LON+e/88350},6);
    }

    private static void poses() {
        Scenery.Area a=area(tree(10,20));
        SceneryProjector p=new SceneryProjector();
        Scenery north=p.project(a,LAT,LON,0); Scenery.Item t=north.items[0];
        need(north.osm,"real source");
        close(t.x[0],20,.1,"north forward"); close(t.y[0],-10,.1,"east on right");
        need(north==p.project(a,LAT,LON,360),"360 equals north");
        Scenery east=p.project(a,LAT,LON,90); t=east.items[0];
        close(t.x[0],10,.1,"east forward"); close(t.y[0],20,.1,"north on left");
        Scenery west=p.project(a,LAT,LON,270); t=west.items[0];
        close(t.x[0],-10,.1,"east behind"); close(t.y[0],-20,.1,"north to right of west");
        need(p.project(a,LAT,LON,Float.NaN)==Scenery.EMPTY,"missing heading");
        need(p.project(null,LAT,LON,0)==Scenery.EMPTY,"expired area");
        need(p.project(a,LAT+.01,LON,0)==Scenery.EMPTY,"out of coverage");
        need(p.project(a,Double.NaN,LON,0)==Scenery.EMPTY,"invalid coordinate");
        need(p.project(a,LAT,LON,-1)==Scenery.EMPTY,"invalid bearing");
        need(p.project(a,LAT,LON,0)!=north,"re-entry reprojects");
        close(north.items[0].x[0],20,.1,"retained observation unchanged");
    }

    private static void bounds() {
        ArrayList<Scenery.Feature> list=new ArrayList<Scenery.Feature>();
        for(int i=0;i<1500;i++) list.add(tree(4+i/90.0,i%90));
        double[] lat=new double[241],lon=new double[241];
        for(int i=0;i<240;i++) {
            double ang=2*Math.PI*i/240;
            lat[i]=LAT+Math.cos(ang)*.003;lon[i]=LON+Math.sin(ang)*.003;
        }
        lat[240]=lat[0];lon[240]=lon[0];
        list.add(new Scenery.Feature(Scenery.WOOD,lat,lon,100));
        list.add(new Scenery.Feature(Scenery.BUILDING,new double[]{0,0},new double[]{0,0},3));
        list.add(new Scenery.Feature(Scenery.TREE,new double[]{Double.NaN},new double[]{127},3));
        Scenery.Area a=area(list.toArray(new Scenery.Feature[0]));
        Scenery s=new SceneryProjector().project(a,LAT,LON,0);
        int trees=0,woods=0;
        double far=0;
        for(Scenery.Item i:s.items) {
            need(i.x.length==i.y.length && i.x.length<=64,"ring cap");
            for(int j=0;j<i.x.length;j++){
                need(i.x[j]>=-74.01 && i.x[j]<=157.01 && Math.abs(i.y[j])<=94.01,"geometry clipped");
            }
            if(i.kind==Scenery.TREE) {trees++;far=Math.max(far,Math.hypot(i.x[0],i.y[0]));}
            if(i.kind==Scenery.WOOD) {woods++;need(i.height==0 && i.x.length>=3,"containing ring");}
        }
        need(woods==1 && trees==14 && s.items.length==15 && far<10,"nearest bounded selection");
        need(new SceneryProjector().project(area(tree(0,350)),LAT,LON,0)==Scenery.EMPTY,"no distant features");
    }

    private static void simulation() {
        SimScenery sim=new SimScenery();
        Scenery stop=sim.at(32.001); need(stop==sim.at(35.999),"stationary world");
        need(!stop.osm && stop.items.length>0,"fictional source");
        close(SimScenery.distance(46),330,1e-8,"integrated lap");
        close(SimScenery.distance(32),270,1e-8,"stopped station");
        for(double t=.01;t<45.99;t+=.11) {
            double metresPerSecond=(SimScenery.distance(t+.001)-SimScenery.distance(t-.001))/.002;
            close(metresPerSecond*3.6,SimFrames.at(t).speedKph,.501,"agrees with demo speed");
            Scenery s=sim.at(t);
            need(s.items.length>0 && s.items.length<=36 && !s.osm,"bounded demo");
            RoadFrame frame=SimFrames.at(t);
            double curve=frame.pathY[35]/(110.0*110.0);
            double center=(frame.laneY[0][0]+frame.laneY[3][0])*.5;
            boolean left=false,right=false;
            for(Scenery.Item item:s.items){
                for(int j=0;j<item.x.length;j++) {
                    double ahead=item.x[j];
                    if(ahead>=0 && ahead<=125) need(Math.abs(item.y[j]-center-curve*ahead*ahead)>5.34,
                            "simulated landmark overlaps a displayed travel lane at "+t);
                }
                if(item.kind==Scenery.BUILDING || item.kind==Scenery.TREE) {
                    float x=item.x[0], y=item.y[0];
                    if(x>0 && x<45) {
                        if(y<-5) right=true;
                        if(y>5) left=true;
                    }
                }
            }
            need(left && right,"both roadsides have nearby landmarks");
        }
        Scenery a=sim.at(1.25), b=sim.at(47.25);
        need(a==b,"periodic observation");
        Scenery end=sim.at(45.9995), start=sim.at(.0005);
        for(Scenery.Item before:end.items) {
            if(Math.hypot(before.x[0],before.y[0])>45) continue;
            double best=Double.POSITIVE_INFINITY;
            for(Scenery.Item after:start.items) {
                if(before.kind==after.kind && before.height==after.height) {
                    best=Math.min(best,Math.hypot(before.x[0]-after.x[0],before.y[0]-after.y[0]));
                }
            }
            need(best<.015,"fixed landmarks move continuously across the lap boundary");
        }
        // Known lamp-stop pose has no synthetic drift while readers advance independently.
        Scenery second=new SimScenery().at(34);
        close(stop.items[0].x[0],second.items[0].x[0],.0001,"deterministic per-consumer");
    }
    private static void appearances() {
        SceneryProjector projector = new SceneryProjector();
        Scenery.Area tile = area(tree(10,20), tree(-4,25));
        Scenery original = projector.project(tile,LAT,LON,0);
        Scenery updated = projector.project(tile,LAT+.00001,LON,0);
        SceneryFades fade = new SceneryFades();
        need(fade.update(original, 100) && fade.hasOsm(), "initial observation");
        need(fade.update(updated, 120) && fade.count == 0, "moving the same trees does not fade");
        Scenery partial = new Scenery(new Scenery.Item[]{updated.items[1]}, true);
        need(fade.update(partial, 130) && fade.count == 1, "only the missing tree exits");
        need(fade.items[0] == updated.items[0] && VisualFade.alpha(fade.lostAt[0], 270) == 127,
                "midpoint is half-visible at the last observed position");
        need(fade.update(updated, 290) && fade.count == 0, "a returning tree replaces its fade");
        need(fade.update(Scenery.EMPTY, 300) && fade.count == 2 && fade.hasOsm(), "lost fix fades and retains attribution");
        need(!fade.update(Scenery.EMPTY, 510) && fade.count == 2, "unchanged frames continue fade");
        need(fade.update(Scenery.EMPTY, 580) && fade.count == 0 && !fade.hasOsm(), "timer clears expired objects");
        need(!Float.isNaN(SimFrames.at(12.99).leadX) && Float.isNaN(SimFrames.at(13.1).leadX)
                && !Float.isNaN(SimFrames.at(14.7).leadX), "simulated lead dropout and return");
    }

    public static void main(String[] a) {
        poses(); bounds(); simulation(); appearances();
        System.out.println("PASS WGS84 headings, freshness invalidation and re-entry, bounded map selection, simulator motion, stop and visual exits");
    }
}
