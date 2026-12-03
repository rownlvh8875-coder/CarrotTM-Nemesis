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

    static final int MAX_ROUTE_POINTS = 64; // pinned sender's ROUTE_POLYLINE_LIMIT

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

    boolean read(ByteBuffer in, long now, int recordedCount) {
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
        if (recordedCount >= 0 && (lat != 0 || lon != 0 || heading != 0 || !road.isEmpty())) return false;
        if (vehicle) {
            b.setPose(lat, lon, heading, speedKph);
            b.road = road;
        }

        guidance(in, b, true, recordedCount >= 0);
        guidance(in, b, false, recordedCount >= 0);
        boolean currentLane = lane(in, b, true, true);
        int ahead = in.get() & 255;
        for (int i = 0; i < ahead; i++) lane(in, b, !currentLane, false);
        speed(in, b);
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
        int count = in.get() & 255;
        if (recordedCount >= 0 && count != 0) return false;
        int points = recordedCount >= 0 ? recordedCount : routePoints(in, count);
        boolean guidance = flag(in), offRoute = flag(in);
        boolean routePresent = flag(in);
        b.routeConflict = routeIndicated != routePresent;
        if (guidance && !offRoute && routeIndicated && routePresent) {
            b.remainingM = remainingM;
            b.remainingSec = remainingSec;
            b.routePointCount = points;
        } else {
            b.turnLatitude = b.turnLongitude = Double.NaN;
            b.nextTurn = "";
        }
        if (in.hasRemaining()) return false;
        b.guidance = offRoute ? NavInfo.OFF_ROUTE : guidance ? NavInfo.ACTIVE_GUIDANCE : NavInfo.INACTIVE_GUIDANCE;
        b.suppressManeuver = online && (!guidance || offRoute);
        if (b.suppressManeuver) {
            b.turn = ""; b.turnM = b.laneM = b.junctionM = -1;
            b.guideCount = b.recommendedMask = 0;
        }
        if (offRoute) {
            b.signalPresent = false;
            b.sdiPresent = false;
            b.sectionLimitKph = -1;
        }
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
        // After reconnect the first same-generation packet is only a comparison baseline.
        // A later changed payload can then prove a new observation on generation-zero senders.
        lastRaw = next;
        if (!online) {
            lastChange = -1;
            observation = NavInfo.EMPTY;
            course.reset();
        } else if (newState) {
            if (fresh(receivedAt, now)) next = course.resolve(next, speedKph, receivedAt, FRESH_MS);
            else course.reset();
            suppressManeuver = next.suppressManeuver;
            lastChange = receivedAt;
            if (!next.same(observation)) observation = next;
        }
        return true;
    }

    private static void guidance(ByteBuffer in, NavInfo.Builder b, boolean current, boolean redacted) {
        boolean present = flag(in);
        int metres = in.getInt();
        in.getInt(); // estimated time
        int type = in.getInt();
        String road = text(in, 1024); // next road; never substitute it for the current road
        String label = text(in, 2048);
        boolean pointValid = flag(in);
        double latitude = in.getDouble(), longitude = in.getDouble();
        if (redacted && (!road.isEmpty() || !label.isEmpty() || latitude != 0 || longitude != 0))
            throw new BufferUnderflowException();
        if (!present) return;
        if (current && pointValid && NavInfo.usableFix(latitude, longitude)) {
            b.turnLatitude = latitude;
            b.turnLongitude = longitude;
        }
        switch (type) {
            case 11: label = "직진"; break;
            case 12: label = "좌회전"; break;
            case 13: label = "우회전"; break;
            case 14: label = "유턴"; break;
            // Additional direction codes from CarrotPilot's nav_type_mapping / tmap_catalog.
            case 16: label = "급좌회전"; break;
            case 19: label = "급우회전"; break;
            case 1000: label = "완만한 좌회전"; break;
            case 1001: label = "완만한 우회전"; break;
            case 7: case 17: case 44: case 75: case 76: case 118: case 1002:
                label = "좌측 분기"; break;
            case 6: case 43: case 73: case 74: case 117: case 123: case 124: case 1003:
                label = "우측 분기"; break;
            case 102: case 105: case 112: case 115: case 1006:
                label = "왼쪽 연결로"; break;
            case 101: case 104: case 111: case 114: case 1007:
                label = "오른쪽 연결로"; break;
            case 201: label = "목적지 접근"; break;
            default: break; // Use only explicit guidance text for other codes.
        }
        if (label.trim().isEmpty()) return;
        if (current) {
            b.turn = label;
            b.turnM = distance(metres);
            b.destinationApproach = type == 201;
        } else {
            // CarrotPilot.test_carrot_navi_serv adds this distance to the current turn's
            // distance for ego-relative placement. Here the HUD labels the original interval.
            b.nextTurn = label;
            b.nextTurnM = distance(metres);
        }
    }

    static int routePoints(ByteBuffer in, int count) {
        if (count == 0) return 0;
        double latitude = in.getDouble(), longitude = in.getDouble();
        boolean valid = NavInfo.usableFix(latitude, longitude), distinct = false;
        for (int i=1; i<count; i++) {
            // CarrotVisionCompact.readCoordList uses offsets in degrees from the FIRST point.
            double lat = latitude + in.getFloat(), lon = longitude + in.getFloat();
            valid &= NavInfo.usableFix(lat, lon);
            distinct |= lat != latitude || lon != longitude;
        }
        return valid && distinct ? count : 0;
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

    private static void speed(ByteBuffer in, NavInfo.Builder b) {
        boolean limitValid = flag(in);
        int roadLimit = in.getShort();
        if (limitValid) b.roadLimitKph = NavInfo.speedLimit(roadLimit);
        for (int i=0; i<2; i++) {
            boolean present = flag(in);
            int type = in.getInt(), metres = distance(in.getInt()), limit = NavInfo.speedLimit(in.getShort());
            skip(in, 14); // section type, block type, block speed and block distance
            // Select one complete report, with primary priority. A generic safety alert
            // may be a school zone or speed bump; no camera or sign type is inferred.
            if (!b.sdiPresent && present && knownSdi(type) && (metres > 0 || limit > 0)) {
                b.sdiPresent = true;
                b.sdiType = type;
                b.sdiM = metres;
                b.sdiLimitKph = limit;
            }
        }
        boolean present = flag(in), active = flag(in);
        int sectionLimit = in.getShort();
        skip(in, 20); // average, overall average, distance, time and progress
        boolean suspended = flag(in), offRoute = flag(in);
        if (present && active && !suspended && !offRoute) b.sectionLimitKph = sectionLimit;
    }

    private static boolean knownSdi(int type) {
        // CarrotBridgeMain.describeSdiType and CarrotPilot's published tmap_catalog.
        switch (type) {
            case 0: case 1: case 2: case 3: case 4: case 7: case 8: case 9:
            case 15: case 20: case 21: case 22: case 66: case 75: case 76: case 100: case 101: return true;
            default: return false;
        }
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
