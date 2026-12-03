package kr.carrot.tmwidget;

/** Cumulative time without a valid GRT position, sampled by its status-file reader on the monotonic clock. */
final class StockPositionClock {
    static final long POLL_MS = 2000;
    // A regular poll may have some scheduling delay. Beyond two poll periods input continuity is unknown.
    private static final long MAX_POLL_GAP_MS = 2 * POLL_MS;
    // A frame can request its start time just after a newer poll was posted.
    private final Tick[] ticks = new Tick[8];
    private int next, count;
    private long generation;

    static final class Tick {
        final long at, validUntil, missingBefore, generation;
        Tick(long at, long validUntil, long missingBefore, long generation) {
            this.at = at;
            this.validUntil = validUntil;
            this.missingBefore = missingBefore;
            this.generation = generation;
        }
        long missingAt(long now) { return missingBefore + Math.max(0, now - validUntil); }
    }

    synchronized void observe(long now, long validUntil) {
        Tick prev = count == 0 ? null : ticks[(next + ticks.length - 1) % ticks.length];
        boolean continuous = prev != null && now >= prev.at && now - prev.at <= MAX_POLL_GAP_MS;
        if (!continuous) {
            count = 0;
            generation++;
        }
        ticks[next] = new Tick(now, Math.max(now, validUntil), continuous ? prev.missingAt(now) : 0, generation);
        next = (next + 1) % ticks.length;
        count = Math.min(ticks.length, count + 1);
    }

    synchronized Tick at(long now) {
        for (int i = 1; i <= count; i++) {
            Tick tick = ticks[(next + ticks.length - i) % ticks.length];
            if (tick.at <= now) return now - tick.at <= MAX_POLL_GAP_MS ? tick : null;
        }
        return null;
    }
}
