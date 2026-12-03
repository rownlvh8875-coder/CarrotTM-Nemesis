package kr.carrot.tmwidget;

public final class LaneStabilityTest {
    private static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    private static RoadFrame frame(float offset, float... probs) {
        RoadFrame f = new RoadFrame();
        int n = probs.length;
        f.laneProb = probs.clone();
        f.laneX = new float[n][];
        f.laneY = new float[n][];
        for (int i = 0; i < n; i++) {
            f.laneX[i] = new float[]{0, 20, 40};
            float y = 5.25f - 3.5f * i + offset;
            f.laneY[i] = new float[]{y, y, y};
        }
        return f;
    }

    private static boolean drawn(RoadFrame f, int i) { return f.laneProb[i] >= .5f; }

    public static void main(String[] args) {
        LaneStability s = new LaneStability();
        RoadFrame a = frame(0, .9f, .9f, .9f, .4f);
        RoadFrame out = s.update(a, 1000);
        check(out == a, "no change keeps the same frame object");
        check(!drawn(out, 3), "a line below 0.5 never appears");
        check(s.update(a, 1050) == out, "same raw frame returns the cached result");

        // Hover between 0.3 and 0.5: a shown line stays.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 1100);
        check(drawn(out, 0) && !drawn(out, 3), "shown line kept at 0.45, hidden line stays hidden");
        check(out.laneY[0][0] == 5.25f, "kept line uses its current points");

        // Short dropout below 0.3 is bridged with the last good geometry.
        RoadFrame weak = frame(.8f, .1f, .9f, .9f, .4f);
        out = s.update(weak, 1150);
        check(drawn(out, 0) && out.laneY[0][0] == 5.25f, "dropout bridged with last good points");
        check(out.laneY[1] == weak.laneY[1], "other lines untouched");
        check(weak.laneProb[0] == .1f, "raw frame is not modified");
        out = s.update(frame(.8f, .1f, .9f, .9f, .4f), 1500);
        check(drawn(out, 0), "still bridged before 400 ms");
        out = s.update(frame(.8f, .1f, .9f, .9f, .4f), 1560);
        check(!drawn(out, 0), "removed after 400 ms below 0.3");

        // Once removed it needs 0.5 again.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 1600);
        check(!drawn(out, 0), "hidden line does not return at 0.45");
        out = s.update(frame(0, .55f, .9f, .9f, .4f), 1650);
        check(drawn(out, 0), "returns at 0.5");

        // Missing geometry is treated like a weak observation.
        RoadFrame broken = frame(0, .9f, .9f, .9f, .4f);
        broken.laneY[2] = new float[]{1};
        out = s.update(broken, 1700);
        check(drawn(out, 2) && out.laneY[2].length == 3, "invalid points bridged");

        // A long gap starts over.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 5000);
        check(!drawn(out, 0), "after a gap a 0.45 line is not carried over");
        s.update(null, 5100);
        check(s.update(frame(0, .45f, .9f, .9f, .4f), 5200).laneProb[0] == .45f, "reset after null");
        System.out.println("PASS lane stability: 0.5 show / 0.3 keep, 400 ms bridge, raw frames untouched");
    }
}
