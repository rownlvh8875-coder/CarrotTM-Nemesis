package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import java.io.Closeable;
import java.io.File;
import java.io.IOException;
import java.util.Arrays;

/** Application-private capture service. All filesystem work runs on its worker or an offline reader. */
public final class DriveRecorder implements Runnable {
    static final String ENABLE = "drive_recording", LIMIT = "drive_recording_mib";
    static final int DEFAULT_MIB = 200;
    private static final long MIB = 1024L * 1024;
    private static DriveRecorder recorder;
    private final Context context;
    private final DriveInbox inbox = new DriveInbox(256, 2 * 1024 * 1024);
    private volatile int limit = DEFAULT_MIB;
    private volatile String message = "";
    private volatile Stats stats = new Stats(0, 0, 0, -1, 0);
    private SharedPreferences preferences;
    private boolean loaded;
    private volatile boolean measuringDevice;

    static final class Stats {
        final long bytes, durationMs, savedBytes, minuteBytes, drops;
        Stats(long bytes, long durationMs, long savedBytes, long minuteBytes, long drops) {
            this.bytes = bytes;
            this.durationMs = durationMs;
            this.savedBytes = savedBytes;
            this.minuteBytes = minuteBytes;
            this.drops = drops;
        }
    }

    private DriveRecorder(Context app) { context = app; }
    static void start(Context app) {
        DriveCapture.clock = new DriveCapture.Clock() {
            public long now() { return android.os.SystemClock.elapsedRealtime(); }
        };
        recorder = new DriveRecorder(app.getApplicationContext());
        Thread worker = new Thread(recorder, "TM-recording");
        worker.setDaemon(true);
        worker.start();
    }
    static DriveRecorder instance() { return recorder; }
    Stats stats() { return stats; }
    String message() { return message; }
    synchronized boolean ready() { return loaded; }

    synchronized void enable(boolean on) {
        capture(on);
        preferences.edit().putBoolean(ENABLE, on).apply();
    }

    private void capture(boolean on) {
        // On disable, let the active tunnel measurement enqueue its final sample before the queue closes.
        if (on) inbox.enable(true);
        DriveCapture.setSink(on ? inbox : null);
        if (!on) inbox.enable(false);
    }
    void cap(int mib) {
        limit = bounded(mib);
        preferences.edit().putInt(LIMIT, limit).apply();
    }
    private static int bounded(int mib) { return Math.max(10, Math.min(400, mib)); }
    int limit() { return limit; }
    boolean saving() { return inbox.saving(); }
    void preserve(boolean replace) { message = "주행 기록을 보존하는 중"; inbox.save(replace); }

    public static File savedDirectory(Context context) { return new File(context.getFilesDir(), "drive-logs/saved"); }
    public static File[] savedSessions(Context context) throws IOException { return new DriveSaved(savedDirectory(context)).sessions(); }
    public static Lease openSaved(Context context, File session) throws IOException {
        return new Lease(session, new DriveSaved(savedDirectory(context)).acquire(session));
    }

    public static final class Lease implements Closeable {
        public final File[] segments;
        private File session;
        Lease(File session, File[] segments) { this.session = session; this.segments = segments; }
        public synchronized void close() {
            if (session != null) { DriveSaved.release(session); session = null; }
        }
    }

    private String version() {
        try { return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName; }
        catch (PackageManager.NameNotFoundException missing) { return "unknown"; }
    }

    private static void reset(DriveRing ring, DriveInbox.Event event, long cap) throws IOException {
        ring.append(event.mono, event.wall, DriveLog.PRIMARY_RESET, DriveCapture.EMPTY, cap);
        ring.append(event.mono, event.wall, DriveLog.NAV_RESET, DriveCapture.EMPTY, cap);
        ring.append(event.mono, event.wall, DriveLog.GRT_RESET, DriveCapture.EMPTY, cap);
    }

    private void recordDeviceIfDue(final long mono) {
        if (measuringDevice) return;
        final long period = inbox.claimDeviceMetrics(mono);
        if (period == 0) return;
        measuringDevice = true;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    byte[] sample = DeviceDiagnostics.measure(context).encode();
                    inbox.offerDeviceMetrics(period, sample);
                } catch (RuntimeException unavailable) {
                    message = "기기 진단 표본을 읽을 수 없습니다.";
                } finally { measuringDevice = false; }
            }
        }, "tm-device-record").start();
    }

    @Override public void run() {
        preferences = context.getSharedPreferences("widget", Context.MODE_PRIVATE);
        synchronized (this) {
            limit = bounded(preferences.getInt(LIMIT, DEFAULT_MIB));
            boolean enabled = preferences.getBoolean(ENABLE, false);
            capture(enabled);
            loaded = true;
        }
        String version = version();
        DriveSaved saved = new DriveSaved(savedDirectory(context));
        DriveRing ring = null;
        boolean gap = true;
        long lastStatus = -1, savedBytes = 0;
        byte[][] previousGRT = new byte[2][];
        while (!Thread.currentThread().isInterrupted()) {
            long cap = limit * MIB;
            try {
                if (ring == null) {
                    saved.recover();
                    savedBytes = saved.bytes();
                    ring = new DriveRing(new File(context.getFilesDir(), "drive-logs/ring"), version,
                            DriveInbox.now(), System.currentTimeMillis(), cap);
                    stats = new Stats(ring.bytes(), ring.durationMs(), savedBytes,
                            inbox.latestMinute(DriveInbox.now()), inbox.dropped());
                }
                // With capture off and no expiring ring, sleep until the next user action.
                DriveInbox.Event event = inbox.poll(ring.bytes() == 0 && !DriveCapture.enabled() ? -1 : 1000);
                if (event != null) {
                    if (event.source == DriveInbox.GAP) {
                        if (ring.bytes() > 0) {
                            reset(ring, event, cap);
                            previousGRT[0] = previousGRT[1] = null;
                            gap = false;
                        } else gap = true;
                    } else if (event.source == DriveInbox.SAVE || event.source == DriveInbox.REPLACE) {
                        try {
                            ring.trim(DriveInbox.now(), cap);
                            if (ring.bytes() == 0) message = "보존할 주행 기록이 없습니다";
                            else if (event.source == DriveInbox.SAVE && saved.sessions().length > 0) {
                                message = "보존 기록이 있습니다 · 교체를 확인하세요";
                                savedBytes = saved.bytes();
                            } else {
                                try {
                                    saved.preserve(ring);
                                    savedBytes = saved.bytes();
                                    message = "현재 주행 기록을 보존했습니다";
                                } catch (DriveSaved.Busy reading) { message = "이전 보존 기록 사용 중 · 사용 후 다시 보존하세요"; }
                                catch (IOException failed) { message = "보존 실패 · 저장 공간을 확인하세요"; }
                            }
                            stats = new Stats(ring.bytes(), ring.durationMs(), savedBytes,
                                    inbox.latestMinute(DriveInbox.now()), inbox.dropped());
                        } finally { inbox.saved(); }
                        lastStatus = -1;
                    } else if (ring.bytes() > 0 || event.payload.length > 0) {
                        if (gap) {
                            reset(ring, event, cap);
                            previousGRT[0] = previousGRT[1] = null;
                            gap = false;
                        }
                        if (event.source == DriveLog.GRT_RESET) previousGRT[0] = previousGRT[1] = null;
                        int slot = event.source == DriveLog.GRT ? 0 : event.source == DriveLog.GRT_FALLBACK ? 1 : -1;
                        if (slot < 0 || !Arrays.equals(previousGRT[slot], event.payload)) {
                            ring.append(event.mono, event.wall, event.source, event.payload, cap);
                            if (slot >= 0) previousGRT[slot] = event.payload;
                        }
                    }
                }
                long now = DriveInbox.now();
                if (lastStatus < 0 || now - lastStatus >= 1000) {
                    recordDeviceIfDue(now);
                    ring.trim(now, cap);
                    stats = new Stats(ring.bytes(), ring.durationMs(), savedBytes, inbox.latestMinute(now), inbox.dropped());
                    lastStatus = now;
                }
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            } catch (IOException | SecurityException unavailable) {
                gap = true;
                message = "기록 대기 · 저장 공간을 확인하세요";
                if (ring != null) {
                    try { ring.close(); } catch (IOException ignored) {}
                    ring = null;
                }
                try { Thread.sleep(1000); } catch (InterruptedException stopped) { Thread.currentThread().interrupt(); }
            }
        }
        if (ring != null) try { ring.close(); } catch (IOException ignored) {}
    }
}
