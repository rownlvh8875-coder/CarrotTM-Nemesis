package kr.carrot.tmwidget;

/** Optional JDK-only ingress. No Android initialization, file access or socket dependency. */
public final class DriveCapture {
    interface Sink { void offer(int source, long mono, long wall, byte[] payload); }
    interface Clock { long now(); }
    static volatile Clock clock = new Clock() {
        public long now() { return System.nanoTime() / 1000000L; }
    };
    public static long now() { return clock.now(); }
    private static volatile Sink sink;
    private static long period;
    static final byte[] EMPTY = new byte[0];
    private DriveCapture() {}

    // A completed measurement belongs only to the opt-in interval in which it began.
    static synchronized void setSink(Sink next) {
        if (sink == next) return;
        period++;
        sink = next;
    }
    static synchronized long currentPeriod() { return enabled() ? period : -1; }
    static synchronized void offerInPeriod(long expected, int source, long mono, byte[] data) {
        if (period == expected) offer(source, mono, data);
    }
    public static boolean enabled() { return sink != null; }
    public static void offer(int source, long mono, byte[] payload) {
        Sink current = sink;
        if (current != null) current.offer(source, mono, System.currentTimeMillis(), payload);
    }
    static void offerAt(int source, long mono, long wall, byte[] payload) {
        Sink current = sink;
        if (current != null) current.offer(source, mono, wall, payload);
    }
}
