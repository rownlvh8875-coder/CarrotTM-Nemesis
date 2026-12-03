package kr.carrot.tmwidget;

import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.charset.Charset;

/**
 * Compact carrotMan (service 5) as published by CarrotPilot's realtime/compact_state.py.
 * GRT sends the stock navigation packet to the comma over UDP 7706 (5 Hz); carrot_serv relays it
 * here. The separate carrotNavi service (TCP 7714) stays empty in a GRT-only setup.
 *
 * Field order: activeCarrot i32, nRoadLimitSpeed i32, xSpdType i32, xSpdLimit i32, xSpdDist i32,
 * xSpdCountDown i32, xTurnInfo i32, xDistToTurn i32, xTurnCountDown i32, atcType text,
 * szPosRoadName text, szTBTMainText text, desiredSpeed i32, xPosLat f32, xPosLon f32, xPosAngle f32,
 * xPosSpeed f32, trafficState i32, nGoPosDist i32, nGoPosTime i32, szSdiDescr text, naviPaths text, ...
 * Older builds send only the first two fields; a short record yields the road limit only.
 */
final class CarrotManNav {
    private static final Charset UTF8 = Charset.forName("UTF-8");
    static final long FRESH_MS = 1500;
    private NavInfo latest = NavInfo.EMPTY;
    private long receivedAt = -1;
    int roadLimit = -1;

    void clear() {
        latest = NavInfo.EMPTY;
        receivedAt = -1;
        roadLimit = -1;
    }

    NavInfo get(long now) {
        return receivedAt >= 0 && now >= receivedAt && now - receivedAt < FRESH_MS ? latest : NavInfo.EMPTY;
    }

    /** Reads one record body positioned after the 8-byte frame header. Returns the road limit. */
    int read(ByteBuffer in, long now) {
        return read(in, now, -1);
    }

    int read(ByteBuffer in, long now, int recordedCount) {
        in.getInt(); // activeCarrot
        int limit = in.getInt();
        limit = limit > 0 && limit < 200 ? limit : -1;
        NavInfo next = NavInfo.EMPTY;
        if (recordedCount >= 0) {
            next = decode(in, limit, recordedCount);
        } else if (in.hasRemaining()) {
            try {
                next = decode(in, limit, -1);
            } catch (BufferUnderflowException | IllegalArgumentException truncated) {
                next = NavInfo.EMPTY;
            }
        }
        roadLimit = limit;
        if (!next.same(latest)) latest = next;
        receivedAt = now;
        return roadLimit;
    }

    private static NavInfo decode(ByteBuffer in, int roadLimit, int recordedCount) {
        int sdiType = in.getInt(), sdiLimit = in.getInt(), sdiDist = in.getInt();
        in.getInt(); // xSpdCountDown
        int turnInfo = in.getInt(), turnDist = in.getInt();
        in.getInt(); // xTurnCountDown
        String atc = text(in, 256);
        String road = text(in, 1024);
        String location = text(in, 1024);
        in.getInt(); // desiredSpeed
        float lat = in.getFloat(), lon = in.getFloat(), angle = in.getFloat(), speedKph = in.getFloat();
        in.getInt(); // trafficState: camera traffic-light detection, not navigation
        int remainingM = in.getInt(), remainingSec = in.getInt();
        String description = text(in, 1024);
        String paths = text(in, 65535);
        if (recordedCount >= 0) {
            if (!atc.isEmpty() || !road.isEmpty() || !location.isEmpty() || lat != 0 || lon != 0 || angle != 0
                    || !description.isEmpty() || !paths.isEmpty() || !text(in, 65535).isEmpty()
                    || in.remaining() != 18) throw new BufferUnderflowException();
            int tail = in.position();
            // Known vehicleNavi tail: four booleans interleaved with speed/side/distance fields.
            if (((in.get(tail) | in.get(tail + 5) | in.get(tail + 6) | in.get(tail + 11)) & 255) > 1)
                throw new BufferUnderflowException();
        }
        int routePoints = recordedCount >= 0 ? recordedCount : points(paths);

        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.CARROTMAN;
        b.setPose(lat, lon, angle, speedKph);
        b.roadLimitKph = roadLimit;
        String maneuver = maneuver(turnInfo);
        if (!maneuver.isEmpty()) {
            b.turn = maneuver;
            b.turnClass = turnInfo;
            b.destinationApproach = turnInfo == NavInfo.TURN_ARRIVE;
            if (!b.destinationApproach && !location.trim().isEmpty() && !location.trim().equals(maneuver)) {
                b.turn += " · " + location.trim();
            }
            // carrot_serv only refreshes xDistToTurn while xTurnInfo > 0; otherwise it is stale.
            if (turnInfo > 0) b.turnM = turnDist > 0 && turnDist <= 100_000 ? turnDist : -1;
        }
        String cleanRoad = road.trim();
        if (b.position && !cleanRoad.isEmpty() && !cleanRoad.equals(location.trim())) b.road = cleanRoad;
        if (sdiType >= 0 && (sdiDist > 0 || sdiLimit > 0) && knownSdi(sdiType)) {
            b.sdiPresent = true;
            // xSpdLimit is a control target adjusted by AutoNaviSpeedSafetyFactor.
            b.sdiControlTarget = true;
            b.sdiType = sdiType;
            b.sdiM = sdiDist;
            b.sdiLimitKph = sdiLimit;
        }
        b.remainingM = remainingM;
        b.remainingSec = remainingSec;
        b.routePointCount = routePoints;
        NavInfo nav = b.build();
        return nav.hasDisplay() || nav.position ? nav : NavInfo.EMPTY;
    }

    /** Labels shared with BridgeAddress so the merged card reads the same for both providers. */
    static String maneuver(int turnInfo) {
        switch (turnInfo) {
            case NavInfo.TURN_NOTICE: return "도로 안내";
            case NavInfo.TURN_LEFT: return "좌회전";
            case NavInfo.TURN_RIGHT: return "우회전";
            case NavInfo.TURN_EXIT_LEFT: return "좌측 분기";
            case NavInfo.TURN_EXIT_RIGHT: return "우측 분기";
            case NavInfo.TURN_ROTARY: return "회전교차로";
            case NavInfo.TURN_TOLL: return "톨게이트";
            case NavInfo.TURN_UTURN: return "유턴";
            case NavInfo.TURN_ARRIVE: return "목적지 접근";
            default: return "";
        }
    }

    // naviPaths is "x,y,d;x,y,d;..." (carrot_serv); only the count is used for diagnostics.
    static int points(String paths) {
        int count = 0, start = 0, component = 0;
        for (int i = 0; i <= paths.length(); i++) {
            char ch = i == paths.length() ? ';' : paths.charAt(i);
            if (ch != ',' && ch != ';') continue;
            if ((ch == ';') != (component == 2) || !finitePathNumber(paths, start, i)) return 0;
            if (ch == ';') { count++; component = 0; }
            else component++;
            start = i + 1;
        }
        return count >= 2 ? Math.min(count, 255) : 0;
    }

    private static boolean finitePathNumber(String paths, int start, int end) {
        boolean digit = false, decimalPoint = false, exponent = false;
        for (int i = start; i < end; i++) {
            char ch = paths.charAt(i);
            if (ch >= '0' && ch <= '9') digit = true;
            else if (ch == '.' && !decimalPoint) decimalPoint = true;
            else if (ch == 'e' || ch == 'E') exponent = true;
            else if (ch == '+' || ch == '-') {
                if (i != start && paths.charAt(i-1) != 'e' && paths.charAt(i-1) != 'E') return false;
            } else return false;
        }
        if (!digit) return false;
        // carrot_serv writes fixed-point decimals. Up to 308 digits without an exponent are
        // always finite, so ordinary live samples need no substrings or floating-point conversion.
        if (!exponent && end - start <= 308) return true;
        try {
            return !Double.isInfinite(Double.parseDouble(paths.substring(start, end)));
        } catch (NumberFormatException invalid) { return false; }
    }

    private static boolean knownSdi(int type) {
        // Same accepted set as CompactNavigation; CarrotPilot adds 100 police / 101 Waze.
        switch (type) {
            case 0: case 1: case 2: case 3: case 4: case 7: case 8: case 9:
            case 15: case 20: case 21: case 22: case 66: case 75: case 76: case 100: case 101: return true;
            default: return false;
        }
    }

    private static String text(ByteBuffer in, int limit) {
        int length = in.getShort() & 65535;
        if (length > limit || length > in.remaining()) throw new BufferUnderflowException();
        byte[] value = new byte[length];
        in.get(value);
        return new String(value, UTF8);
    }
}
