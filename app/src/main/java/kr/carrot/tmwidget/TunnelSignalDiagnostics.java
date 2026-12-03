package kr.carrot.tmwidget;

/** Stock-navigation position availability during one observed covered passage, on the live display clock. */
final class TunnelSignalDiagnostics implements DriveCapture.RecordingBoundary {
    static final int CHECKPOINT = 1, COMPLETE = 2, INTERRUPTED = 3;
    private static final long CHECKPOINT_MS = 10000;
    static final long MAX_LOSS_MS = 0xffffffffL;

    private boolean active;
    private StockPositionClock source;
    private long sourceMissingMs, sourceGeneration;
    private long lastAt, lossMs, reportedAt, reportedLoss;
    private int state;
    private boolean recording;
    private long recordingBaseline;

    /** Inside/outside require an actual map observation. Both are false while its position or heading is unknown. */
    boolean sample(boolean observedInside, boolean observedOutside, StockPositionClock stock, long now) {
        if (!active && !observedInside) return false;
        synchronized (DriveCapture.class) {
            StockPositionClock.Tick tick = stock == null ? null : stock.at(now);
            if (active && (now < lastAt || stock != source || tick == null || sourceGeneration != tick.generation)) {
                return finish(INTERRUPTED);
            }
            if (!active) {
                if (tick == null) return false;
                active = true;
                source = stock;
                sourceGeneration = tick.generation;
                sourceMissingMs = tick.missingAt(now);
                lastAt = now;
                lossMs = 0;
                DriveCapture.boundary = this;
                startRecordingIfEnabled();
                return report(CHECKPOINT);
            }
            // Reader observations include GRT expiry and recovery between display frames.
            // A worker can publish a poll whose timestamp just preceded a frame that already sampled.
            long missing = Math.max(sourceMissingMs, tick.missingAt(now));
            lossMs += missing - sourceMissingMs;
            sourceMissingMs = missing;
            lastAt = now;
            if (observedOutside) return finish(COMPLETE);
            boolean newRecording = startRecordingIfEnabled();
            if (now - reportedAt >= CHECKPOINT_MS && lossMs != reportedLoss) return report(CHECKPOINT);
            if (newRecording) capture(CHECKPOINT);
            return false;
        }
    }

    /** A view/source/lifecycle boundary ends at the last sampled time, even if close happens much later. */
    boolean stop() {
        synchronized (DriveCapture.class) { return active && finish(INTERRUPTED); }
    }

    int state() { return state; }
    long lossMs() { return lossMs; }

    private boolean finish(int reason) {
        active = false;
        source = null;
        if (DriveCapture.boundary == this) DriveCapture.boundary = null;
        boolean result = report(reason);
        recording = false;
        return result;
    }

    private boolean report(int reason) {
        state = reason;
        reportedAt = lastAt;
        reportedLoss = lossMs;
        capture(reason);
        return true;
    }

    /** Starting mid-passage anchors the recorder to the first tick it actually sampled after opt-in. */
    private boolean startRecordingIfEnabled() {
        if (recording || !DriveCapture.enabled()) return false;
        recording = true;
        recordingBaseline = lossMs;
        return true;
    }

    @Override public void recordingStopping() {
        capture(INTERRUPTED);
        recording = false;
    }

    private void capture(int reason) {
        long recordedLoss = lossMs - recordingBaseline;
        if (recording && recordedLoss <= MAX_LOSS_MS) {
            DriveCapture.offer(DriveLog.TUNNEL_SIGNAL, lastAt, encode(reason, recordedLoss));
        }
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
