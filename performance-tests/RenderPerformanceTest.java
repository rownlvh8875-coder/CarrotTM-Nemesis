package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.util.Arrays;
import java.nio.ByteOrder;
import static kr.carrot.tmwidget.RenderPerformance.*;

public final class RenderPerformanceTest {
    private static final long MS = 1000000L;

    private static void equal(long expected, long actual) {
        if (actual != expected) throw new AssertionError("expected " + expected + ", got " + actual);
    }

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    private static void frame(RenderPerformance performance, long ms, int durationMs) {
        Stages stages = new Stages();
        stages.road = durationMs * MS / 4;
        stages.scenery = durationMs * MS / 8;
        stages.vehicle = durationMs * MS / 2;
        stages.hud = durationMs * MS / 16;
        performance.drawn(ms * MS, (ms + durationMs) * MS, stages);
    }

    private static void metrics() {
        RenderPerformance perf = new RenderPerformance();
        check(perf.tick(0) == null);
        for (int i = 0; i < 20; i++) frame(perf, i * 50, i + 1);
        check(perf.tick(999 * MS) == null);
        Window result = perf.tick(SECOND);
        equal(SECOND, result.elapsedNanos);
        equal(20, result.frames());
        equal(19, result.intervals());
        equal(20000, result.fpsMilli());
        equal(50000, result.micros(INTERVAL, 0));
        equal(50000, result.micros(INTERVAL, 1));
        equal(10500, result.micros(DRAW, 0));
        equal(19000, result.micros(DRAW, 1));
        equal(20000, result.micros(DRAW, 2));
        equal(4750, result.micros(ROAD, 1));
        equal(2375, result.micros(SCENERY, 1));
        equal(9500, result.micros(VEHICLE, 1));
        equal(1188, result.micros(HUD, 1));
        ByteBuffer wire = ByteBuffer.wrap(result.encode()).order(ByteOrder.LITTLE_ENDIAN);
        equal(88, wire.remaining());
        equal(1, wire.getInt());
        equal(20, wire.getInt());
        equal(19, wire.getInt());
        equal(20000, wire.getInt());
        for (int m = 0; m < METRICS; m++) {
            for (int s = 0; s < 3; s++) equal(result.micros(m, s), wire.getInt());
        }
        RenderDiagnostics.update(RenderDiagnostics.FULLSCREEN, result);
        check(RenderDiagnostics.exportText().contains("\nfullscreen,20,19,20000,50000,50000,50000,10500,19000,20000,"));
        check(RenderDiagnostics.display().contains("1000 ms 동안 20프레임 · 활성 20.0 FPS"));

        // The first draw of the next busy window carries the preceding real interval.
        frame(perf, 1000, 1);
        Window cross = perf.tick(2 * SECOND);
        equal(1, cross.frames());
        equal(1, cross.intervals());
        equal(50000, cross.micros(INTERVAL, 0));

        // A delayed idle poll and pausing the Activity both sever interval continuity.
        perf.idle();
        check(perf.tick(20 * SECOND) == null);
        frame(perf, 20000, 4);
        Window resumed = perf.tick(21 * SECOND);
        equal(1, resumed.frames());
        equal(0, resumed.intervals());
        equal(0, resumed.fpsMilli());
        equal(0, resumed.micros(INTERVAL, 2));
        perf.reset();
        perf.tick(50 * SECOND);
        frame(perf, 50001, 5);
        frame(perf, 50041, 7);
        frame(perf, 50111, 4);
        Window restarted = perf.tick(51 * SECOND);
        equal(2, restarted.intervals());
        equal(18182, restarted.fpsMilli());
        equal(55000, restarted.micros(INTERVAL, 0));
        equal(70000, restarted.micros(INTERVAL, 1));
        RenderDiagnostics.update(RenderDiagnostics.PREVIEW, restarted);
        check(RenderDiagnostics.exportText().contains("\npreview,3,2,18182,"));
        check(RenderDiagnostics.exportText().contains("\nfullscreen,20,19,"));
    }

    private static void recordedViews() {
        RenderPerformance performance = new RenderPerformance();
        performance.tick(0);
        frame(performance, 50, 2);
        Window window = performance.tick(SECOND);
        java.util.List<Integer> sources = new java.util.ArrayList<Integer>();
        DriveCapture.setSink((source, mono, wall, data) -> {
            check(Arrays.equals(data, window.encode()));
            sources.add(source);
        });
        try {
            RenderDiagnostics.update(RenderDiagnostics.FULLSCREEN, window);
            RenderDiagnostics.update(RenderDiagnostics.PREVIEW, window);
            if (!sources.equals(Arrays.asList(11, 12))) {
                throw new AssertionError("recording must distinguish fullscreen and preview windows: " + sources);
            }
        } finally {
            DriveCapture.setSink(null);
        }
    }

    private static void overflow() {
        RenderPerformance perf = new RenderPerformance();
        perf.tick(0);
        Stages stages = new Stages();
        for (int i = 1; i <= 1000; i++) perf.drawn(i * MS, i * MS + 1000L * i, stages);
        Window result = perf.tick(SECOND);
        equal(1000, result.frames());
        equal(501, result.micros(DRAW, 0));
        equal(1000, result.micros(DRAW, 2));
        int quantile = result.micros(DRAW, 1);
        check(quantile >= 950 && quantile <= Math.ceil(950 * 1.0625));
        // Saturate exceptional input at the documented wire ceiling. No previous bins leak in.
        perf.idle();
        perf.drawn(0, Long.MAX_VALUE, stages);
        Window extreme = perf.tick(2 * SECOND);
        equal(1000000000, extreme.micros(DRAW, 0));
        equal(1000000000, extreme.micros(DRAW, 1));
        equal(1000000000, extreme.micros(DRAW, 2));
    }

    public static void main(String[] args) {
        metrics();
        overflow();
        recordedViews();
        System.out.println("PASS actual intervals, elapsed-window cadence, six timing distributions, idle/pause, bounds, view-specific recording sources and latest-view export");
    }
}
