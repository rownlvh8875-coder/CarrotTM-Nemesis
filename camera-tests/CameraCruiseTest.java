package kr.carrot.tmwidget;

import java.util.Locale;

/** Deterministic wall-time replay. The controller gets one production sample per 100 ms,
 * longer than its minimum step, so idle display ticks cannot dilute pose activity. */
public final class CameraCruiseTest {
    private static final int SAMPLE_MS = 100, DURATION_MS = 60000;
    private static final int[] NOISE = {0, 2, -1, 1, -2, 0, -1, 2, -2, 1};

    private static final class Replay {
        long activeMs, reducedMs, warmActiveMs, warmReducedMs;
        boolean belowFivePercent() {
            return activeMs * 100 < 5 * DURATION_MS && reducedMs * 100 < 5 * DURATION_MS;
        }
    }

    private static Replay cruise(int center) {
        AutoCamera c = new AutoCamera();
        RoadFrame f = new RoadFrame();
        Replay r = new Replay();
        for (int t = 0; t <= DURATION_MS; t += SAMPLE_MS) {
            float oldYaw = c.yaw, oldPitch = c.pitch, oldZoom = c.zoom;
            boolean previousLowDetail = CameraMeshChoice.reduced(c);
            f.speedKph = center + NOISE[t / SAMPLE_MS % NOISE.length];
            c.sample(true, f, -1, t);
            if (t == 0) continue;
            if (c.yaw != oldYaw || c.pitch != oldPitch || c.zoom != oldZoom) {
                r.activeMs += SAMPLE_MS;
                if (t > 5000) r.warmActiveMs += SAMPLE_MS;
            }
            // The previous displayed mesh was visible throughout [t-100,t).
            if (previousLowDetail) {
                r.reducedMs += SAMPLE_MS;
                if (t > 5000) r.warmReducedMs += SAMPLE_MS;
            }
        }
        System.out.printf(Locale.ROOT,
                "%d ± 2 km/h, 0–60 s: pose %d/60000 ms (%.2f%%), motion mesh %d/60000 ms (%.2f%%)%n",
                center, r.activeMs, 100.0 * r.activeMs / DURATION_MS, r.reducedMs, 100.0 * r.reducedMs / DURATION_MS);
        System.out.printf(Locale.ROOT, "5–60 s: pose %d/55000 ms (%.2f%%), motion mesh %d/55000 ms (%.2f%%)%n",
                r.warmActiveMs, 100.0 * r.warmActiveMs / 55000, r.warmReducedMs, 100.0 * r.warmReducedMs / 55000);
        return r;
    }

    private static int acceleration(boolean ramp) {
        AutoCamera c = new AutoCamera();
        RoadFrame f = new RoadFrame();
        f.speedKph = 0;
        for (int t = 0; t < 5000; t += SAMPLE_MS) c.sample(true, f, -1, t);
        float parkedPitch = c.pitch;
        int plateau = ramp ? 10000 : 5000;
        int lastChange = 0;
        for (int t = 5000; t <= plateau + 10000; t += SAMPLE_MS) {
            f.speedKph = ramp ? Math.min(50, (t - 5000) / 100) : 50;
            float oldPitch = c.pitch, oldZoom = c.zoom;
            c.sample(true, f, -1, t);
            if (oldPitch != c.pitch || oldZoom != c.zoom) lastChange = t;
        }
        // At 50 the original smoothstep(0.4) pitch and zoom targets must be reached.
        if (c.pitch <= parkedPitch || Math.abs(c.pitch - 37.336f) > .0001f || Math.abs(c.zoom - .45016f) > .0001f)
            throw new AssertionError("50 km/h pitch/zoom target was never reached");
        int settleMs = lastChange - plateau;
        System.out.println((ramp ? "5 s ramp" : "step") + " 0 → 50 km/h: settled " + settleMs + " ms after reaching 50");
        return settleMs;
    }

    public static void main(String[] args) {
        Replay cruise = cruise(60);
        Replay boundary = cruise(63); // crosses the nearest-5 boundary at 62.5
        int stepMs = acceleration(false), rampMs = acceleration(true);
        if (args.length != 0 && "--measure".equals(args[0])) return;
        if (!cruise.belowFivePercent() || !boundary.belowFivePercent()
                || cruise.warmActiveMs != 0 || boundary.warmActiveMs != 0)
            throw new AssertionError("cruise pose or mesh activity exceeds the allowed wall time");
        if (stepMs < 0 || stepMs >= 3000 || rampMs < 0 || rampMs >= 3000)
            throw new AssertionError("50 km/h settling time exceeds 3 s");
        AutoCamera c = new AutoCamera();
        RoadFrame turn = new RoadFrame();
        NavInfo.Builder nav = new NavInfo.Builder();
        nav.turn = "우회전";
        nav.turnClass = NavInfo.TURN_RIGHT;
        nav.turnM = 15;
        turn.nav = nav.build();
        turn.guidanceState = GuidanceDisplay.GUIDING;
        turn.speedKph = 80;
        for (int t = 0; t <= 3000; t += SAMPLE_MS) {
            c.sample(true, turn, -1, t);
            if (CameraMeshChoice.reduced(c)) throw new AssertionError("automatic turn must keep the full mesh");
        }
        if (c.yaw < 14.9f) throw new AssertionError("automatic turn must still move the camera");
        c.manualInput(3500, true);
        if (!CameraMeshChoice.reduced(c)) throw new AssertionError("drag or pinch must select the motion mesh");
        c.endGesture(3600);
        if (CameraMeshChoice.reduced(c)) throw new AssertionError("released gesture must restore the full mesh");
        c.manualInput(3800, false);
        if (CameraMeshChoice.reduced(c)) throw new AssertionError("dial step must retain the full mesh");
        System.out.println("CameraCruiseTest passed");
    }
}
