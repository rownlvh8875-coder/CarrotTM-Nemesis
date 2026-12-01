package kr.carrot.tmwidget;

/** Absolute display deadlines for an in-process View; times are monotonic nanoseconds. */
final class UiCadence {
    static final int EMPTY = 0, UNCHANGED = 1, CHANGED = 2;
    private static final long[] PERIOD = {1000000000L / 30, 1000000000L / 20, 1000000000L / 15};
    private static final long TOLERANCE = 1000000L;
    private long deadline, stillSince = -1;
    private int level, heavy, light;

    void reset() {
        deadline = 0;
        stillSince = -1;
        level = heavy = light = 0;
    }

    boolean due(long vsync) { return vsync + TOLERANCE >= deadline; }

    int targetFps() { return level == 0 ? 30 : level == 1 ? 20 : 15; }

    /** Returns the delay in milliseconds before requesting another vsync. */
    int sampled(long vsync, int result) {
        if (result == CHANGED) stillSince = -1;
        else if (stillSince == -1) stillSince = vsync;
        if (result == EMPTY || (result == UNCHANGED && vsync - stillSince >= 250000000L)) {
            deadline = 0;
            return result == EMPTY ? 250 : 125;
        }
        long period = PERIOD[level];
        if (deadline == 0) deadline = vsync;
        // Advance from the display clock's phase, skipping any missed slots.
        deadline += (1 + Math.max(0, vsync + TOLERANCE - deadline) / period) * period;
        return 0;
    }

    void rendered(long sampleAndDraw, long displayGap) {
        long period = PERIOD[level];
        boolean late = displayGap > period * 3 / 2 + TOLERANCE;
        if (sampleAndDraw > period * 2 / 3 || late) {
            light = 0;
            if (++heavy >= 4 && level < PERIOD.length - 1) {
                level++;
                heavy = 0;
            }
        } else {
            heavy = 0;
            if (level > 0 && sampleAndDraw <= PERIOD[level - 1] / 2) {
                if (++light >= 75) {
                    level--;
                    light = 0;
                }
            } else light = 0;
        }
    }
}
