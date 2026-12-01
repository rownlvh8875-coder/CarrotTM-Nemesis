package kr.carrot.tmwidget;

import android.os.SystemClock;

import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/** Shares the address already discovered by GRT CarrotBridge across active widget views. */
public final class BridgeAddress {
    private static final File PRIMARY = new File("/dev/hkg_tmp/carrotbridge_status.json");
    private static final File FALLBACK = new File("/data/local/tmp/carrotbridge_status.json");
    private static final long INTERVAL_MS = 2000;
    private static final long MAX_AGE_MS = 30000; // Same threshold as GRT's own panel.
    private static final int MAX_BYTES = 65536;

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
        }
    }

    /** Never performs I/O. An empty string means that no current, connected peer is known. */
    public static synchronized String host() {
        if (reader == null) return "";
        return reader.cache.host(System.currentTimeMillis(), SystemClock.elapsedRealtime());
    }

    private static final class ReaderThread extends Thread {
        final Cache cache = new Cache();

        ReaderThread() {
            super("CarrotBridge-status");
            setDaemon(true);
        }

        @Override public void run() {
            while (!isInterrupted()) {
                Status primary = read(PRIMARY);
                Status fallback = read(FALLBACK);
                cache.update(primary, fallback, System.currentTimeMillis(), SystemClock.elapsedRealtime());
                try {
                    Thread.sleep(INTERVAL_MS);
                } catch (InterruptedException stopped) {
                    return;
                }
            }
        }
    }

    static final class Status {
        final long timestamp;
        final String address;

        Status(long timestamp, String address) {
            this.timestamp = timestamp;
            this.address = address;
        }
    }

    // An in-place writer can be between truncate and rewrite when we open its file.
    // A parse failure yields no observation, distinct from a valid disconnect record.
    static Status read(File file) {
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
            JSONTokener json = new JSONTokener(bytes.toString("UTF-8"));
            Object root = json.nextValue();
            if (!(root instanceof JSONObject) || json.nextClean() != 0) return null;
            JSONObject object = (JSONObject) root;
            Object timestamp = object.opt("timestampMs");
            if (!(timestamp instanceof Long || timestamp instanceof Integer)) return null;
            long time = ((Number) timestamp).longValue();
            if (time <= 0) return null;
            Object tx = object.opt("commaTxEnabled");
            Object alive = object.opt("commaAlive");
            if (Boolean.FALSE.equals(tx) || Boolean.FALSE.equals(alive)) return new Status(time, "");
            Object ip = object.opt("discoveredCarrotIp");
            if (!Boolean.TRUE.equals(tx) || !Boolean.TRUE.equals(alive) || !(ip instanceof String)) return null;
            String address = (String) ip;
            return new Status(time, isUnicast(address) ? address : "");
        } catch (IOException | JSONException | SecurityException unavailable) {
            return null;
        }
    }

    private static boolean isUnicast(String address) {
        if (address.length() < 7 || address.length() > 15) return false;
        String[] octets = address.split("\\.", -1);
        if (octets.length != 4) return false;
        for (int i = 0; i < octets.length; i++) {
            String part = octets[i];
            if (part.length() == 0 || part.length() > 3 || (part.length() > 1 && part.charAt(0) == '0')) return false;
            int value = 0;
            for (int j = 0; j < part.length(); j++) {
                char digit = part.charAt(j);
                if (digit < '0' || digit > '9') return false;
                value = value * 10 + digit - '0';
            }
            if (value > 255 || (i == 0 && (value == 0 || value == 127 || value >= 224))) return false;
        }
        return true;
    }

    static final class Cache {
        private long timestamp;
        private long expiresAt;
        private String address = "";

        synchronized void update(Status primary, Status fallback, long wall, long elapsed) {
            // The writer uses this device's wall clock. Rebase if the head unit corrects it.
            if (timestamp > wall) {
                timestamp = 0;
                address = "";
            }
            accept(primary, wall, elapsed);
            accept(fallback, wall, elapsed);
        }

        private void accept(Status status, long wall, long elapsed) {
            if (status == null || status.timestamp > wall || wall - status.timestamp > MAX_AGE_MS) return;
            if (status.timestamp < timestamp) return;
            if (status.timestamp == timestamp) {
                // A fresh disconnect wins over a same-time file from the other location.
                if (status.address.isEmpty()) address = "";
                return;
            }
            timestamp = status.timestamp;
            address = status.address;
            expiresAt = elapsed + MAX_AGE_MS - (wall - timestamp);
        }

        synchronized String host(long wall, long elapsed) {
            if (timestamp > wall || wall - timestamp > MAX_AGE_MS || elapsed >= expiresAt) address = "";
            return address;
        }
    }
}
