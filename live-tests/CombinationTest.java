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
        local.setPose(35.2, 127.3, 95, 40);
        local.road = "중앙로";
        NavInfo bridge = local.build();
        NavInfo.Builder receiver = new NavInfo.Builder();
        receiver.source = NavInfo.COMMA;
        receiver.signalPresent = true;
        receiver.signalM = 40;
        NavInfo merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turnM == 120 && merged.road.equals("중앙로") && merged.position,
                "stock fallback should supply a complete maneuver and valid position");
        check(merged.positionSource == NavInfo.BRIDGE && merged.latitude == 35.2 && merged.longitude == 127.3
                && merged.headingDeg == 95, "fallback retains whole bridge measurement and its source");
        check(merged.signalPresent && !merged.lampKnown && merged.lampMask == 0, "signal color unknown");
        receiver.turn = "좌회전";
        receiver.turnM = -1;
        merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turn.equals("좌회전") && merged.turnM == -1, "sources cannot splice conflicting turns/distances");
        receiver.turn = "";
        receiver.suppressManeuver = true;
        merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.turn.isEmpty() && merged.turnM == -1 && merged.position, "explicit guidance cancellation");
        receiver.setPose(37.56, 126.97, 0, 40);
        merged = NavInfo.combine(receiver.build(), bridge);
        check(merged.positionSource == NavInfo.COMMA && merged.latitude == 37.56 && merged.longitude == 126.97
                && Float.isNaN(merged.headingDeg), "no heading borrowed from a conflicting bridge pose");
        receiver.setPose(35.20002, 127.30001, 0, 40);
        merged=NavInfo.combine(receiver.build(), bridge);
        check(merged.positionSource==NavInfo.BRIDGE && merged.latitude==bridge.latitude
                && merged.longitude==bridge.longitude && merged.headingDeg==95, "entire consistent nearby bridge fix used");
        receiver.setPose(35.20002, 127.30001, 0, 0);
        merged=NavInfo.combine(receiver.build(), bridge);
        check(merged.positionSource==NavInfo.COMMA && Float.isNaN(merged.headingDeg), "stationary rich fix prevails");
        NavInfo.Course course=new NavInfo.Course();
        check(Float.isNaN(course.resolve(receiver.build(),0,100,1500).headingDeg), "parked startup has no direction");
        receiver.setPose(35.2, 127.3, 89, 42);
        course.resolve(receiver.build(),42,1000,1500);
        receiver.setPose(35.2, 127.3, 0, 0);
        for (int t=2; t<=9; t++) check(course.resolve(receiver.build(),0,t*1000L,1500).headingDeg==89,
                "brief stop with continuing fresh fixes, no clock renewal");
        check(Float.isNaN(course.resolve(receiver.build(),0,10000,1500).headingDeg), "longer stop clears direction");
        receiver.setPose(Double.NaN, 126.97, 90, 40);
        check(NavInfo.combine(receiver.build(), bridge).positionSource == NavInfo.BRIDGE,
                "one missing rich coordinate selects complete fallback");
        check(NavInfo.combine(NavInfo.EMPTY, bridge) == bridge, "unavailable optional source");
        check(NavInfo.combine(NavInfo.EMPTY, NavInfo.EMPTY) == NavInfo.EMPTY, "both sources expired");
        receiver=new NavInfo.Builder();
        receiver.source=NavInfo.COMMA;
        receiver.turn="우회전";
        receiver.turnM=119;
        receiver.turnLatitude=35.202;
        receiver.turnLongitude=127.302;
        receiver.nextTurn="직진";
        receiver.routePointCount=12;
        local.nearDirection="시청 방면";
        local.nextTurn="유턴";
        local.nextTurnM=80;
        merged=NavInfo.combine(receiver.build(), local.build());
        check(merged.turnPoint && merged.turnLatitude==35.202 && merged.routePointCount==12
                && merged.nextTurn.equals("직진") && merged.nextTurnM<0 && merged.nearDirection.equals("시청 방면"),
                "matching current guidance must not graft a contradictory bridge follow-up or its distance");
        receiver.turn="";
        merged=NavInfo.combine(receiver.build(), local.build());
        check(merged.turn.isEmpty() && merged.turnPoint && merged.nextTurn.equals("직진") && merged.nearDirection.isEmpty(),
                "do not attach an unverified bridge maneuver to observed compact geometry");
        System.out.println("PASS navigation merge, unavailable transport, cancellation and uncertain lights");
    }
}
