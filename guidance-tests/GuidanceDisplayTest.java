package kr.carrot.tmwidget;

public final class GuidanceDisplayTest {
    public static void main(String[] args) {
        GuidanceDisplay status = new GuidanceDisplay();
        check(status.update(NavInfo.EMPTY) == GuidanceDisplay.WAITING, "initial absence must remain waiting");
        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.BRIDGE;
        nav.road = "모의 도로";
        check(status.update(nav.build()) == GuidanceDisplay.WAITING, "pose or road alone is not active guidance");
        nav.turn = "우회전";
        nav.turnM = 163;
        nav.junctionM = 159;
        nav.signalPresent = true;
        nav.signalM = 159;
        nav.nextTurn = "좌회전";
        nav.nextTurnM = 120;
        nav.guideCount = nav.roadCount = 3;
        nav.egoLane = 2;
        nav.recommendedMask = 4;
        NavInfo approach = nav.build();
        check(status.update(approach) == GuidanceDisplay.GUIDING, "a current stock maneuver activates guidance");
        check(!GuidanceDisplay.showJunction(approach) && GuidanceDisplay.sameTurnDistance(approach, approach.signalM),
                "co-located events do not repeat the maneuver distance");
        check(GuidanceDisplay.showFollowUp(approach), "near maneuver keeps the follow-up");
        check(GuidanceDisplay.laneCount(approach) == 3 && GuidanceDisplay.egoLane(approach) == 2,
                "one compatible lane diagram can show the ego estimate");
        nav.turnM = 301;
        nav.roadCount = 4;
        NavInfo far = nav.build();
        check(!GuidanceDisplay.showFollowUp(far) && GuidanceDisplay.showJunction(far), "hide distant follow-up, keep separate junction");
        check(GuidanceDisplay.laneCount(far) == 3 && GuidanceDisplay.egoLane(far) == 0,
                "different lane count never locates ego on the recommended approach");
        check(status.update(NavInfo.EMPTY) == GuidanceDisplay.LOST, "loss of active guidance is visible");
        check(status.update(approach) == GuidanceDisplay.GUIDING, "new guidance recovers the card");
        nav = new NavInfo.Builder();
        nav.source = NavInfo.COMMA;
        nav.guidance = NavInfo.OFF_ROUTE;
        nav.suppressManeuver = true;
        check(status.update(nav.build()) == GuidanceDisplay.OFF_ROUTE, "fresh explicit off-route status");
        nav.guidance = NavInfo.UNKNOWN_GUIDANCE;
        check(status.update(nav.build()) == GuidanceDisplay.LOST, "suppression is not proof of a continued off-route state");
        nav.guidance = NavInfo.INACTIVE_GUIDANCE;
        check(status.update(nav.build()) == GuidanceDisplay.WAITING && status.update(NavInfo.EMPTY) == GuidanceDisplay.WAITING,
                "explicit completion or cancellation clears the loss warning");
        nav.guidance = NavInfo.ACTIVE_GUIDANCE;
        nav.suppressManeuver = false;
        check(status.update(nav.build()) == GuidanceDisplay.GUIDING, "active status does not need an invented straight maneuver");
        status.reset();
        check(status.update(NavInfo.EMPTY) == GuidanceDisplay.WAITING, "a new display session starts cleanly");
        System.out.println("PASS guidance status, duplicate distances, follow-up range and lane compatibility");
    }

    private static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }
}
