package kr.carrot.tmwidget;

/** Optional JDK-only ingress. No Android initialization, file access or socket dependency. */
public final class DriveCapture {
    interface Sink { void offer(int source, long mono, byte[] payload); }
    static volatile Sink sink;
    static final byte[] EMPTY = new byte[0];
    private DriveCapture() {}
    public static boolean enabled() { return sink != null; }
    public static void offer(int source, long mono, byte[] payload) {
        Sink current = sink;
        if (current != null) current.offer(source, mono, payload);
    }
}
