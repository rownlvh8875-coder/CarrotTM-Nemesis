package kr.carrot.tmwidget;

final class PassageDisplayTest {
    static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static RoadFrame edges() {
        RoadFrame f = new RoadFrame();
        f.freshVision = true;
        f.pathX = new float[]{0, 10};
        f.pathY = new float[]{0, 0};
        f.edgeX = new float[][]{f.pathX, f.pathX};
        f.edgeY = new float[][]{{5, 5}, {-3, -3}};
        f.edgeStd = new float[]{.15f, .3f};
        return f;
    }

    private static void width() {
        RoadFrame f = edges();
        Scenery.PassageInfo unknown = Scenery.PassageInfo.NONE;
        check(PassageDisplay.width(new Scenery.PassageInfo("", 12, 3), f) == 12, "measured OSM width first");
        check(PassageDisplay.width(new Scenery.PassageInfo("", 0, 3), f) == 10.5f, "OSM lanes before camera");
        check(PassageDisplay.width(unknown, f) == 8, "both live road edges");
        f.freshVision = false;
        check(PassageDisplay.width(unknown, f) == 15.2f, "stale camera");
        f.freshVision = true;
        f.edgeStd[1] = .7f;
        check(PassageDisplay.width(unknown, f) == 15.2f, "one unreliable edge");
        f.edgeStd[1] = .2f;
        f.edgeY[1] = new float[]{7, 7};
        check(PassageDisplay.width(unknown, f) == 15.2f, "crossed edges");
        f = edges();
        f.laneProb = new float[]{.98f};
        f.laneX = new float[][]{f.pathX};
        f.laneY = new float[][]{{7, 7}};
        check(PassageDisplay.width(unknown, f) == 15.2f, "edge contradicted by a confident lane");
    }

    private static Scenery.Feature section(double from, double to, double endLon, String name, float width, int lanes) {
        return new Scenery.Feature(Scenery.TUNNEL, new double[]{from, to}, new double[]{127, endLon}, 0,
                new Scenery.PassageInfo(name, width, lanes));
    }

    private static SceneryProjector.Geometry[] indexed(Scenery.Feature... f) {
        return new Scenery.Area(36.99, 126.99, 37.01, 127.01, f).index.features;
    }

    private static void segments() {
        Scenery.Feature first = section(37, 37.001, 127, "솔터널", 8, 2);
        Scenery.Feature middle = section(37.002, 37.001, 127, "", 0, 0);
        SceneryProjector.Geometry whole = indexed(first, middle)[0];
        check(whole.infoAt(2).widthM == 8 && whole.infoAt(2).name.equals("솔터널") && whole.infoAt(2).lanes == 2,
                "untagged reversed section inherits unambiguous metadata");
        whole = indexed(first, middle, section(37.002, 37.003, 127, "달터널", 12, 3))[0];
        check(whole.infoAt(1).widthM == 8 && whole.infoAt(3).widthM == 12, "known local width survives a lane change");
        Scenery.PassageInfo ambiguous = whole.infoAt(2);
        check(ambiguous.name.isEmpty() && ambiguous.widthM == 0 && ambiguous.lanes == 0,
                "unknown local section cannot acquire conflicting tags");
        Scenery.Feature underpass = new Scenery.Feature(Scenery.UNDERPASS, first.lat, first.lon, 0,
                new Scenery.PassageInfo("솔지하차도", 0, 2));
        SceneryProjector.Geometry[] covered=indexed(middle, underpass);
        check(covered.length==1 && covered[0].kind==Scenery.UNDERPASS && covered[0].infoAt(1).name.equals("솔지하차도")
                        && indexed(underpass,middle)[0].kind==Scenery.UNDERPASS,
                "unnamed continuation belongs to the same named underpass in either input order");
        covered=indexed(middle, underpass, section(37.002,37.003,127,"다른터널",8,2));
        check(covered.length==2, "mixed named passage types cannot extend one underpass across the chain");
        SceneryProjector.Geometry[] fork = indexed(first, middle, section(37.001, 37.002, 127.001, "", 0, 0));
        check(fork.length == 3, "fork has independent geometries");
        for (SceneryProjector.Geometry g : fork)
            check(g.ambiguousStart != g.ambiguousEnd, "every end at the fork is marked");
    }

    public static void main(String[] args) {
        width();
        segments();
        int tunnel=Scenery.TUNNEL;
        check((PassageDisplay.name(tunnel,"솔터널")+PassageDisplay.detail(tunnel,1042,false,false,false))
                .equals("솔터널 · 남은 1042m"), "named countdown");
        check((PassageDisplay.name(tunnel,"")+PassageDisplay.detail(tunnel,93,true,false,false))
                .equals("터널 · 남은 93m · 위치 추정"), "unnamed estimated countdown");
        check(PassageDisplay.name(Scenery.UNDERPASS,"").equals("지하차도"), "unnamed underpass");
        check(PassageDisplay.detail(tunnel,-50,true,true,false).equals(" · 남은 0m · 위치 보류"), "bound hold");
        check(PassageDisplay.detail(tunnel,17,false,false,true).endsWith("위치 복귀"), "GPS reacquisition");
        System.out.println("PASS tunnel section metadata, width precedence, edge confidence and countdown states");
    }
}
