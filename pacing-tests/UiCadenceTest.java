package kr.carrot.tmwidget;

/** Deterministic display-clock checks. Run without Android or a real wall clock. */
public final class UiCadenceTest {
    private static final class Display {
        final UiCadence cadence = new UiCadence();
        long vsync = 1000000000L;
        long previous;

        int movingFrames(int seconds, int hz, int workMs) {
            int count = 0;
            long start = vsync;
            for (int i = 0; i < hz * seconds; i++) {
                vsync = start + (long) i * 1000000000L / hz;
                if (!cadence.due(vsync)) continue;
                if (cadence.sampled(vsync, UiCadence.CHANGED) != 0)
                    throw new AssertionError("Unexpected idle poll while moving");
                cadence.rendered(workMs * 1000000L, previous == 0 ? 0 : vsync - previous);
                previous = vsync;
                count++;
            }
            vsync = start + seconds * 1000000000L;
            return count;
        }
    }

    private static void near(int value, int expected) {
        if (Math.abs(value - expected) > 1)
            throw new AssertionError("Expected " + expected + " display frames, got " + value);
    }

    public static void main(String[] args) {
        for (int hz : new int[] {50, 60, 75, 90, 120}) {
            Display screen = new Display();
            near(screen.movingFrames(10, hz, 4), 300);
        }
        Display slow = new Display();
        slow.movingFrames(2, 60, 26);
        near(slow.movingFrames(2, 60, 26), 40);
        slow.movingFrames(2, 60, 38);
        near(slow.movingFrames(2, 60, 38), 30);
        slow.movingFrames(12, 60, 6);
        near(slow.movingFrames(2, 60, 6), 60);

        UiCadence idle = new UiCadence();
        if (idle.sampled(1000000000L, UiCadence.EMPTY) != 250) throw new AssertionError("Empty poll");
        idle.sampled(1200000000L, UiCadence.CHANGED);
        idle.sampled(1233333333L, UiCadence.UNCHANGED);
        if (idle.sampled(1600000000L, UiCadence.UNCHANGED) != 125) throw new AssertionError("Idle poll");
        if (!idle.due(1600000001L)) throw new AssertionError("Touch should wake immediately");
        if (idle.sampled(1600000001L, UiCadence.CHANGED) != 0) throw new AssertionError("Resume movement");
        idle.sampled(6500000000L, UiCadence.CHANGED);
        if (idle.due(6500000001L)) throw new AssertionError("Overdue slots must not be replayed");
        System.out.println("PASS 30 FPS across 50–120 Hz, 20/15 FPS load adaptation, recovery, idle/wake and late frames");
    }
}
