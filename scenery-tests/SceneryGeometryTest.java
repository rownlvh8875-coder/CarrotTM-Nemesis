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

    private static Scenery.Feature section(int kind,double from,double to,double east) {
        return new Scenery.Feature(kind,new double[]{LAT+from/110985,LAT+to/110985},
                new double[]{LON+east/88350,LON+east/88350},0);
    }
    private static void passages() {
        SceneryProjector p=new SceneryProjector();
        Scenery.Area a=area(section(Scenery.UNDERPASS,20,65,0),section(Scenery.UNDERPASS,140,65,0));
        Scenery.Passage entrance=p.project(a,LAT,LON,0).passage;
        need(entrance!=null && entrance.kind==Scenery.UNDERPASS,"aligned entrance visible");
        close(entrance.entry,20,.2,"entrance distance");
        close(entrance.exit,140,.3,"reversed connected way has no middle portal");
        need(entrance.relativeZ(25)<-1 && entrance.relativeZ(0)==0,"approach descends from ego");
        Scenery.Passage inside=p.project(a,LAT+80/110985.0,LON,0).passage;
        need(inside.entry<0 && inside.exit>0 && inside.relativeZ(88)>2,"inside and rising exit");
        Scenery.Passage reverse=p.project(a,LAT+160/110985.0,LON,180).passage;
        close(reverse.entry,20,.3,"reverse entry");
        need(p.project(a,LAT+80/110985.0,LON,90).passage==null,"crossing surface road");
        need(p.project(a,LAT+80/110985.0,LON+10/88350.0,0).passage==null,"parallel road");
        need(p.project(a,LAT,LON,35).passage==null,"wrong approach heading");
        need(p.project(a,Double.NaN,LON,0).passage==null,"no fix clears structure");
        need(p.project(area(section(Scenery.TUNNEL,-20,40,0)),LAT,LON,0).passage.relativeZ(15)==0,
                "ordinary tunnel has no invented grade");
        Scenery.Passage cut=p.project(area(section(Scenery.CUTTING,1,85,0)),LAT,LON,0).passage;
        need(cut!=null && cut.kind==Scenery.CUTTING && cut.depthAt(0)==0 && cut.depthAt(40)>2,"open cut");
        Scenery.PassageGap gap=new Scenery.PassageGap();
        Scenery confirmed=new Scenery(Scenery.EMPTY.items,true,inside);
        gap.update(confirmed,true,36,1000);
        Scenery shifted=gap.update(Scenery.EMPTY,false,36,1500);
        need(shifted.passage.estimated && shifted.items.length==0,"brief estimated view only");
        close(shifted.passage.exit,inside.exit-5,.01,"uses observed speed");
        need(gap.update(Scenery.EMPTY,false,0,2000)==shifted,"stopped vehicle does not drift");
        Scenery held=gap.update(Scenery.EMPTY,false,-1,2200);
        need(held.passage.held && held.alpha<1 && held.passage.exit==shifted.passage.exit,"lost speed freezes and dims");
        gap.reset();
        gap.update(new Scenery(Scenery.EMPTY.items,true,entrance),true,36,3000);
        need(gap.update(Scenery.EMPTY,false,36,3500)==Scenery.EMPTY,"cannot infer entry from approach");
        gap.update(confirmed,true,0,5000);
        for (int i=1;i<=6;i++) gap.update(Scenery.EMPTY,false,0,5000+i*1000);
        need(gap.update(Scenery.EMPTY,false,0,11001).passage.exit==inside.exit,"a long stop adds no distance");
        gap.reset();
        Scenery shortRoad=new Scenery(Scenery.EMPTY.items,true,new Scenery.Passage(Scenery.TUNNEL,-6,4));
        gap.update(shortRoad,true,36,12000);
        need(gap.update(Scenery.EMPTY,false,36,12500)==Scenery.EMPTY,"legacy display-only profile has no mapped track");
        SimScenery demo=new SimScenery();
        need(demo.at(4).passage.kind==Scenery.TUNNEL,"demo tunnel");
        Scenery.Passage demoUnderpass=demo.at(17).passage;
        need(demoUnderpass!=null && demoUnderpass.kind==Scenery.UNDERPASS
                && demoUnderpass.entry<0 && demoUnderpass.exit>0,"demo inside underpass");
    }

    private static final Scenery.Area SCALE=area();
    private static double latitude(double north) { return LAT+north/SCALE.metresLat; }
    private static double longitude(double east) { return LON+east/SCALE.metresLon; }
    private static Scenery.Feature mapped(int kind, double... en) {
        int count=en.length/2;
        double[] lat=new double[count], lon=new double[count];
        for (int i=0;i<count;i++) { lat[i]=latitude(en[2*i+1]); lon[i]=longitude(en[2*i]); }
        return new Scenery.Feature(kind,lat,lon,6);
    }
    private static Scenery.Area tile(Scenery.Feature... f) {
        return new Scenery.Area(LAT-.03,LON-.03,LAT+.03,LON+.03,f);
    }
    private static void longGap(boolean reverse) {
        int kind=reverse ? Scenery.UNDERPASS : Scenery.TUNNEL;
        Scenery.Area a=tile(mapped(kind,0,-40,0,560,600,1360,1200,1360),
                mapped(Scenery.TREE,569.6,1332.8),mapped(Scenery.TREE,30.4,587.2));
        SceneryProjector projector=new SceneryProjector();
        Scenery scene=projector.project(a,latitude(reverse?1360:0),longitude(reverse?1160:0),reverse?270:0);
        need(scene.passage!=null && scene.passage.entry<0,"pose confirmed inside passage");
        Scenery.PassageGap gap=new Scenery.PassageGap();
        gap.update(scene,true,60,0);
        for (int i=1; i<=90; i++) {
            scene=gap.update(Scenery.EMPTY,false,60,i*1000);
            need(scene.passage!=null && scene.passage.estimated,"continuity at second "+i);
            close(scene.passage.exit,2160-i*1000.0/60,0.2,"arc distance to exit "+i);
        }
        need(scene.items.length==1,"newly nearby landmark follows the mapped bend");
        close(scene.items[0].x[0],20,.1,"curved-route landmark forward");
        close(scene.items[0].y[0],8,.1,"curved-route landmark left");
        need(Math.abs(scene.passage.centerAt(96))>12,"upcoming bend visible beyond initial 128m window");
        Scenery stopped=gap.update(Scenery.EMPTY,false,0,90500);
        close(stopped.items[0].x[0],20,.1,"stopped for a fresh speed sample");
    }

    private static void nearExitAfterNinetySeconds(boolean reverse) {
        Scenery.Area tunnel=tile(mapped(Scenery.TUNNEL,0,0,0,1500));
        SceneryProjector projector=new SceneryProjector();
        float heading=reverse ? 180 : 0;
        Scenery initial=projector.project(tunnel,latitude(reverse ? 1430 : 70),LON,heading);
        Scenery.PassageGap gap=new Scenery.PassageGap();
        Scenery view=gap.update(initial,true,54,0);
        for (int second=1; second<=90; second++) view=gap.update(Scenery.EMPTY,false,54,second*1000);
        need(view.passage.estimated && !view.passage.held, "90-second 1.5km tunnel traversal remains active");
        close(view.passage.exit,80,.1,"distance to the downstream portal in either direction");
        Scenery returned=projector.project(tunnel,latitude(reverse ? 74 : 1426),LON,heading);
        Scenery start=gap.update(returned,true,54,90010);
        close(start.passage.exit,80,.1,"six-metre position correction begins at the last station");
        close(gap.update(returned,true,54,90260).passage.exit,77,.1,"midpoint before the exit");
        need(gap.update(returned,true,54,90510)==returned,"back on the live fix at 500ms");
    }

    private static void capsAndClocks() {
        Scenery.Area a=tile(mapped(Scenery.UNDERPASS,0,-15,0,25),mapped(Scenery.TREE,8,85));
        Scenery mapped=new SceneryProjector().project(a,LAT,LON,0);
        Scenery.PassageGap gap=new Scenery.PassageGap();
        gap.update(mapped,true,36,500);
        Scenery scene=null;
        for (int i=1;i<=8;i++) scene=gap.update(Scenery.EMPTY,false,36,500+i*1000);
        close(scene.passage.exit,-50,.01,"cap is the mapped exit plus 50 metres");
        close(scene.items[0].x[0],10,.01,"last scene relative to the capped station");
        need(scene.passage.held && scene.passage.estimated && scene.alpha>0 && scene.alpha<1,"faded position hold");
        need(gap.update(Scenery.EMPTY,false,80,15500)==scene && gap.lossDurationMs()==15000,"held distance and loss duration");
        for (int error=0;error<4;error++) {
            gap.reset();
            gap.update(mapped,true,36,5000);
            Scenery moving=gap.update(Scenery.EMPTY,false,36,5500);
            long tick=error==0 ? 5500+1001 : error==1 ? 5499 : 5600;
            float speed=error==2 ? Float.NaN : error==3 ? 51 : 10;
            Scenery frozen=gap.update(Scenery.EMPTY,false,speed,Float.NaN,tick);
            need(frozen.passage.held && frozen.passage.exit==moving.passage.exit,"invalid timing/speed never invents distance "+error);
            need(gap.update(Scenery.EMPTY,false,36,tick+200)==frozen,"unknown movement requires a new map fix");
        }
    }

    private static void correction() {
        Scenery.Area a=tile(mapped(Scenery.TUNNEL,0,-20,0,160),mapped(Scenery.TREE,8,40));
        SceneryProjector projector=new SceneryProjector();
        Scenery first=projector.project(a,LAT,LON,0);
        Scenery target=projector.project(a,latitude(26),longitude(2),0);
        Scenery.PassageGap gap=new Scenery.PassageGap();
        gap.update(first,true,36,1000);
        Scenery estimated=gap.update(Scenery.EMPTY,false,36,2000);
        Scenery start=gap.update(target,true,36,2120);
        close(start.passage.exit,estimated.passage.exit,.01,"return starts at visible station");
        close(start.items[0].x[0],30,.01,"landmark keeps its position on first correction frame");
        Scenery mid=gap.update(target,true,36,2370);
        need(mid.passage.recovering && gap.lossDurationMs()==0,"recovery has its own state");
        close(mid.passage.exit,142,.01,"half-second recovery midpoint on same line");
        close(mid.items[0].x[0],22,.01,"landmark forward component interpolates");
        close(mid.items[0].y[0],-7,.01,"landmark lateral component interpolates");
        need(gap.update(target,true,36,2620)==target,"returns to live position at 500ms");

        Scenery other=projector.project(tile(mapped(Scenery.UNDERPASS,0,-30,0,250)),LAT,LON,0);
        Scenery outside=projector.project(a,latitude(35),longitude(18),0);
        for (Scenery next : new Scenery[]{other,outside,Scenery.EMPTY}) {
            gap.reset(); gap.update(first,true,36,1000);
            gap.update(Scenery.EMPTY,false,36,2000);
            start=gap.update(next,true,36,2100);
            need(start.passage.kind==Scenery.TUNNEL && start.passage.recovering && start.alpha==1,
                    "unrelated fix never teleports the camera");
            mid=gap.update(next,true,36,2350);
            close(mid.alpha,next==Scenery.EMPTY?.5:0,.01,"old view fades before changing geometry");
            Scenery near=gap.update(next,true,36,2475);
            close(near.alpha,next==Scenery.EMPTY?.25:.5,.01,"fade while returning to mapped or empty scene");
            need(gap.update(next,true,36,2600)==next,"unrelated/absent geometry settles after 500ms");
        }
        gap.reset(); gap.update(first,true,36,1000); gap.update(Scenery.EMPTY,false,36,2000);
        gap.update(Scenery.EMPTY,true,36,2100);
        Scenery fading=gap.update(Scenery.EMPTY,true,36,2300);
        Scenery loaded=gap.update(target,true,36,2300);
        close(loaded.alpha,fading.alpha,.001,"a delayed tile begins correction at the displayed opacity");
        close(loaded.passage.exit,fading.passage.exit,.001,"a delayed tile begins at the displayed position");
        need(gap.update(target,true,36,2800)==target,"late tile settles within 500ms of availability");
        gap.reset(); gap.update(first,true,36,1000); gap.update(Scenery.EMPTY,false,36,2000);
        gap.update(other,true,36,2100);
        Scenery interrupted=gap.update(Scenery.EMPTY,false,36,2200);
        need(interrupted.passage.kind==Scenery.TUNNEL && interrupted.passage.held,
                "interrupted correction cannot jump onto the unrelated station");
    }

    private static void ambiguousAndUnconfirmed() {
        Scenery.Feature main=mapped(Scenery.TUNNEL,0,-50,0,50);
        Scenery.Area[] bad={tile(main,mapped(Scenery.TUNNEL,4,-50,4,50)),
                tile(mapped(Scenery.TUNNEL,0,-50,0,50,4,50,4,-50)),
                tile(main,mapped(Scenery.TUNNEL,0,50,-10,80),mapped(Scenery.TUNNEL,0,50,10,80)),
                tile(mapped(Scenery.TUNNEL,0,10,0,80)),tile(mapped(Scenery.CUTTING,0,-10,0,80))};
        SceneryProjector projector=new SceneryProjector();
        for (int i=0;i<bad.length;i++) {
            Scenery.PassageGap gap=new Scenery.PassageGap();
            Scenery fixed=projector.project(bad[i],LAT,LON,0);
            if (i<2) need(fixed.passage==null && projector.ambiguousMatch(),
                    "an ambiguous passage cannot identify a portal or establish an observed exit");
            if (i==2) need(fixed.passage!=null,"unambiguous approach to a later fork is observable");
            gap.update(fixed,true,36,1000);
            need(gap.update(Scenery.EMPTY,false,36,1500)==Scenery.EMPTY,
                    "overlap, fold, branch, approach, or open cut must not start dead reckoning");
        }
    }

    private static void cuttingAtPortal() {
        Scenery.Feature tunnel=mapped(Scenery.TUNNEL,0,-100,0,100);
        Scenery.Feature south=mapped(Scenery.CUTTING,0,-140,0,-100);
        Scenery.Feature north=mapped(Scenery.CUTTING,0,100,0,140);
        Scenery.Area area=tile(south,tunnel,north);
        SceneryProjector projector=new SceneryProjector();
        for (int heading : new int[]{0,180}) {
            Scenery view=projector.project(area,LAT,LON,heading);
            Scenery.PassageGap gap=new Scenery.PassageGap();
            gap.update(view,true,36,0);
            Scenery moving=gap.update(Scenery.EMPTY,false,36,1000);
            need(moving.passage!=null && moving.passage.estimated && moving.passage.kind==Scenery.TUNNEL,
                    "a single open cutting at the portal preserves tunnel tracking in direction "+heading);
            close(moving.passage.exit,90,.1,"remaining distance stops at the roof boundary");
        }
        Scenery.Feature branch=mapped(Scenery.TUNNEL,0,100,30,140);
        for (Scenery.Area fork : new Scenery.Area[]{tile(tunnel,north,branch),tile(branch,tunnel,north)}) {
            Scenery view=projector.project(fork,LAT,LON,0);
            need(view.passage!=null && view.passage.track==null,"a third road at the portal remains ambiguous");
        }
    }

    private static void ambiguousPortals() {
        Scenery.Area a=tile(mapped(Scenery.TUNNEL,0,40,0,120),mapped(Scenery.TUNNEL,4,40,4,120),
                mapped(Scenery.TREE,8,20));
        Scenery current=new SceneryProjector().project(a,LAT,LON,0);
        need(current.passage==null && current.items.length==1,
                "equally plausible upcoming portals leave the unambiguous roadside visible");
    }

    private static void liveFixAtOutsideBend() {
        // The lane is 3 m outside a north-to-northeast bend. Both segments end closest at the bend itself.
        Scenery.Area road=tile(mapped(Scenery.TUNNEL,0,-100,0,0,60,80));
        SceneryProjector projector=new SceneryProjector();
        for (int heading : new int[]{0,37,180,217}) {
            Scenery fixed=projector.project(road,latitude(1),longitude(-3),heading);
            need(fixed.passage!=null && fixed.passage.track!=null,
                    "map match survives a live lane offset at an internal bend in direction "+heading);
            close(fixed.passage.exit,100,.05,"station stays at the closest vertex");
            Scenery.PassageGap gap=new Scenery.PassageGap();
            gap.update(fixed,true,36,0);
            Scenery moved=gap.update(Scenery.EMPTY,false,36,1000);
            close(moved.passage.exit,90,.05,"GPS loss at a bend retains a confirmed station");
        }
        need(projector.project(road,latitude(2),longitude(-6),37).passage==null,
                "the same bend still rejects fixes beyond the match radius");
    }

    private static void offsetCorner() {
        Scenery.Area a=tile(mapped(Scenery.TUNNEL,0,-100,0,0,100,0));
        Scenery initial=new SceneryProjector().project(a,latitude(-5),longitude(-3),0);
        Scenery.PassageGap gap=new Scenery.PassageGap();
        gap.update(initial,true,0,0);
        Scenery before=gap.update(Scenery.EMPTY,false,4.5f,Float.NaN,1000);
        Scenery after=gap.update(Scenery.EMPTY,false,1f,Float.NaN,2000);
        double de=after.passage.track.east()-before.passage.track.east();
        double dn=after.passage.track.north()-before.passage.track.north();
        need(Math.hypot(de,dn)<2,"observed lane offset rotates continuously around an OSM corner");
    }

    private static void gyro() {
        Scenery.Area a=tile(mapped(Scenery.TUNNEL,0,-20,0,20,60,100),mapped(Scenery.TREE,0,30));
        SceneryProjector proj=new SceneryProjector();
        Scenery first=proj.project(a,LAT,LON,0);
        Scenery.PassageGap gap=new Scenery.PassageGap();
        gap.update(first,true,0,0);
        Scenery turned=gap.update(Scenery.EMPTY,false,10f,.5f,1000);
        need(turned.items[0].y[0]>1 && turned.items[0].y[0]<1.5,"clockwise gyro nudges heading with four-degree bound");
        close(turned.passage.exit,110,.01,"gyro does not alter arc distance");
        Scenery stopped=gap.update(Scenery.EMPTY,false,0f,.5f,1100);
        close(stopped.items[0].y[0],0,.001,"gyro reset at standstill");
        Scenery stale=gap.update(Scenery.EMPTY,false,10f,Float.NaN,1200);
        close(stale.items[0].y[0],0,.001,"missing gyro uses the map alone");
        first=proj.project(a,latitude(16),LON,0);
        gap.reset(); gap.update(first,true,0,0);
        Scenery corner=gap.update(Scenery.EMPTY,false,8f,(float)Math.atan2(3,4),1000);
        close(corner.passage.track.headingBias,0,.001,"map curvature and matching gyro turn count only once");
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
        poses(); bounds(); simulation(); appearances(); longGap(false); longGap(true); nearExitAfterNinetySeconds(false); nearExitAfterNinetySeconds(true); passages(); capsAndClocks(); correction(); ambiguousAndUnconfirmed(); ambiguousPortals(); cuttingAtPortal(); liveFixAtOutsideBend(); offsetCorner(); gyro();
        System.out.println("PASS WGS84 headings, freshness invalidation and re-entry, bounded map selection, simulator motion, directional tunnel matching, joined ways, underground ramps, long curved gaps in both directions, capped holds, gyro and GPS recovery");
    }
}
