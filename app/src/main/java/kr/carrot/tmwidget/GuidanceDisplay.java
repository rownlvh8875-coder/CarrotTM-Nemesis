package kr.carrot.tmwidget;

/** Session-local guidance status and rules for using data in the compact card. */
final class GuidanceDisplay {
    static final int WAITING = 0, GUIDING = 1, OFF_ROUTE = 2, LOST = 3, HOLD = 4;
    static final int NEAR_TURN_M = 300;
    private static final long LOSS_HOLD_MS = 3000;
    private int state;
    private long holdStarted = -1;
    private NavInfo lastCard = NavInfo.EMPTY;
    private int lastTurnM = -1;

    int update(NavInfo nav, int displayedTurnM, long now) {
        if (nav.guidance == NavInfo.OFF_ROUTE) {
            clearCard();
            return state = OFF_ROUTE;
        }
        if (nav.guidance == NavInfo.INACTIVE_GUIDANCE) {
            reset();
            return WAITING;
        }
        if (nav.guidance == NavInfo.ACTIVE_GUIDANCE || (!nav.suppressManeuver &&
                (!nav.turn.isEmpty() || nav.turnM >= 0 || nav.guideCount > 0 || nav.hasRouteSummary()))) {
            lastCard = nav;
            lastTurnM = displayedTurnM;
            holdStarted = -1;
            return state = GUIDING;
        }
        if (state == WAITING) return WAITING;
        if (state == GUIDING) holdStarted = now;
        if (holdStarted >= 0 && now >= holdStarted && now - holdStarted < LOSS_HOLD_MS) return state = HOLD;
        clearCard();
        return state = LOST;
    }

    NavInfo heldCard() { return state == HOLD ? lastCard : NavInfo.EMPTY; }

    int heldTurnM() { return state == HOLD ? lastTurnM : -1; }

    void reset() {
        state = WAITING;
        clearCard();
    }

    private void clearCard() {
        holdStarted = -1;
        lastCard = NavInfo.EMPTY;
        lastTurnM = -1;
    }

    static String noticeTitle(int state) {
        return state == OFF_ROUTE ? "경로 이탈" : state == LOST ? "안내 신호 없음" : state == HOLD ? "수신 지연" : "";
    }

    static String noticeDetail(int state) {
        return state == OFF_ROUTE ? "순정 내비 재탐색 확인" : state == LOST ? "순정 내비 확인"
                : state == HOLD ? "마지막 안내" : "";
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
