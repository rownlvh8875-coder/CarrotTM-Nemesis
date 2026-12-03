package kr.carrot.tmwidget;

import android.os.SystemClock;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/** Shares the peer address and the navigation snapshot already published by GRT CarrotBridge. */
public final class BridgeAddress extends BridgeStatus {
    private static final File PRIMARY = new File("/dev/hkg_tmp/carrotbridge_status.json");
    private static final File FALLBACK = new File("/data/local/tmp/carrotbridge_status.json");
    private static ReaderThread reader;
    private static int users;

    private BridgeAddress() {}

    public static synchronized void acquire() {
        if (users++ == 0) {
            reader = new ReaderThread();
            reader.start();
        }
    }

    public static synchronized void release() {
        if (users > 0 && --users == 0) {
            reader.interrupt();
            reader = null;
            DriveCapture.offer(DriveLog.GRT_RESET, DriveCapture.now(), DriveCapture.EMPTY);
        }
    }

    /** Never performs I/O. An empty string means that no current, connected peer is known. */
    public static synchronized String host() {
        if (reader == null) return "";
        return reader.cache.host(System.currentTimeMillis(), SystemClock.elapsedRealtime());
    }

    public static synchronized NavInfo navigation() {
        if (reader == null) return NavInfo.EMPTY;
        return reader.cache.navigation(System.currentTimeMillis(), SystemClock.elapsedRealtime());
    }

    static synchronized StockPositionClock stockPositionClock() {
        return reader == null ? null : reader.stock;
    }

    private static final class ReaderThread extends Thread {
        final StockPositionClock stock = new StockPositionClock();
        final Cache cache = new Cache();
        long clockOffset = Long.MIN_VALUE;

        ReaderThread() {
            super("CarrotBridge-status");
            setDaemon(true);
        }

        @Override public void run() {
            while (!isInterrupted()) {
                byte[] a = readBytes(PRIMARY), b = readBytes(FALLBACK);
                Status primary = parse(a), fallback = parse(b);
                long wall = System.currentTimeMillis();
                long at = SystemClock.elapsedRealtime();
                cache.update(primary, fallback, wall, at);
                stock.observe(at, cache.positionValidUntil(wall, at));
                synchronized (BridgeAddress.class) {
                    if (reader != this) return;
                    if (DriveCapture.enabled()) {
                        long offset = wall - at;
                        if (clockOffset != Long.MIN_VALUE && Math.abs(offset - clockOffset) > 100) {
                            DriveCapture.offerAt(DriveLog.GRT_RESET, at, wall, DriveCapture.EMPTY);
                        }
                        clockOffset = offset;
                        capture(DriveLog.GRT, a, primary, wall, at);
                        capture(DriveLog.GRT_FALLBACK, b, fallback, wall, at);
                    }
                }
                try {
                    Thread.sleep(StockPositionClock.POLL_MS);
                } catch (InterruptedException stopped) {
                    return;
                }
            }
        }
    }

    private static void capture(int source, byte[] bytes, Status status, long wall, long mono) {
        if (status != null && status.timestamp <= wall && wall - status.timestamp <= MAX_AGE_MS)
            DriveCapture.offerAt(source, mono, wall, bytes);
    }

    // An in-place writer can be between truncate and rewrite when we open its file.
    // A parse failure yields no observation, distinct from a valid disconnect record.
    static Status read(File file) { return parse(readBytes(file)); }

    private static byte[] readBytes(File file) {
        try {
            if (!file.isFile()) return null;
            ByteArrayOutputStream bytes = new ByteArrayOutputStream(2048);
            try (FileInputStream input = new FileInputStream(file)) {
                byte[] buffer = new byte[2048];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (bytes.size() + count > MAX_BYTES) return null;
                    bytes.write(buffer, 0, count);
                }
            }
            return bytes.toByteArray();
        } catch (IOException | SecurityException unavailable) {
            return null;
        }
    }
}
