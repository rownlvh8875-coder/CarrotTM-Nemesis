package kr.carrot.tmwidget;

import android.os.SystemClock;

import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/** Shares the peer address and the navigation snapshot already published by GRT CarrotBridge. */
public final class BridgeAddress {
    private static final File PRIMARY = new File("/dev/hkg_tmp/carrotbridge_status.json");
    private static final File FALLBACK = new File("/data/local/tmp/carrotbridge_status.json");
    private static final long INTERVAL_MS = 2000;
    private static final long MAX_AGE_MS = 30000; // Same threshold as GRT's own panel.
    // The bridge writes about every 2 s. Never use a frozen turn for the 30 s peer timeout.
    private static final long NAV_AGE_MS = 6000;
    // Two-second file cadence plus the writer's one-second timestamp precision.
    private static final long POSE_AGE_MS = 4000;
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

    private static final class ReaderThread extends Thread {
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
                    Thread.sleep(INTERVAL_MS);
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

    static final class Status {
        final long timestamp;
        final String address;
        final long packetTime;
        final NavInfo navigation;
        final float speedKph;

        Status(long timestamp, String address, long packetTime, NavInfo navigation, float speedKph) {
            this.timestamp = timestamp;
            this.address = address;
            this.packetTime = packetTime;
            this.navigation = navigation;
            this.speedKph = speedKph;
        }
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

    static Status parse(byte[] bytes) {
        if (bytes == null || bytes.length > MAX_BYTES) return null;
        try {
            JSONTokener json = new JSONTokener(new String(bytes, "UTF-8"));
            Object root = json.nextValue();
            if (!(root instanceof JSONObject) || json.nextClean() != 0) return null;
            JSONObject object = (JSONObject) root;
            Object timestamp = object.opt("timestampMs");
            if (!(timestamp instanceof Long || timestamp instanceof Integer)) return null;
            long time = ((Number) timestamp).longValue();
            if (time <= 0) return null;
            Object tx = object.opt("commaTxEnabled");
            Object alive = object.opt("commaAlive");
            if (Boolean.FALSE.equals(tx)) return new Status(time, "", 0, NavInfo.EMPTY, Float.NaN);
            Object ip = object.opt("discoveredCarrotIp");
            String address = "";
            if (!Boolean.FALSE.equals(alive)) {
                if (!Boolean.TRUE.equals(tx) || !Boolean.TRUE.equals(alive) || !(ip instanceof String)) return null;
                if (isUnicast((String) ip)) address = (String) ip;
            }
            JSONObject packet = object.optJSONObject("lastPacket");
            long seconds = packet == null ? -1 : integer(packet, "epochTime");
            if (!Boolean.TRUE.equals(tx) || seconds <= 0 || seconds > time / 1000L) {
                return new Status(time, address, 0, NavInfo.EMPTY, Float.NaN);
            }
            long packetTime = seconds * 1000L;
            float speedKph = (float) coordinate(packet.opt("nPosSpeed"));
            NavInfo nav = time - packetTime < NAV_AGE_MS ? readNavigation(packet, speedKph) : NavInfo.EMPTY;
            return new Status(time, address, packetTime, nav, speedKph);
        } catch (IOException | JSONException | SecurityException unavailable) {
            return null;
        }
    }

    private static long integer(JSONObject packet, String key) {
        Object value = packet.opt(key);
        return value instanceof Integer || value instanceof Long ? ((Number) value).longValue() : -1;
    }

    private static NavInfo readNavigation(JSONObject packet, float speedKph) {
        NavInfo.Builder result = new NavInfo.Builder();
        result.source = NavInfo.BRIDGE;
        double lat = coordinate(packet.opt("vpPosPointLat"));
        double lon = coordinate(packet.opt("vpPosPointLon"));
        float heading = (float) coordinate(packet.opt("nPosAngle"));
        result.setPose(lat, lon, heading, speedKph);
        String location = text(packet.opt("szTBTMainText"));
        String road = text(packet.opt("szPosRoadName"));
        // GRT sometimes fills the current-road field with the target intersection's name.
        if (result.position && !road.equals(location)) result.road = road;
        long code = integer(packet, "nTBTTurnType");
        String maneuver = code > 0 && code <= 201 ? maneuver((int) code) : "";
        if (!maneuver.isEmpty()) {
            result.turn = maneuver;
            result.turnClass = NavInfo.turnClass((int) code);
            result.destinationApproach = code == 201;
            if (result.destinationApproach) result.destinationName = text(packet.opt("szGoalName"));
            else if (!location.isEmpty() && !maneuver.equals(location)) result.turn += " · " + location;
            // The bridge also writes zero for an unavailable distance.
            result.turnM = positive(packet, "nTBTDist", 100_000);
            result.nearDirection = text(packet.opt("szNearDirName"));
            result.farDirection = text(packet.opt("szFarDirName"));
            result.nextTurnM = positive(packet, "nTBTDistNext", 100_000);
            long nextCode = integer(packet, "nTBTTurnTypeNext");
            String next = nextCode > 0 && nextCode <= 201 && nextCode != 51 ? maneuver((int) nextCode) : "";
            if (!next.isEmpty() || result.nextTurnM > 0) {
                String nextName = text(packet.opt("szTBTMainTextNext"));
                result.nextTurn = next.isEmpty() ? "다음 안내" : next;
                if (!nextName.isEmpty() && !nextName.equals(location) && !nextName.equals(result.nextTurn)) {
                    result.nextTurn += " · " + nextName;
                }
            }
        }
        result.remainingM = positive(packet, "nGoPosDist", 2_000_000);
        result.remainingSec = positive(packet, "nGoPosTime", 172_800);
        result.roadLimitKph = positive(packet, "nRoadLimitSpeed", 199);
        int sdiLimit = positive(packet, "nSdiSpeedLimit", 199);
        long type = integer(packet, "nSdiType");
        // Raw OEM limits for speed cameras, section cameras and school zones.
        if (sdiLimit > 0 && (type == 0 || type == 1 || type == 2 || type == 3 || type == 4
                || type == 7 || type == 8 || type == 20 || type == 75 || type == 76)) {
            result.sdiPresent = true;
            result.sdiType = (int) type;
            result.sdiM = positive(packet, "nSdiDist", 100_000);
            result.sdiLimitKph = sdiLimit;
            // GRT 1.3.7 emits type 4/block 2 even before entry. Its range average
            // is positive inside the section and returns to zero when it ends.
            if (type == 4 && integer(packet, "nSdiBlockType") == 2
                    && positive(packet, "nSdiBlockAverageSpeed", 254) > 0) {
                result.sectionLimitKph = sdiLimit;
            }
        }
        NavInfo nav = result.build();
        return nav.position || nav.hasDisplay() ? nav : NavInfo.EMPTY;
    }

    private static int positive(JSONObject packet, String key, int maximum) {
        long value = integer(packet, key);
        return value > 0 && value <= maximum ? (int) value : -1;
    }

    private static double coordinate(Object value) {
        return value instanceof Number ? ((Number) value).doubleValue() : Double.NaN;
    }

    private static String text(Object value) {
        if (!(value instanceof String)) return "";
        String name = ((String) value).trim();
        if (name.startsWith("0x") || name.startsWith("Unknown display type")) return "";
        return name;
    }

    // Published CarrotPacket maneuver codes, not lane indices or recommended lane arrows.
    private static String maneuver(int code) {
        switch (code) {
            case 6: case 18: return "우측 분기";
            case 7: case 17: return "좌측 분기";
            case 11: return "직진";
            case 51: return "도로 안내";
            case 12: return "좌회전";
            case 13: return "우회전";
            case 14: return "유턴";
            case 16: return "급좌회전";
            case 19: return "급우회전";
            case 43: return "우측 고가·지하차도";
            case 44: return "좌측 고가·지하차도";
            case 75: return "고속도로 출구";
            case 101: return "우측 출구";
            case 102: return "좌측 출구";
            case 104: return "고속도로 우측 분기";
            case 105: return "고속도로 좌측 분기";
            case 131: return "회전교차로";
            case 153: return "톨게이트";
            case 201: return "목적지 접근";
            default: return "";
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
        private long packetTime;
        private long navExpiresAt, poseExpiresAt, headingExpiresAt;
        private final NavInfo.Course course = new NavInfo.Course();
        private NavInfo navigation = NavInfo.EMPTY;

        synchronized void update(Status primary, Status fallback, long wall, long elapsed) {
            // The writer uses this device's wall clock. Rebase if the head unit corrects it.
            if (timestamp > wall) {
                timestamp = 0;
                address = "";
                packetTime = 0;
                navExpiresAt = poseExpiresAt = 0;
                course.reset();
                navigation = NavInfo.EMPTY;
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
                if (status.navigation == NavInfo.EMPTY ||
                        (!navigation.turn.isEmpty() && status.navigation.turn.isEmpty())) {
                    navigation = status.navigation;
                }
                if (!status.navigation.position) {
                    navigation = navigation.withoutPose();
                    course.reset();
                }
                return;
            }
            timestamp = status.timestamp;
            address = status.address;
            expiresAt = elapsed + MAX_AGE_MS - (wall - timestamp);
            if (status.packetTime != 0 && status.packetTime < packetTime) return;
            long expiry = elapsed + NAV_AGE_MS - (wall - status.packetTime);
            // Updating the outer status or adjusting the clock cannot extend a frozen packet's life.
            boolean repeated = packetTime == status.packetTime;
            navExpiresAt = repeated ? Math.min(navExpiresAt, expiry) : expiry;
            long poseExpiry = elapsed + POSE_AGE_MS - (wall - status.packetTime);
            poseExpiresAt = repeated ? Math.min(poseExpiresAt, poseExpiry) : poseExpiry;
            packetTime = status.packetTime;
            if (elapsed >= poseExpiresAt) {
                course.reset();
                navigation = status.navigation.withoutPose();
            } else {
                navigation = course.resolve(status.navigation, status.speedKph, status.packetTime, POSE_AGE_MS);
                long headingExpiry = elapsed + (course.headingUntil - wall);
                headingExpiresAt = repeated ? Math.min(headingExpiresAt, headingExpiry) : headingExpiry;
            }
        }

        synchronized String host(long wall, long elapsed) {
            if (timestamp > wall || wall - timestamp > MAX_AGE_MS || elapsed >= expiresAt) address = "";
            return address;
        }

        synchronized NavInfo navigation(long wall, long elapsed) {
            if (timestamp > wall || packetTime > wall || wall - packetTime >= NAV_AGE_MS || elapsed >= navExpiresAt) {
                navigation = NavInfo.EMPTY;
                course.reset();
            } else if (wall - packetTime >= POSE_AGE_MS || elapsed >= poseExpiresAt) {
                navigation = navigation.withoutPose();
                course.reset();
            } else if (wall > course.headingUntil || elapsed > headingExpiresAt) {
                navigation = navigation.withoutHeading();
            }
            return navigation;
        }
    }
}
