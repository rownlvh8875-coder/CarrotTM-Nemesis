package kr.carrot.tmwidget;

/** Schedules one future draw. All times use Handler's monotonic uptime clock. */
final class FramePacer {
    private static final int[] PERIOD_MS = {125, 167, 250, 333, 500};
    private int level;
    private int costlyFrames;
    private int cheapFrames;
    private int unchangedFrames;

    void reset() {
        level = 0;
        costlyFrames = 0;
        cheapFrames = 0;
        unchangedFrames = 0;
    }

    long next(long started, long finished, boolean published, boolean hasScene) {
        long work = Math.max(0, finished - started);
        if (!hasScene) {
            reset();
            return finished + 500;
        }
        if (!published) {
            if (unchangedFrames < 6) unchangedFrames++;
        } else {
            unchangedFrames = 0;
            // Leave headroom for navigation and for applying the RemoteViews in the host.
            if (work * 3 > PERIOD_MS[level]) {
                cheapFrames = 0;
                if (++costlyFrames >= 3 && level < PERIOD_MS.length - 1) {
                    level++;
                    costlyFrames = 0;
                }
            } else {
                costlyFrames = 0;
                if (level > 0 && work * 4 <= PERIOD_MS[level - 1]) {
                    if (++cheapFrames >= 16) {
                        level--;
                        cheapFrames = 0;
                    }
                } else {
                    cheapFrames = 0;
                }
            }
        }
        int period = PERIOD_MS[level];
        if (unchangedFrames >= 6) period = Math.max(period, 250);
        // Long draws skip missed slots. Never queue a burst to catch up.
        return Math.max(started + period, finished + Math.max(12, Math.min(work, 125)));
    }
}
