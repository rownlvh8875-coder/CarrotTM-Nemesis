package kr.carrot.tmwidget;

/** A linear 280 ms visual fade. Timing uses elapsed real time, independent of packet rate. */
final class VisualFade {
    private static final long DURATION_MS = 280;

    private VisualFade() {}

    static int alpha(long startedMs, long nowMs) {
        if (startedMs < 0 || nowMs <= startedMs) return 255;
        long age = nowMs - startedMs;
        return age >= DURATION_MS ? 0 : (int) ((DURATION_MS - age) * 255 / DURATION_MS);
    }
}
