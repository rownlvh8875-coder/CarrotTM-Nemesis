package kr.carrot.tmwidget;

/** Start-to-start timing on the handler uptime clock. Never queue catch-up draws. */
final class FramePacer {
    private static final int[] PERIOD_MS = {63, 80, 100, 125, 167, 250, 333};
    private int level, costlyFrames, cheapFrames, unchangedFrames;

    void reset() {
        level = costlyFrames = cheapFrames = unchangedFrames = 0;
    }

    long next(long started, long finished, boolean published, boolean hasScene) {
        if (!hasScene) {
            reset();
            return finished + 500;
        }
        long work = Math.max(0, finished - started);
        // Allow the host time to display a frame without matching every millisecond we drew.
        long margin = Math.max(8, Math.min(36, (work + 3) / 4));
        long required = work + margin;
        if (published) {
            if (unchangedFrames >= 10) {
                // First change after idling responds to the cost of the new scene.
                level = fit(required);
                costlyFrames = cheapFrames = 0;
            } else if (required > PERIOD_MS[level]) {
                cheapFrames = 0;
                if (++costlyFrames >= 3) {
                    level = fit(required);
                    costlyFrames = 0;
                }
            } else {
                costlyFrames = 0;
                if (level > 0 && required + 5 <= PERIOD_MS[level - 1]) {
                    if (++cheapFrames >= 8) {
                        level--;
                        cheapFrames = 0;
                    }
                } else cheapFrames = 0;
            }
            unchangedFrames = 0;
        } else {
            unchangedFrames = Math.min(12, unchangedFrames + 1);
        }
        int period = PERIOD_MS[level];
        if (unchangedFrames >= 12) period = Math.max(period, 250);
        else if (unchangedFrames >= 6) period = Math.max(period, 125);
        return Math.max(started + period, finished + margin);
    }

    private static int fit(long required) {
        int i = 0;
        while (i + 1 < PERIOD_MS.length && required > PERIOD_MS[i]) i++;
        return i;
    }
}
