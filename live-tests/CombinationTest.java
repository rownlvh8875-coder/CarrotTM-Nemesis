package kr.carrot.tmwidget;

public final class CombinationTest {
    private static void check(boolean ok, String reason) {
        if (!ok) throw new AssertionError(reason);
    }

    public static void main(String[] args) {
        NavInfo.Builder local = new NavInfo.Builder();
        local.source = NavInfo.BRIDGE;
        local.turn = "우회전";
        local.turnM = 120;
        local.position = true;
        local.road = "중앙로";
        NavInfo bridge = local.build();
        NavInfo.Builder receiver = new NavInfo.Builder();
        receiver.source = NavInfo.COMMA;
        receiver.signalPresent = true;
        receiver.signalM = 40;
        NavInfo merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turnM == 120 && merged.road.equals("중앙로") && merged.position,
                "stock fallback should supply a complete maneuver and valid position");
        check(merged.signalPresent && !merged.lampKnown && merged.lampMask == 0, "signal color unknown");
        receiver.turn = "좌회전";
        receiver.turnM = -1;
        merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turn.equals("좌회전") && merged.turnM == -1, "sources cannot splice conflicting turns/distances");
        receiver.turn = "";
        receiver.suppressManeuver = true;
        merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turn.isEmpty() && merged.turnM == -1 && merged.position, "explicit guidance cancellation");
        check(NavInfo.combine(NavInfo.EMPTY, bridge) == bridge, "unavailable optional source");
        check(NavInfo.combine(NavInfo.EMPTY, NavInfo.EMPTY) == NavInfo.EMPTY, "both sources expired");
        System.out.println("PASS navigation merge, unavailable transport, cancellation and uncertain lights");
    }
}
