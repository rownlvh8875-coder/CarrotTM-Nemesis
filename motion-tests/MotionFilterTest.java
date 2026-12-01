package kr.carrot.tmwidget;

public final class MotionFilterTest {
    private static RoadFrame frame(float offset) {
        RoadFrame f = new RoadFrame();
        f.pathX = new float[] {0, 10, 20, 30, 40};
        f.pathY = new float[f.pathX.length];
        float[] left = new float[f.pathX.length];
        for (int i = 0; i < f.pathX.length; i++) {
            f.pathY[i] = f.pathX[i] * .08f + offset;
            left[i] = f.pathY[i] + 1.8f;
        }
        f.laneX = new float[][] {f.pathX};
        f.laneY = new float[][] {left};
        f.laneProb = new float[] {.92f};
        f.leadX = 24 + offset;
        f.leadY = offset;
        f.leadSource = RoadFrame.RADAR;
        f.speedKph = 53;
        f.limitKph = 60;
        return f;
    }

    private static void ok(boolean value, String label) {
        if (!value) throw new AssertionError(label);
    }
    private static void between(float v, float low, float high, String label) {
        ok(v > low && v < high, label + " (" + v + ")");
    }

    public static void main(String[] args) {
        MotionFilter filter = new MotionFilter();
        RoadFrame a = frame(0), b = frame(.3f);
        b.speedKph = 49;
        b.limitKph = 30;
        b.laneProb[0] = .72f;
        ok(filter.update(a, 100) == a, "first frame");
        RoadFrame eased = filter.update(b, 200);
        between(eased.pathY[0], 0, .3f, "path moves toward observation");
        between(eased.laneY[0][0], 1.8f, 2.1f, "boundary moves");
        between(eased.leadX, 24, 24.3f, "lead range moves");
        between(eased.leadY, 0, .3f, "lead lateral moves");
        ok(eased.speedKph == 49 && eased.limitKph == 30 &&
                eased.laneProb == b.laneProb && eased.leadSource == RoadFrame.RADAR,
                "latest readouts and confidences");
        ok(a.pathY[0] == 0 && b.pathY[0] == .3f && b.laneY[0][0] == 1.8f + .3f,
                "input unchanged");
        RoadFrame finalFrame = null;
        for (int i = 3; i <= 20; i++) finalFrame = filter.update(b, i * 100);
        RoadFrame equivalent = frame(.3f);
        equivalent.speedKph = 49; equivalent.limitKph = 30; equivalent.laneProb[0] = .72f;
        ok(finalFrame.pathY[0] == b.pathY[0] && filter.update(equivalent, 2100) == finalFrame,
                "settled identity for equal observations");
        ok(filter.update(null, 2150) == null && filter.update(a, 2160) == a, "stale loss/recovery");
        ok(filter.update(b, 4000) == b && filter.update(a, 3800) == a, "long gap/clock reset");
        ok(filter.update(b, 3800) == b, "changed observation at same timestamp");
        filter.reset();
        ok(filter.update(a, 4000) == a, "explicit reset");

        RoadFrame off = frame(.12f);
        off.laneProb[0] = .4f;
        off.leadX = off.leadY = Float.NaN;
        off.leadSource = RoadFrame.NONE;
        RoadFrame absent = filter.update(off, 4100);
        ok(absent.laneY == off.laneY && absent.laneProb == off.laneProb &&
                Float.isNaN(absent.leadX), "lost observations");
        RoadFrame restored = filter.update(b, 4200);
        ok(restored.laneY == b.laneY && restored.leadX == b.leadX, "new observations");
        RoadFrame swap = frame(.1f);
        swap.leadSource = RoadFrame.MODEL;
        RoadFrame afterSwap = filter.update(swap, 4300);
        ok(afterSwap.leadX == swap.leadX && afterSwap.leadSource == RoadFrame.MODEL,
                "radar/model transition");
        RoadFrame jump = frame(4f);
        jump.leadX = 12;
        jump.leadSource = RoadFrame.MODEL;
        ok(filter.update(jump, 4400) == jump, "road and lead discontinuities");

        filter.reset();
        filter.update(a, 0);
        RoadFrame shifted = frame(.3f);
        for (int i = 0; i < shifted.pathX.length; i++) {
            shifted.pathX[i] += 2;
            shifted.pathY[i] += .16f;
            shifted.laneY[0][i] += .16f;
        }
        RoadFrame differentGrid = filter.update(shifted, 100);
        between(differentGrid.pathY[1], .96f, 1.26f, "align in metres, not by array index");
        ok(differentGrid.pathX == shifted.pathX && differentGrid.pathY[4] == shifted.pathY[4],
                "keep latest sample grid and use raw value outside overlap");
        RoadFrame malformed = frame(.3f);
        malformed.pathX[2] = malformed.pathX[1];
        ok(filter.update(malformed, 200).pathY == malformed.pathY, "do not bridge invalid geometry");

        filter.reset(); filter.update(a, 1000);
        float oneStep = filter.update(b, 1100).pathY[0];
        filter.reset(); filter.update(a, 1000);
        filter.update(b, 1050);
        float twoSteps = filter.update(b, 1100).pathY[0];
        ok(Math.abs(oneStep-twoSteps) < .0001f, "time based independent of callback rate");
        filter.reset();
        double sumSquare = 0;
        for (int i = 0; i < 120; i++) {
            float noisy = i % 2 == 0 ? .2f : -.2f;
            float displayed = filter.update(frame(noisy), i * 100L).pathY[0];
            if (i >= 20) sumSquare += displayed * displayed;
        }
        double rms = Math.sqrt(sumSquare / 100);
        ok(rms < .10, "10 Hz alternating 20 cm jitter is reduced");
        System.out.printf(java.util.Locale.US, "10 Hz alternating +/-0.20 m path jitter RMS -> %.3f m%n", rms);
        System.out.println("MotionFilter regression scenarios passed");
    }
}
