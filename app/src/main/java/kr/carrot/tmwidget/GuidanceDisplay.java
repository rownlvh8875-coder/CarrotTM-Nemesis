package kr.carrot.tmwidget;

/** Session-local guidance status and rules for using data in the compact card. */
final class GuidanceDisplay {
    static final int WAITING = 0, GUIDING = 1, OFF_ROUTE = 2, LOST = 3;
    static final int NEAR_TURN_M = 300;
    private boolean hadGuidance;

    int update(NavInfo nav) {
        if (nav.guidance == NavInfo.OFF_ROUTE) {
            hadGuidance = true;
            return OFF_ROUTE;
        }
        if (nav.guidance == NavInfo.INACTIVE_GUIDANCE) reset();
        else if (nav.guidance == NavInfo.ACTIVE_GUIDANCE || (!nav.suppressManeuver &&
                (!nav.turn.isEmpty() || nav.turnM >= 0 || nav.guideCount > 0 || nav.hasRouteSummary()))) {
            hadGuidance = true;
            return GUIDING;
        }
        return hadGuidance ? LOST : WAITING;
    }

    void reset() { hadGuidance = false; }

    static String noticeTitle(int state) {
        return state == OFF_ROUTE ? "경로 이탈" : state == LOST ? "안내 신호 없음" : "";
    }

    static String noticeDetail(int state) {
        return state == OFF_ROUTE ? "순정 내비 재탐색 확인" : state == LOST ? "순정 내비 확인" : "";
    }

    static boolean sameTurnDistance(NavInfo nav, int distanceM) {
        return !nav.suppressManeuver && nav.turnM >= 0 && !nav.turn.isEmpty()
                && distanceM >= 0 && Math.abs(nav.turnM - distanceM) <= 5;
    }

    static boolean showJunction(NavInfo nav) {
        return nav.junctionM >= 0 && !sameTurnDistance(nav, nav.junctionM);
    }

    static boolean showFollowUp(NavInfo nav) {
        return !nav.suppressManeuver && !nav.destinationApproach && nav.turnM >= 0
                && nav.turnM <= NEAR_TURN_M && !nav.nextTurn.isEmpty();
    }

    static int laneCount(NavInfo nav) { return nav.guideCount > 0 ? nav.guideCount : nav.roadCount; }

    static int egoLane(NavInfo nav) { return laneCount(nav) == nav.roadCount ? nav.egoLane : 0; }
}
