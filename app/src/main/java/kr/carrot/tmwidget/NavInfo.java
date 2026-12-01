package kr.carrot.tmwidget;

/** Read-only, validated navigation hints. Distances are metres along the approach. */
final class NavInfo {
    static final int COMMA = 1, BRIDGE = 2, SIM = 3;
    static final int RED = 1, GREEN = 2, LEFT = 4, RIGHT = 8, UTURN = 16;
    static final NavInfo EMPTY = new NavInfo(new Builder());

    final int source;
    final boolean position, suppressManeuver;
    final String road, turn;
    final int turnM, junctionM, laneM, signalM;
    final int guideCount, recommendedMask;
    final int roadCount, egoLane;
    final boolean signalPresent, lampKnown;
    final int lampMask;

    private NavInfo(Builder b) {
        source = b.source;
        position = b.position;
        suppressManeuver = b.suppressManeuver;
        road = clean(b.road);
        turn = clean(b.turn);
        turnM = distance(b.turnM);
        junctionM = distance(b.junctionM);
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

    private static int distance(int metres) { return metres >= 0 && metres <= 100000 ? metres : -1; }
    private static int count(int value) { return value > 0 && value <= 16 ? value : 0; }
    private static String clean(String text) {
        if (text == null || text.isEmpty()) return "";
        String shortText = text.length() <= 96 ? text : text.substring(0, 96);
        return shortText.replace('\n', ' ').replace('\r', ' ').trim();
    }

    boolean hasDisplay() {
        return !road.isEmpty() || !turn.isEmpty() || junctionM >= 0 || signalPresent
                || guideCount != 0 || roadCount != 0;
    }

    boolean same(NavInfo other) {
        return this == other || (other != null && source == other.source && position == other.position
                && suppressManeuver == other.suppressManeuver && road.equals(other.road) && turn.equals(other.turn) && turnM == other.turnM
                && junctionM == other.junctionM && laneM == other.laneM && signalM == other.signalM
                && guideCount == other.guideCount && recommendedMask == other.recommendedMask
                && roadCount == other.roadCount && egoLane == other.egoLane
                && signalPresent == other.signalPresent && lampMask == other.lampMask);
    }

    static NavInfo combine(NavInfo rich, NavInfo bridge) {
        if (rich.source == 0) return bridge;
        if (bridge.source == 0) return rich;
        boolean useTurn = !rich.suppressManeuver && rich.turn.isEmpty() && !bridge.turn.isEmpty();
        boolean useRoad = rich.road.isEmpty() && !bridge.road.isEmpty();
        if (!useTurn && !useRoad && (rich.position || !bridge.position)) return rich;
        NavInfo.Builder result = new NavInfo.Builder(rich);
        result.position |= bridge.position;
        if (useRoad) result.road = bridge.road;
        if (useTurn) {
            result.turn = bridge.turn;
            result.turnM = bridge.turnM;
        }
        return result.build();
    }

    static final class Builder {
        int source, guideCount, recommendedMask, roadCount, egoLane, lampMask;
        boolean position, signalPresent, lampKnown, suppressManeuver;
        String road = "", turn = "";
        int turnM = -1, junctionM = -1, laneM = -1, signalM = -1;

        Builder() {}
        Builder(NavInfo nav) {
            source = nav.source;
            position = nav.position;
            suppressManeuver = nav.suppressManeuver;
            road = nav.road;
            turn = nav.turn;
            turnM = nav.turnM;
            junctionM = nav.junctionM;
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
        NavInfo build() { return new NavInfo(this); }
    }
}
