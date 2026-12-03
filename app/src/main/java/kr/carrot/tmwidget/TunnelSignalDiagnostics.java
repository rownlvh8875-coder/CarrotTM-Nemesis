package kr.carrot.tmwidget;

/** Stock-navigation position availability during one observed covered passage, on the live display clock. */
final class TunnelSignalDiagnostics {
    static final int CHECKPOINT = 1, COMPLETE = 2, INTERRUPTED = 3;
    private static final long CHECKPOINT_MS = 10000;
    // A paused display cannot tell when either provider expired or resumed.
    private static final long MAX_SAMPLE_INTERVAL_MS = 1500;
    static final long MAX_LOSS_MS = 0xffffffffL;

    private boolean active, missing;
    private long lastAt, lossMs, reportedAt, reportedLoss;
    private int state;
    private long recordingPeriod;

    /** Inside/outside require an actual map observation. Both are false while its position or heading is unknown. */
    boolean sample(boolean observedInside, boolean observedOutside, boolean hasStockPosition, long now) {
        if (active && (now < lastAt || now - lastAt > MAX_SAMPLE_INTERVAL_MS)) return stop();
        if (!active) {
            if (!observedInside || now < 0) return false;
            active = true;
            missing = !hasStockPosition;
            lastAt = now;
            lossMs = 0;
            recordingPeriod = DriveCapture.currentPeriod();
            return report(CHECKPOINT);
        }
        // Charge the preceding interval to the availability observed at its start.
        if (missing) lossMs += now - lastAt;
        lastAt = now;
        missing = !hasStockPosition;
        if (observedOutside) return finish(COMPLETE);
        if (now - reportedAt >= CHECKPOINT_MS && lossMs != reportedLoss) return report(CHECKPOINT);
        return false;
    }

    /** A view/source/lifecycle boundary ends at the last sampled time, even if close happens much later. */
    boolean stop() { return active && finish(INTERRUPTED); }

    int state() { return state; }
    long lossMs() { return lossMs; }

    private boolean finish(int reason) {
        active = false;
        return report(reason);
    }

    private boolean report(int reason) {
        state = reason;
        reportedAt = lastAt;
        reportedLoss = lossMs;
        if (recordingPeriod >= 0 && lossMs <= MAX_LOSS_MS) {
            DriveCapture.offerInPeriod(recordingPeriod, DriveLog.TUNNEL_SIGNAL, lastAt, encode(state, lossMs));
        }
        return true;
    }

    // Source 9 carries only the checkpoint state and the cumulative duration in little-endian milliseconds.
    static byte[] encode(int state, long ms) {
        return new byte[] {(byte) state, (byte) ms, (byte) (ms >> 8), (byte) (ms >> 16), (byte) (ms >> 24)};
    }

    static boolean validState(int state) { return state >= CHECKPOINT && state <= INTERRUPTED; }

    static long decode(byte[] bytes) {
        if (bytes == null || bytes.length != 5 || !validState(bytes[0])) return -1;
        return (bytes[1] & 255L) | (bytes[2] & 255L) << 8 | (bytes[3] & 255L) << 16 | (bytes[4] & 255L) << 24;
    }
}
