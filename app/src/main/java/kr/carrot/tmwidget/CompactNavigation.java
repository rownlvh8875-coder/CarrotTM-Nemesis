package kr.carrot.tmwidget;

import java.nio.Buffer;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.charset.Charset;

/** The v1 service-21 subset in CarrotVisionCompact. Position and course are held only in memory for live display. */
final class CompactNavigation {
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final int[] LAMPS = {NavInfo.RED, NavInfo.LEFT, NavInfo.GREEN, NavInfo.RIGHT, NavInfo.UTURN};
    private static final long FRESH_MS = 1500;

    private String session;
    private long generation = -1, publishNanos = -1, clockOffset;
    private NavInfo observation = NavInfo.EMPTY, lastRaw = NavInfo.EMPTY;
    private final NavInfo.Course course = new NavInfo.Course();
    private long lastChange = -1, lastHeartbeat = -1;
    private boolean connected, suppressManeuver, allowClockReset;
    private final String[] retiredSessions = new String[4];
    private int retireSlot;
    private static final NavInfo CONNECTED_ONLY, CONNECTED_OFF_ROUTE;
    static {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.COMMA;
        CONNECTED_ONLY = b.build();
        b.suppressManeuver = true;
        CONNECTED_OFF_ROUTE = b.build();
    }

    void suspended() {
        connected = false;
        allowClockReset = true;
        observation = lastRaw = NavInfo.EMPTY;
        course.reset();
        lastChange = lastHeartbeat = -1;
    }

    NavInfo get(long now) {
        if (!connected || !fresh(lastHeartbeat, now)) return NavInfo.EMPTY;
        if (fresh(lastChange, now)) {
            if (now > course.headingUntil) observation = observation.withoutHeading();
            return observation;
        }
        return suppressManeuver ? CONNECTED_OFF_ROUTE : CONNECTED_ONLY;
    }

    private static boolean fresh(long at, long now) {
        return at >= 0 && now >= at && now - at < FRESH_MS;
    }

    boolean read(ByteBuffer in, long now) {
        if ((in.getShort() & 65535) != 1) return false;
        long gen = in.getLong();
        String id = text(in, 128);
        long published = in.getLong();
        boolean online = flag(in);
        if (gen < 0 || published <= 0 || (online && id.isEmpty())) return false;
        if (!online && id.isEmpty() && session != null) id = session;
        boolean sameSession = id.equals(session);
        if (sameSession) {
            if (published <= publishNanos || (online && gen < generation)) return false;
        } else if (session != null) {
            for (String old : retiredSessions) if (id.equals(old)) return false;
            if (published <= publishNanos && !allowClockReset) return false;
        }

        NavInfo.Builder b = new NavInfo.Builder();
        boolean vehicle = flag(in);
        double lat = in.getDouble(), lon = in.getDouble();
        float heading = in.getFloat(), speedKph = in.getFloat();
        String road = text(in, 1024);
        if (vehicle) {
            b.setPose(lat, lon, heading, speedKph);
            b.road = road;
        }

        guidance(in, b);
        guidance(in, null); // never show the following instruction as the current one
        boolean currentLane = lane(in, b, true, true);
        int ahead = in.get() & 255;
        for (int i = 0; i < ahead; i++) lane(in, b, !currentLane, false);
        skipSpeed(in);
        b.signalPresent = flag(in);
        int signalDistance = in.getInt();
        b.signalM = distance(signalDistance);
        for (int lamp : LAMPS) {
            boolean valid = flag(in), on = flag(in);
            in.getShort(); // remaining seconds not displayed
            if (valid && on) b.lampMask |= lamp;
        }
        // Simultaneously reported red and green through-lamps are ambiguous.
        if ((b.lampMask & (NavInfo.RED | NavInfo.GREEN)) == (NavInfo.RED | NavInfo.GREEN)) {
            b.lampMask &= ~(NavInfo.RED | NavInfo.GREEN);
        }
        b.lampKnown = b.lampMask != 0;
        flag(in); in.getShort(); // UI counter validity and seconds
        boolean junctionVisible = flag(in);
        int junction = in.getInt();
        if (junctionVisible && junction > 0) b.junctionM = junction;
        in.getInt(); // crossroad image code
        boolean routeIndicated = flag(in);
        int remainingM = in.getInt(), remainingSec = in.getInt();
        skip(in, 8); // moved and total distance
        int points = in.get() & 255;
        if (points > 0) skip(in, 16 + (points - 1) * 8); // absolute f64 pair, then f32 delta pairs
        boolean guidance = flag(in), offRoute = flag(in);
        boolean routePresent = flag(in);
        if (guidance && !offRoute && routeIndicated && routePresent) {
            b.remainingM = remainingM;
            b.remainingSec = remainingSec;
        }
        if (in.hasRemaining()) return false;
        b.suppressManeuver = online && (!guidance || offRoute);
        if (b.suppressManeuver) {
            b.turn = ""; b.turnM = b.laneM = b.junctionM = -1;
            b.guideCount = b.recommendedMask = 0;
        }
        if (offRoute) b.signalPresent = false;
        b.source = online ? NavInfo.COMMA : 0;
        NavInfo next = online ? b.build() : NavInfo.EMPTY;

        // Monotonic clocks have different origins. The lowest observed transit offset
        // lets us reject delayed queues without treating the device time as a local time.
        long sourceMs = published / 1000000L;
        long offset = now - sourceMs;
        if (!sameSession) {
            if (session != null && !session.isEmpty()) {
                retiredSessions[retireSlot] = session;
                retireSlot = (retireSlot + 1) % retiredSessions.length;
            }
            course.reset();
            clockOffset = offset;
        } else clockOffset = Math.min(clockOffset, offset);
        long receivedAt = now - (offset - clockOffset);
        boolean newState = !sameSession || gen > generation
                || (gen == 0 && connected && lastRaw != NavInfo.EMPTY && !next.same(lastRaw));
        session = id;
        allowClockReset = false;
        generation = sameSession && !online ? Math.max(generation, gen) : gen;
        publishNanos = published;
        connected = online;
        lastHeartbeat = receivedAt;
        if (!online) {
            lastChange = -1;
            observation = lastRaw = NavInfo.EMPTY;
            course.reset();
        } else if (newState) {
            lastRaw = next;
            if (fresh(receivedAt, now)) next = course.resolve(next, speedKph, receivedAt, FRESH_MS);
            else course.reset();
            suppressManeuver = next.suppressManeuver;
            lastChange = receivedAt;
            if (!next.same(observation)) observation = next;
        }
        return true;
    }

    private static void guidance(ByteBuffer in, NavInfo.Builder b) {
        boolean present = flag(in);
        int metres = in.getInt();
        in.getInt(); // estimated time
        int type = in.getInt();
        text(in, 1024); // next road; never substitute it for the current road
        String label = text(in, 2048);
        flag(in); skip(in, 16); // point-valid and point
        if (b == null || !present) return;
        switch (type) {
            case 11: label = "직진"; break;
            case 12: label = "좌회전"; break;
            case 13: label = "우회전"; break;
            case 14: label = "유턴"; break;
            default: break; // Use only explicit guidance text for other codes.
        }
        if (!label.trim().isEmpty()) {
            b.turn = label;
            b.turnM = distance(metres);
        }
    }

    /** The mask is a recommendation in left-to-right order; it never locates the ego vehicle. */
    private static boolean lane(ByteBuffer in, NavInfo.Builder b, boolean eligible, boolean current) {
        boolean present = flag(in);
        int count = in.getShort(), metres = in.getInt();
        boolean visible = flag(in);
        int values = in.getShort() & 65535;
        if (values > in.remaining() / 2) throw new BufferUnderflowException();
        int mask = 0;
        boolean valid = count >= 1 && count <= 16 && values == count;
        for (int i = 0; i < values; i++) {
            int v = in.getShort();
            if (v != 0 && v != 1) valid = false;
            if (v == 1 && i < 16) mask |= 1 << i;
        }
        int distance = distance(metres);
        if (!eligible || !present || !visible || !valid || mask == 0 || (!current && distance < 0)) return false;
        if (current || b.laneM < 0 || distance < b.laneM) {
            b.guideCount = count;
            b.recommendedMask = mask;
            b.laneM = distance;
        }
        return true;
    }

    private static int distance(int metres) { return metres > 0 && metres <= 100000 ? metres : -1; }

    private static void skipSpeed(ByteBuffer in) {
        flag(in); skip(in, 2); // road limit
        for (int i = 0; i < 2; i++) { flag(in); skip(in, 24); } // primary/secondary SDI
        flag(in); flag(in); skip(in, 22); flag(in); flag(in); // section controls and metrics
    }

    private static boolean flag(ByteBuffer buffer) {
        int value = buffer.get() & 255;
        if (value > 1) throw new BufferUnderflowException();
        return value != 0;
    }

    private static void skip(ByteBuffer in, int bytes) {
        if (bytes > in.remaining()) throw new BufferUnderflowException();
        ((Buffer)in).position(in.position() + bytes);
    }

    private static String text(ByteBuffer in, int limit) {
        int length = in.getShort() & 65535;
        if (length > limit || length > in.remaining()) throw new BufferUnderflowException();
        byte[] value = new byte[length];
        in.get(value);
        return new String(value, UTF8);
    }
}
