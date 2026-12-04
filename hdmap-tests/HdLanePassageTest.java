package kr.carrot.tmwidget;

final class HdLanePassageTest {
    static final double LAT = 37.4, LON = 127.1;

    private static void check(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }

    private static HdLaneTile.Line line(Scenery.Area area, int id, int rightLink, int leftLink,
                                         int type, int kind, double left) {
        int lon = (int)Math.round(1e7 * (LON - left / area.metresLon));
        int[] lats = {(int)Math.round(1e7 * (LAT - .001)), (int)Math.round(1e7 * (LAT + .001))};
        return new HdLaneTile.Line(id, rightLink, leftLink, type, kind, lats, new int[]{lon,lon});
    }

    public static void main(String[] args) {
        Scenery.Feature tunnel = new Scenery.Feature(Scenery.TUNNEL,
                new double[]{LAT-.001, LAT+.001}, new double[]{LON,LON}, 0);
        Scenery.Area area = new Scenery.Area(LAT-.002, LON-.002, LAT+.002, LON+.002, new Scenery.Feature[]{tunnel});
        final HdLaneTile tile = new HdLaneTile(new HdLaneTile.Line[]{line(area, 1, 0, 0, 0, 0, 0),
                line(area, 2, 1, 0, 111, 501, 1.8), line(area, 3, 0, 1, 211, 505, -1.8)});
        final double[] lookup = new double[2];
        HdLaneOverlay overlay = new HdLaneOverlay(new HdLaneOverlay.Tiles() {
            public HdLaneTile at(double lat, double lon) { lookup[0] = lat; lookup[1] = lon; return tile; }
        });
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.COMMA;
        b.position = true; b.latitude = LAT; b.longitude = LON; b.headingDeg = 0;
        NavInfo fix = b.build();
        RoadFrame raw = new RoadFrame();
        raw.freshVision = true;
        raw.laneProb = new float[]{0, .9f, .9f, 0};
        raw.laneX = new float[4][]; raw.laneY = new float[4][];
        for (int i = 0; i < 4; i++) {
            raw.laneX[i] = new float[]{0, 5, 10, 15, 20, 25, 30, 35};
            raw.laneY[i] = new float[8];
            java.util.Arrays.fill(raw.laneY[i], 3.6f * (1.5f-i));
        }
        Scenery observed = new SceneryProjector().project(area, LAT, LON, 0);
        Scenery.PassageGap tracker = new Scenery.PassageGap();
        Scenery scene = tracker.update(observed, true, new Scenery.Odometry(1,10,20), 0, 1000);
        check(scene.passage != null && scene.passage.track != null, "confirmed tunnel");
        overlay.update(raw, 1000, 1000, fix, true, scene.passage, area, false);
        check(overlay.result().matched, "real fix + two raw boundaries");
        scene = tracker.update(Scenery.EMPTY, false, new Scenery.Odometry(1,10,22), 0, 1200);
        check(scene.passage.estimated && !scene.passage.held, "advancing tunnel");
        overlay.update(raw, 1000, 1200, NavInfo.EMPTY, false, scene.passage, area, false);
        check(!overlay.result().matched, "pre-loss observation cannot corroborate moved pose");
        overlay.update(raw, 1200, 1200, NavInfo.EMPTY, false, scene.passage, area, false);
        HdLaneMatch.Result result = overlay.result();
        check(result.matched && result.error < .02f, "new model + advancing tunnel matches");
        check(Math.abs((lookup[0] - LAT)*area.metresLat - 2) < .02 && Math.abs(lookup[1]-LON) < 1e-7,
                "lookup at advancing track in WGS84");
        overlay.update(raw, 1200, 1201, NavInfo.EMPTY, false, scene.passage, area, false);
        check(overlay.result() == result, "display redraw reuses the observation's fit");
        scene = tracker.update(Scenery.EMPTY, false, new Scenery.Odometry(1,10,24), 0, 1400);
        overlay.update(raw, 1200, 1400, NavInfo.EMPTY, false, scene.passage, area, false);
        check(!overlay.result().matched, "advancing beyond the fit budget requires another camera sample");
        overlay.update(raw, 1200, 1800, NavInfo.EMPTY, false, scene.passage, area, false);
        check(!overlay.result().matched, "stale receipt while parser still has geometry");
        LaneStability stability = new LaneStability();
        stability.update(raw, 1820, 1820);
        RoadFrame weak = new RoadFrame(raw);
        weak.laneProb = new float[]{0, 0, 0, 0};
        check(stability.update(weak, 1850, 1850).laneProb[1] >= .5f, "drawn lane is temporarily held");
        overlay.update(weak, 1850, 1850, NavInfo.EMPTY, false, scene.passage, area, false);
        check(!overlay.result().matched, "held paint cannot replace missing raw boundaries");
        scene = tracker.update(Scenery.EMPTY, false, (Scenery.Odometry)null, 0, 1900);
        check(scene.passage.held, "lost odometry holds the passage");
        overlay.update(raw, 1900, 1900, NavInfo.EMPTY, false, scene.passage, area, false);
        check(!overlay.result().matched, "held passage fallback");
        scene = tracker.update(observed, true, new Scenery.Odometry(2,10,1), 0, 2000);
        check(scene.passage.recovering, "returning fix starts correction");
        overlay.update(raw, 2000, 2000, fix, true, scene.passage, area, false);
        check(!overlay.result().matched, "recovering passage fallback");
        scene = tracker.update(observed, true, new Scenery.Odometry(2,10,6), 0, 2500);
        overlay.update(raw, 2500, 2500, fix, true, scene.passage, area, false);
        check(overlay.result().matched, "finished correction restores confirmed paint");
        overlay.reset();
        check(overlay.result() == null, "source switch clears alignment");
        check(HdLaneDiagnostics.exportText().contains("liveDecisions=0"), "preview and replay do not record decisions");
        System.out.println("PASS tunnel HD fit on 2 m odometry advance, raw expiry, held/recovering and source reset");
    }
}
