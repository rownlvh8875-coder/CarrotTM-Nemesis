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
        in.getInt(); // activeCarrot
        int limit = in.getInt();
        roadLimit = limit > 0 && limit < 200 ? limit : -1;
        NavInfo next = NavInfo.EMPTY;
        if (in.remaining() > 0) {
            try {
                next = decode(in, roadLimit);
            } catch (BufferUnderflowException | IllegalArgumentException truncated) {
                next = NavInfo.EMPTY;
            }
        }
        if (!next.same(latest)) latest = next;
        receivedAt = now;
        return roadLimit;
    }

    private static NavInfo decode(ByteBuffer in, int roadLimit) {
        int sdiType = in.getInt(), sdiLimit = in.getInt(), sdiDist = in.getInt();
        in.getInt(); // xSpdCountDown
        int turnInfo = in.getInt(), turnDist = in.getInt();
        in.getInt(); // xTurnCountDown
        text(in, 256); // atcType
        String road = text(in, 1024);
        String location = text(in, 1024);
        in.getInt(); // desiredSpeed
        float lat = in.getFloat(), lon = in.getFloat(), angle = in.getFloat(), speedKph = in.getFloat();
        in.getInt(); // trafficState: camera traffic-light detection, not navigation
        int remainingM = in.getInt(), remainingSec = in.getInt();
        text(in, 1024); // szSdiDescr
        int routePoints = points(text(in, 65535));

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
    private static int points(String paths) {
        if (paths.isEmpty()) return 0;
        int count = 1;
        for (int i = 0; i < paths.length(); i++) if (paths.charAt(i) == ';') count++;
        return Math.min(255, count);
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
