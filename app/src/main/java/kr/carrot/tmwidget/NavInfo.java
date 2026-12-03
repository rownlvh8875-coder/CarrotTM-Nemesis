package kr.carrot.tmwidget;

/** Read-only, validated navigation hints. Distances are metres along the approach. */
final class NavInfo {
    /** CARROTMAN: GRT's 5 Hz UDP 7706 packets as relayed by the comma in compact carrotMan (service 5). */
    static final int COMMA = 1, BRIDGE = 2, SIM = 3, CARROTMAN = 4;
    /** CarrotPilot's coarse turn classes (carrot_serv turn_type_mapping xTurnInfo); -1 unknown. */
    static final int TURN_NOTICE = 0, TURN_LEFT = 1, TURN_RIGHT = 2, TURN_EXIT_LEFT = 3, TURN_EXIT_RIGHT = 4,
            TURN_ROTARY = 5, TURN_TOLL = 6, TURN_UTURN = 7, TURN_ARRIVE = 8;
    static final int UNKNOWN_GUIDANCE = 0, ACTIVE_GUIDANCE = 1, INACTIVE_GUIDANCE = 2, OFF_ROUTE = 3;
    static final int RED = 1, GREEN = 2, LEFT = 4, RIGHT = 8, UTURN = 16;
    static final NavInfo EMPTY = new NavInfo(new Builder());

    final int source;
    // One WGS84 fix. Course in degrees clockwise from true north; unavailable values are NaN.
    final int positionSource;
    final double latitude, longitude;
    final float headingDeg;
    private final boolean stationary;
    private final boolean routeConflict;
    final boolean position, suppressManeuver;
    final int guidance;
    final boolean destinationApproach;
    final String destinationName;
    final String road, turn;
    final int turnClass;
    final String nearDirection, farDirection, nextTurn;
    final boolean turnPoint, sdiPresent, sdiControlTarget;
    final double turnLatitude, turnLongitude;
    final int routePointCount, roadLimitKph, sdiType, sdiM, sdiLimitKph, sectionLimitKph;
    final int turnM, junctionM, laneM, signalM;
    final int nextTurnM;
    final int remainingM, remainingSec;
    final int guideCount, recommendedMask;
    final int roadCount, egoLane;
    final boolean signalPresent, lampKnown;
    final int lampMask;

    private NavInfo(Builder b) {
        source = b.source;
        position = b.position && usableFix(b.latitude, b.longitude);
        positionSource = position ? (b.positionSource == 0 ? b.source : b.positionSource) : 0;
        stationary = position && b.stationary;
        latitude = position ? b.latitude : Double.NaN;
        longitude = position ? b.longitude : Double.NaN;
        headingDeg = position && b.headingDeg >= 0 && b.headingDeg < 360 ? b.headingDeg : Float.NaN;
        suppressManeuver = b.suppressManeuver;
        guidance = b.guidance;
        destinationApproach = !suppressManeuver && b.destinationApproach;
        routeConflict = b.routeConflict;
        road = clean(b.road);
        turn = clean(b.turn);
        turnClass = !turn.isEmpty() && b.turnClass >= TURN_NOTICE && b.turnClass <= TURN_ARRIVE ? b.turnClass : -1;
        turnM = distance(b.turnM);
        nearDirection = !suppressManeuver && !turn.isEmpty() ? clean(b.nearDirection) : "";
        farDirection = !suppressManeuver && !turn.isEmpty() ? clean(b.farDirection) : "";
        nextTurn = !suppressManeuver ? clean(b.nextTurn) : "";
        nextTurnM = nextTurn.isEmpty() ? -1 : distance(b.nextTurnM);
        turnPoint = !suppressManeuver && usableFix(b.turnLatitude, b.turnLongitude);
        turnLatitude = turnPoint ? b.turnLatitude : Double.NaN;
        turnLongitude = turnPoint ? b.turnLongitude : Double.NaN;
        routePointCount = !suppressManeuver && b.routePointCount >= 2 && b.routePointCount <= 255 ? b.routePointCount : 0;
        roadLimitKph = speedLimit(b.roadLimitKph);
        sdiM = b.sdiPresent && b.sdiM > 0 ? distance(b.sdiM) : -1;
        sdiLimitKph = b.sdiPresent ? speedLimit(b.sdiLimitKph) : -1;
        sdiPresent = sdiM >= 0 || sdiLimitKph >= 0;
        sectionLimitKph = speedLimit(b.sectionLimitKph);
        sdiControlTarget = sdiPresent && b.sdiControlTarget;
        sdiType = sdiPresent ? b.sdiType : -1;
        junctionM = distance(b.junctionM);
        remainingM = !suppressManeuver && b.remainingM > 0 && b.remainingM <= 2_000_000 ? b.remainingM : -1;
        remainingSec = !suppressManeuver && b.remainingSec > 0 && b.remainingSec <= 172_800 ? b.remainingSec : -1;
        boolean activeRoute = destinationApproach || !turn.isEmpty() || hasRouteSummary() || guidance == ACTIVE_GUIDANCE;
        destinationName = activeRoute && !suppressManeuver && !routeConflict
                && guidance != INACTIVE_GUIDANCE && guidance != OFF_ROUTE ? clean(b.destinationName) : "";
        guideCount = count(b.guideCount);
        recommendedMask = b.recommendedMask & ((1 << guideCount) - 1);
        laneM = guideCount > 0 ? distance(b.laneM) : -1;
        roadCount = count(b.roadCount);
        egoLane = b.egoLane >= 1 && b.egoLane <= roadCount ? b.egoLane : 0;
        signalPresent = b.signalPresent;
        signalM = signalPresent ? distance(b.signalM) : -1;
        int active = b.lampMask & (RED | GREEN | LEFT | RIGHT | UTURN);
        lampKnown = signalPresent && b.lampKnown && active != 0;
        lampMask = lampKnown ? active : 0;
    }

    static boolean usableFix(double lat, double lon) {
        // Both live writers use numeric zero when an individual coordinate is unavailable.
        return lat != 0 && lon != 0 && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    }

    private static boolean moving(float speedKph) { return speedKph >= 4 && speedKph <= 300; }

    NavInfo withoutPose() {
        if (!position) return this;
        Builder b = new Builder(this);
        b.position = false;
        b.road = "";
        return b.build();
    }

    NavInfo withoutHeading() {
        if (Float.isNaN(headingDeg)) return this;
        Builder b = new Builder(this);
        b.headingDeg = Float.NaN;
        return b.build();
    }

    private static int distance(int metres) { return metres >= 0 && metres <= 100000 ? metres : -1; }
    static int speedLimit(int kph) { return kph > 0 && kph < 200 ? kph : -1; }
    private static int count(int value) { return value > 0 && value <= 16 ? value : 0; }
    private static String clean(String text) {
        if (text == null || text.isEmpty()) return "";
        String shortText = text.length() <= 96 ? text : text.substring(0, 96);
        return shortText.replace('\n', ' ').replace('\r', ' ').trim();
    }

    boolean usableSceneryPose(boolean independentTunnelAnchor) {
        // Service 5 does not identify the provider of its potentially extrapolated xPos.
        return position && headingDeg >= 0 && headingDeg <= 360
                && (!independentTunnelAnchor || positionSource != CARROTMAN);
    }

    boolean hasRouteSummary() { return remainingM > 0 || remainingSec > 0; }

    boolean hasDisplay() {
        return !road.isEmpty() || !turn.isEmpty() || junctionM >= 0 || signalPresent
                || guideCount != 0 || roadCount != 0 || hasRouteSummary() || !nextTurn.isEmpty()
                || turnPoint || routePointCount != 0 || roadLimitKph > 0 || sdiPresent || sectionLimitKph > 0;
    }

    boolean same(NavInfo other) {
        return this == other || (other != null && source == other.source && position == other.position
                && stationary == other.stationary && positionSource == other.positionSource && Double.compare(latitude, other.latitude) == 0
                && Double.compare(longitude, other.longitude) == 0 && Float.compare(headingDeg, other.headingDeg) == 0
                && suppressManeuver == other.suppressManeuver && routeConflict == other.routeConflict
                && guidance == other.guidance && destinationApproach == other.destinationApproach
                && destinationName.equals(other.destinationName)
                && road.equals(other.road) && turn.equals(other.turn) && turnClass == other.turnClass && turnM == other.turnM
                && nearDirection.equals(other.nearDirection) && farDirection.equals(other.farDirection)
                && nextTurn.equals(other.nextTurn) && nextTurnM == other.nextTurnM
                && Double.compare(turnLatitude, other.turnLatitude) == 0 && Double.compare(turnLongitude, other.turnLongitude) == 0
                && routePointCount == other.routePointCount && roadLimitKph == other.roadLimitKph
                && sectionLimitKph == other.sectionLimitKph && sdiControlTarget == other.sdiControlTarget
                && sdiType == other.sdiType && sdiM == other.sdiM && sdiLimitKph == other.sdiLimitKph
                && remainingM == other.remainingM && remainingSec == other.remainingSec
                && junctionM == other.junctionM && laneM == other.laneM && signalM == other.signalM
                && guideCount == other.guideCount && recommendedMask == other.recommendedMask
                && roadCount == other.roadCount && egoLane == other.egoLane
                && signalPresent == other.signalPresent && lampMask == other.lampMask);
    }

    static NavInfo combine(NavInfo rich, NavInfo bridge) {
        if (rich.source == 0) return bridge;
        if (bridge.source == 0) return rich;
        // A connected heartbeat has no current observation. Keep the complete stock report
        // unless the compact source still carries an explicit route suppression.
        if (rich.guidance == UNKNOWN_GUIDANCE && !rich.suppressManeuver && !rich.routeConflict
                && !rich.position && !rich.hasDisplay()) return bridge;
        boolean richManeuverMissing = rich.turn.isEmpty() && !rich.turnPoint && rich.nextTurn.isEmpty();
        boolean mayMergeRoute = !rich.suppressManeuver && !rich.routeConflict;
        boolean useTurn = mayMergeRoute && richManeuverMissing && !bridge.turn.isEmpty();
        boolean matchingTurn = mayMergeRoute && !rich.turn.isEmpty() && !bridge.turn.isEmpty()
                && rich.turnM >= 0 && bridge.turnM >= 0 && Math.abs(rich.turnM - bridge.turnM) <= 40
                && maneuverLabel(rich.turn).equals(maneuverLabel(bridge.turn));
        boolean useDetails = (useTurn || matchingTurn)
                && (!bridge.nearDirection.isEmpty() || !bridge.farDirection.isEmpty() || !bridge.nextTurn.isEmpty());
        boolean useDestinationName = (matchingTurn || (mayMergeRoute && richManeuverMissing && !rich.hasRouteSummary()))
                && rich.destinationName.isEmpty() && !bridge.destinationName.isEmpty();
        boolean useTotals = mayMergeRoute && bridge.hasRouteSummary()
                && (matchingTurn || richManeuverMissing)
                && (rich.remainingM < 0 || rich.remainingSec < 0);
        boolean useRoad = rich.road.isEmpty() && !bridge.road.isEmpty() && bridge.position
                && (!rich.position || distanceMetres(rich.latitude, rich.longitude, bridge.latitude, bridge.longitude) <= 30);
        boolean useBridgeFix = bridge.position && (!rich.position
                || (!rich.stationary && Float.isNaN(rich.headingDeg) && !Float.isNaN(bridge.headingDeg)
                    && distanceMetres(rich.latitude, rich.longitude, bridge.latitude, bridge.longitude) <= 8));
        if (!useTurn && !useRoad && !useBridgeFix && !useDetails && !useTotals && !useDestinationName) return rich;
        NavInfo.Builder result = new NavInfo.Builder(rich);
        // Select the entire fix from one provider; a bearing observed elsewhere is unusable here.
        if (useBridgeFix) result.copyPose(bridge);
        if (useRoad) result.road = bridge.road;
        if (useTurn) {
            result.turn = bridge.turn;
            result.turnClass = bridge.turnClass;
            result.turnM = bridge.turnM;
            result.destinationApproach = bridge.destinationApproach;
            result.destinationName = bridge.destinationName;
        }
        if (useDestinationName) result.destinationName = bridge.destinationName;
        if (useDetails) {
            result.nearDirection = bridge.nearDirection;
            result.farDirection = bridge.farDirection;
            if (rich.nextTurn.isEmpty()) {
                result.nextTurn = bridge.nextTurn;
                result.nextTurnM = bridge.nextTurnM;
            }
        }
        if (useTotals) {
            if (result.remainingM < 0) result.remainingM = bridge.remainingM;
            if (result.remainingSec < 0) result.remainingSec = bridge.remainingSec;
        }
        return result.build();
    }

    /** CarrotPacket nTBTTurnType to CarrotPilot's xTurnInfo class, copied from carrot_serv.turn_type_mapping. */
    static int turnClass(int code) {
        switch (code) {
            case 12: case 16: return TURN_LEFT;
            case 13: case 19: return TURN_RIGHT;
            case 7: case 17: case 44: case 75: case 76: case 102: case 105: case 112: case 115: case 118:
                return TURN_EXIT_LEFT;
            case 6: case 43: case 73: case 74: case 101: case 104: case 111: case 114: case 117: case 123: case 124:
                return TURN_EXIT_RIGHT;
            case 131: case 132: case 133: case 134: case 135: case 136: case 137: case 138: case 139:
            case 140: case 141: case 142: return TURN_ROTARY;
            case 153: case 154: case 249: return TURN_TOLL;
            case 14: return TURN_UTURN;
            case 201: return TURN_ARRIVE;
            case 51: case 52: case 53: case 54: case 55: return TURN_NOTICE;
            default: return -1;
        }
    }

    /**
     * GRT writes its status file every two seconds and the app reads it every two seconds,
     * while the same GRT packet reaches the comma over UDP 7706 at 5 Hz. Refresh the status-file
     * guidance from the relay only when both describe the same maneuver class and the relayed
     * distance is the plausible newer one. Otherwise the status file stays authoritative.
     * Missing road-limit, alert and route-point fields can be filled from the relay.
     */
    static NavInfo relay(NavInfo bridge, NavInfo man) {
        if (man == null || man.source == 0) return bridge;
        if (bridge == null || bridge.source == 0) return man;
        if (bridge.suppressManeuver) return bridge;
        boolean sameTurn = !bridge.turn.isEmpty() && !man.turn.isEmpty() && bridge.turnClass >= 0
                && bridge.turnClass == man.turnClass && bridge.turnM >= 0 && man.turnM >= 0
                && man.turnM <= bridge.turnM + 15 && bridge.turnM - man.turnM <= Math.max(150, bridge.turnM / 3);
        boolean noTurns = bridge.turn.isEmpty() && man.turn.isEmpty();
        // The status file has no label for some GRT codes (e.g. 73, 74, 111) that carrot_serv classifies.
        boolean useTurn = bridge.turn.isEmpty() && !man.turn.isEmpty();
        boolean useDistance = sameTurn && man.turnM != bridge.turnM;
        boolean useTotals = (sameTurn || noTurns || useTurn) && (man.remainingM > 0 || man.remainingSec > 0)
                && (man.remainingM != bridge.remainingM || man.remainingSec != bridge.remainingSec);
        boolean useLimit = bridge.roadLimitKph < 0 && man.roadLimitKph > 0;
        boolean useSdi = !bridge.sdiPresent && man.sdiPresent;
        boolean useRoad = bridge.road.isEmpty() && !man.road.isEmpty() && bridge.position && man.position
                && distanceMetres(bridge.latitude, bridge.longitude, man.latitude, man.longitude) <= 30;
        boolean useRoute = bridge.routePointCount == 0 && man.routePointCount > 0;
        if (!useTurn && !useDistance && !useTotals && !useLimit && !useSdi && !useRoad && !useRoute) return bridge;
        Builder r = new Builder(bridge);
        if (useTurn) {
            r.turn = man.turn;
            r.turnClass = man.turnClass;
            r.turnM = man.turnM;
            r.destinationApproach = man.destinationApproach;
        }
        if (useDistance) r.turnM = man.turnM;
        if (useTotals) {
            if (man.remainingM > 0) r.remainingM = man.remainingM;
            if (man.remainingSec > 0) r.remainingSec = man.remainingSec;
        }
        if (useLimit) r.roadLimitKph = man.roadLimitKph;
        if (useSdi) {
            r.sdiPresent = true;
            r.sdiControlTarget = man.sdiControlTarget;
            r.sdiType = man.sdiType;
            r.sdiM = man.sdiM;
            r.sdiLimitKph = man.sdiLimitKph;
        }
        if (useRoad) r.road = man.road;
        if (useRoute) r.routePointCount = man.routePointCount;
        return r.build();
    }

    static String maneuverLabel(String turn) {
        int separator = turn.indexOf(" · ");
        return separator >= 0 ? turn.substring(0, separator) : turn;
    }

    static final class Builder {
        int source, guideCount, recommendedMask, roadCount, egoLane, lampMask;
        boolean position, signalPresent, lampKnown, suppressManeuver, routeConflict;
        int guidance;
        boolean destinationApproach;
        String destinationName = "";
        int positionSource;
        private boolean stationary;
        double latitude = Double.NaN, longitude = Double.NaN;
        float headingDeg = Float.NaN;
        String road = "", turn = "";
        int turnClass = -1;
        String nearDirection = "", farDirection = "", nextTurn = "";
        int turnM = -1, junctionM = -1, laneM = -1, signalM = -1;
        int nextTurnM = -1;
        double turnLatitude = Double.NaN, turnLongitude = Double.NaN;
        int routePointCount, roadLimitKph = -1, sdiType = -1, sdiM = -1, sdiLimitKph = -1, sectionLimitKph = -1;
        boolean sdiPresent, sdiControlTarget;
        int remainingM = -1, remainingSec = -1;

        Builder() {}
        Builder(NavInfo nav) {
            source = nav.source;
            copyPose(nav);
            suppressManeuver = nav.suppressManeuver;
            guidance = nav.guidance;
            destinationApproach = nav.destinationApproach;
            destinationName = nav.destinationName;
            routeConflict = nav.routeConflict;
            road = nav.road;
            turn = nav.turn;
            turnClass = nav.turnClass;
            turnM = nav.turnM;
            nearDirection = nav.nearDirection;
            farDirection = nav.farDirection;
            nextTurn = nav.nextTurn;
            nextTurnM = nav.nextTurnM;
            turnLatitude = nav.turnLatitude;
            turnLongitude = nav.turnLongitude;
            routePointCount = nav.routePointCount;
            roadLimitKph = nav.roadLimitKph;
            sectionLimitKph = nav.sectionLimitKph;
            sdiControlTarget = nav.sdiControlTarget;
            sdiPresent = nav.sdiPresent;
            sdiType = nav.sdiType;
            sdiM = nav.sdiM;
            sdiLimitKph = nav.sdiLimitKph;
            junctionM = nav.junctionM;
            remainingM = nav.remainingM;
            remainingSec = nav.remainingSec;
            laneM = nav.laneM;
            signalM = nav.signalM;
            guideCount = nav.guideCount;
            recommendedMask = nav.recommendedMask;
            roadCount = nav.roadCount;
            egoLane = nav.egoLane;
            signalPresent = nav.signalPresent;
            lampKnown = nav.lampKnown;
            lampMask = nav.lampMask;
        }
        void copyPose(NavInfo nav) {
            position = nav.position;
            positionSource = nav.positionSource;
            stationary = nav.stationary;
            latitude = nav.latitude;
            longitude = nav.longitude;
            headingDeg = nav.headingDeg;
        }

        void setPose(double lat, double lon, float course, float speedKph) {
            position = usableFix(lat, lon);
            positionSource = source;
            stationary = speedKph >= 0 && speedKph < 4;
            latitude = lat;
            longitude = lon;
            // Neither compact carrotNavi nor GRT lastPacket carries a bearing-valid bit;
            // both can encode a missing bearing as zero. Geographic north needs motion evidence.
            headingDeg = position && moving(speedKph) && course > 0 && course < 360 ? course : Float.NaN;
        }

        NavInfo build() { return new NavInfo(this); }
    }

    private static double eastMetres(double lat, double lon, double otherLat, double otherLon) {
        double delta = otherLon - lon;
        delta -= 360 * Math.rint(delta / 360);
        return delta * 111320 * Math.cos(Math.toRadians((lat + otherLat) * .5));
    }

    private static double distanceMetres(double lat, double lon, double otherLat, double otherLon) {
        return Math.hypot(eastMetres(lat, lon, otherLat, otherLon), (otherLat-lat)*111320);
    }

    /** Session-local movement evidence. Never persisted, shared across providers or extrapolated. */
    static final class Course {
        private long lastAt = -1, anchorAt = -1, courseAt;
        long headingUntil;
        private double anchorLat, anchorLon, measuredLat, measuredLon;
        private float measured = Float.NaN;
        private float bridgeReport = Float.NaN, opposingTrack = Float.NaN;
        private long opposingAt;
        private boolean bridgeConflict;

        void reset() {
            lastAt = anchorAt = -1;
            headingUntil = -1;
            measured = Float.NaN;
            bridgeReport = opposingTrack = Float.NaN;
            bridgeConflict = false;
            anchorLat = anchorLon = measuredLat = measuredLon = Double.NaN;
        }

        NavInfo resolve(NavInfo fix, float speedKph, long at, long maxGap) {
            headingUntil = -1;
            if (!fix.position || !(speedKph >= 0 && speedKph <= 300)) {
                reset();
                return fix;
            }
            if (at < lastAt || at-lastAt > maxGap) reset();
            long previous = lastAt;
            lastAt = at;
            if (!moving(speedKph)) {
                anchorAt = -1;
                opposingTrack = Float.NaN;
                if (Float.isNaN(measured)) return fix;
                // A brief stop at the lights should keep the last known orientation. Never renew
                // its clock from stopped fixes or apply it after more than four metres of drift.
                if (at-courseAt > 8000 || distanceMetres(measuredLat, measuredLon, fix.latitude, fix.longitude) > 4) {
                    measured = Float.NaN;
                    return fix;
                }
                headingUntil = courseAt + 8000;
                return withHeading(fix, measured);
            }
            float inferred = Float.NaN;
            if (anchorAt < 0 || at-anchorAt > 5000) {
                anchor(fix, at);
            } else if (at > previous && at > anchorAt) {
                double seconds = (at - anchorAt) / 1000.0;
                double east = eastMetres(anchorLat, anchorLon, fix.latitude, fix.longitude);
                double north = (fix.latitude - anchorLat) * 111320;
                double distance = Math.hypot(east, north);
                double expected = speedKph / 3.6 * seconds;
                if (distance > expected * 2 + 6) {
                    measured = Float.NaN;
                    opposingTrack = Float.NaN;
                    anchor(fix, at);
                } else if (seconds >= .4 && distance >= Math.max(12, expected * .35)) {
                    inferred = (float)((Math.toDegrees(Math.atan2(east, north)) + 360) % 360);
                    if (inferred >= 360) inferred = 0;
                    anchor(fix, at);
                }
            }
            if (fix.positionSource == BRIDGE && conflictsWithBridge(fix.headingDeg, inferred, at)) {
                measured = Float.NaN;
                return fix.withoutHeading();
            }
            if (!Float.isNaN(fix.headingDeg)) {
                remember(fix, at, fix.headingDeg);
                headingUntil = at + maxGap;
                return fix;
            }
            if (!Float.isNaN(inferred)) remember(fix, at, inferred);
            if (Float.isNaN(measured) || at-courseAt >= maxGap) return fix;
            headingUntil = courseAt + maxGap;
            return withHeading(fix, measured);
        }

        // GRT can republish the last nonzero compass value when fresh fixes lack bearing.
        // Two distinct, agreeing movement segments must contradict that unchanged value.
        // Reversing can look identical, so hide orientation while they disagree.
        private boolean conflictsWithBridge(float report, float track, long at) {
            if (Float.isNaN(report) || report != bridgeReport) {
                bridgeReport = report;
                opposingTrack = Float.NaN;
                bridgeConflict = false;
            }
            if (Float.isNaN(report) || Float.isNaN(track)) return bridgeConflict;
            float difference = angleBetween(report, track);
            if (difference >= 60) {
                if (at-opposingAt <= 6000 && angleBetween(opposingTrack, track) <= 25) bridgeConflict = true;
                opposingTrack = track;
                opposingAt = at;
            } else {
                opposingTrack = Float.NaN;
                if (difference <= 30) bridgeConflict = false;
            }
            return bridgeConflict;
        }

        private static float angleBetween(float a, float b) {
            float d = Math.abs(a-b);
            return Math.min(d, 360-d);
        }

        private void remember(NavInfo fix, long at, float heading) {
            courseAt = at;
            measured = heading;
            measuredLat = fix.latitude;
            measuredLon = fix.longitude;
        }

        private static NavInfo withHeading(NavInfo fix, float heading) {
            Builder b = new Builder(fix);
            b.headingDeg = heading;
            return b.build();
        }

        private void anchor(NavInfo fix, long at) {
            anchorLat = fix.latitude;
            anchorLon = fix.longitude;
            anchorAt = at;
        }
    }
}
