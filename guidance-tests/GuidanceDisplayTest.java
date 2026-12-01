package kr.carrot.tmwidget;

public final class GuidanceDisplayTest {
    public static void main(String[] args) {
        GuidanceDisplay status = new GuidanceDisplay();
        check(status.update(NavInfo.EMPTY, -1, 0) == GuidanceDisplay.WAITING, "initial absence must remain waiting");
        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.BRIDGE;
        nav.road = "모의 도로";
        check(status.update(nav.build(), -1, 1) == GuidanceDisplay.WAITING, "pose or road alone is not active guidance");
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
        check(status.update(approach, 158, 2) == GuidanceDisplay.GUIDING, "a current stock maneuver activates guidance");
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
        check(status.update(NavInfo.EMPTY, -1, 1000) == GuidanceDisplay.HOLD,
                "a short interruption must not show the loss warning");
        check(status.heldCard() == approach && status.heldTurnM() == 158, "freeze the displayed turn in a separate card");
        check(status.update(NavInfo.EMPTY, 0, 3999) == GuidanceDisplay.HOLD && status.heldTurnM() == 158,
                "missing readings cannot renew the hold or change its distance");
        check(status.update(NavInfo.EMPTY, -1, 4000) == GuidanceDisplay.LOST && status.heldCard() == NavInfo.EMPTY,
                "a continuous three-second interruption clears the cached card");
        check(status.update(approach, -1, 4800) == GuidanceDisplay.GUIDING, "new guidance recovers the card");
        check(status.update(NavInfo.EMPTY, -1, 4900) == GuidanceDisplay.HOLD, "another short interruption starts fresh");
        check(status.update(far, -1, 5100) == GuidanceDisplay.GUIDING && status.heldCard() == NavInfo.EMPTY,
                "brief recovery immediately restores the new card");
        check(status.update(NavInfo.EMPTY, -1, 8000) == GuidanceDisplay.HOLD && status.heldCard() == far,
                "a later interruption uses the new card and a fresh deadline");
        nav = new NavInfo.Builder();
        nav.source = NavInfo.COMMA;
        nav.guidance = NavInfo.OFF_ROUTE;
        nav.suppressManeuver = true;
        check(status.update(nav.build(), -1, 8100) == GuidanceDisplay.OFF_ROUTE && status.heldCard() == NavInfo.EMPTY,
                "explicit off-route immediately discards the held card");
        nav.guidance = NavInfo.UNKNOWN_GUIDANCE;
        check(status.update(nav.build(), -1, 8200) == GuidanceDisplay.LOST && status.heldCard() == NavInfo.EMPTY,
                "an expired off-route report cannot bring back earlier guidance");
        check(status.update(approach, -1, 8300) == GuidanceDisplay.GUIDING, "valid guidance after off-route");
        check(status.update(NavInfo.EMPTY, -1, 8400) == GuidanceDisplay.HOLD, "holding before cancellation");
        nav.guidance = NavInfo.INACTIVE_GUIDANCE;
        check(status.update(nav.build(), -1, 8500) == GuidanceDisplay.WAITING && status.heldCard() == NavInfo.EMPTY
                        && status.update(NavInfo.EMPTY, -1, 12000) == GuidanceDisplay.WAITING,
                "explicit completion or cancellation clears the hold and loss warning");
        nav.guidance = NavInfo.ACTIVE_GUIDANCE;
        nav.suppressManeuver = false;
        check(status.update(nav.build(), -1, 12001) == GuidanceDisplay.GUIDING, "active status does not need an invented straight maneuver");
        status.reset();
        check(status.update(NavInfo.EMPTY, -1, 12002) == GuidanceDisplay.WAITING, "a new display session starts cleanly");
        System.out.println("PASS guidance hold, recovery, explicit ends, duplicate distances and lane compatibility");
    }

    private static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }
}
