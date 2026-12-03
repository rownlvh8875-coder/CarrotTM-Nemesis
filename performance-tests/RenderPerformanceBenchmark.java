package kr.carrot.tmwidget;

import java.util.Arrays;
import java.util.Locale;

/** Paired host measurement of timer boundaries + collection + once-per-second publication/encoding. */
public final class RenderPerformanceBenchmark {
    private static volatile long checksum;
    private static volatile byte[] wire;

    private static long run(boolean instrumented, int frames) {
        RenderPerformance perf = new RenderPerformance();
        RenderPerformance.Stages stages = new RenderPerformance.Stages();
        long total = 0;
        long begin = System.nanoTime();
        for (int i = 0; i < frames; i++) {
            long vsync = i * 1000000000L / 30;
            if (instrumented) {
                RenderPerformance.Window window = perf.tick(vsync);
                if (window != null) {
                    RenderDiagnostics.update(RenderDiagnostics.PREVIEW, window);
                    wire = window.encode();
                }
            }
            // Both paths pay the existing draw-start/end cost. Only one reads the eight stage clocks.
            long start = System.nanoTime();
            if (instrumented) {
                long scenery = System.nanoTime();
                long road = System.nanoTime();
                long roadEnd = System.nanoTime();
                long marker = System.nanoTime();
                long markerNs = System.nanoTime() - marker;
                long vehicle = System.nanoTime();
                long hud = System.nanoTime();
                stages.hud = markerNs + (System.nanoTime() - hud);
                stages.scenery = road - scenery;
                stages.road = roadEnd - road;
                stages.vehicle = hud - vehicle;
            }
            long drawNs = System.nanoTime() - start;
            if (instrumented) perf.drawn(vsync, vsync + drawNs, stages);
            total += drawNs;
        }
        checksum = total;
        return (System.nanoTime() - begin) / frames;
    }

    public static void main(String[] args) {
        int frames = args.length == 0 ? 180000 : Integer.parseInt(args[0]);
        if (frames < 300) throw new IllegalArgumentException("At least 300 frames per run");
        for (int i = 0; i < 4; i++) {
            run(false, frames / 3);
            run(true, frames / 3);
        }
        long[] delta = new long[11];
        for (int i = 0; i < delta.length; i++) {
            long baseline, enabled;
            if ((i & 1) == 0) {
                baseline = run(false, frames);
                enabled = run(true, frames);
            } else {
                enabled = run(true, frames);
                baseline = run(false, frames);
            }
            delta[i] = enabled - baseline;
        }
        Arrays.sort(delta);
        System.out.printf(Locale.ROOT, "%s %s; %s %s%n", System.getProperty("java.vm.name"),
                System.getProperty("java.version"), System.getProperty("os.name"), System.getProperty("os.arch"));
        System.out.printf(Locale.ROOT, "11 paired runs x %d synthetic frames, 30 frames/window: incremental median %d ns/frame (%.6f ms); min %d, max %d ns/frame%n",
                frames, delta[5], delta[5] / 1000000d, delta[0], delta[10]);
        if (wire == null || wire.length != 88 || checksum == 0 || delta[5] >= 1000000) throw new AssertionError("host benchmark");
    }
}
