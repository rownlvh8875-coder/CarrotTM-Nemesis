package kr.carrot.tmwidget;

/** Optional JDK-only ingress. No Android initialization, file access or socket dependency. */
public final class DriveCapture {
    interface Sink { void offer(int source, long mono, long wall, byte[] payload); }
    interface Clock { long now(); }
    static volatile Clock clock = new Clock() {
        public long now() { return System.nanoTime() / 1000000L; }
    };
    public static long now() { return clock.now(); }
    static volatile Sink sink;
    static final byte[] EMPTY = new byte[0];
    private DriveCapture() {}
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
