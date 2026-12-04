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
        f.freshVision = true;
        return f;
    }

    private static boolean drawn(RoadFrame f, int i) { return f.laneProb[i] >= .5f; }

    public static void main(String[] args) {
        LaneStability s = new LaneStability();
        RoadFrame a = frame(0, .9f, .9f, .9f, .4f);
        RoadFrame out = s.update(a, 1000, 1000);
        check(out == a, "no change keeps the same frame object");
        check(!drawn(out, 3), "a line below 0.5 never appears");
        check(s.update(a, 1050, 1050) == out, "same raw frame returns the cached result");

        // Hover between 0.3 and 0.5: a shown line stays.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 1100, 1100);
        check(drawn(out, 0) && !drawn(out, 3), "shown line kept at 0.45, hidden line stays hidden");
        check(out.laneY[0][0] == 5.25f, "kept line uses its current points");

        // Short dropout below 0.3 is bridged with the last good geometry.
        RoadFrame weak = frame(.8f, .1f, .9f, .9f, .4f);
        out = s.update(weak, 1150, 1150);
        check(drawn(out, 0) && out.laneY[0][0] == 5.25f, "dropout bridged with last good points");
        check(out.laneY[1] == weak.laneY[1], "other lines untouched");
        check(weak.laneProb[0] == .1f, "raw frame is not modified");
        check(s.update(weak, 1549, 1150) == out, "reuse the held frame until its deadline");
        out = s.update(weak, 1550, 1150);
        check(!drawn(out, 0), "removed after 400 ms below 0.3");

        // Once removed it needs 0.5 again.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 1600, 1600);
        check(!drawn(out, 0), "hidden line does not return at 0.45");
        out = s.update(frame(0, .55f, .9f, .9f, .4f), 1650, 1650);
        check(drawn(out, 0), "returns at 0.5");

        // Missing geometry is treated like a weak observation.
        RoadFrame broken = frame(0, .9f, .9f, .9f, .4f);
        broken.laneY[2] = new float[]{1};
        out = s.update(broken, 1700, 1700);
        check(drawn(out, 2) && out.laneY[2].length == 3, "invalid points bridged");

        check(out.laneProb[2] == .5f, "held geometry cannot drive high-confidence cues");

        // A long gap starts over.
        out = s.update(frame(0, .45f, .9f, .9f, .4f), 5000, 5000);
        check(!drawn(out, 0), "after a gap a 0.45 line is not carried over");
        s.update(null, 5100, 5100);
        check(s.update(frame(0, .45f, .9f, .9f, .4f), 5200, 5200).laneProb[0] == .45f, "reset after null");
        // Producers can publish the same RoadFrame for fresh but identical model packets.
        s.reset();
        RoadFrame low = frame(0, .49f);
        RoadFrame high = frame(0, .51f);
        check(!drawn(s.update(low, 0, 3000), 0), "hidden at 0.49 on first observation");
        for (int i = 1; i <= 40; i++) {
            out = s.update((i % 2 == 1) ? high : low, i * 50, 3000 + i * 50);
            check(drawn(out, 0), "same line stays visible while 0.49 and 0.51 alternate");
        }
        for (int i = 1; i <= 24; i++) {
            check(drawn(s.update(low, 2000 + i * 50, 5000 + i * 50), 0), "identical fresh observations continue hysteresis");
        }
        RoadFrame speedOnly = new RoadFrame(low);
        speedOnly.speedKph = 45;
        check(drawn(s.update(speedOnly, 4190, 6200), 0), "speed update preserves current model");
        check(!drawn(s.update(speedOnly, 4201, 6200), 0), "speed updates cannot refresh the model");
        check(!drawn(s.update(low, 4250, 7250), 0), "first weak observation after model gap starts hidden");

        s.update(high, 5000, 9000);
        RoadFrame missing = frame(0, .1f);
        s.update(missing, 5010, 9010);
        check(!drawn(s.update(low, 5410, 9410), 0), "expired hold needs reacquisition even between display ticks");

        System.out.println("PASS lane stability: 0.5 show / 0.3 keep, 400 ms bridge, raw frames untouched");
    }
}
