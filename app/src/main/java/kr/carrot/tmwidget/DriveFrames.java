package kr.carrot.tmwidget;

/** One display's merge, lane estimation, smoothing and guidance state, on its source clock. */
final class DriveFrames {
    private final LaneEstimator lanes = new LaneEstimator();
    private final LaneStability laneLines = new LaneStability();
    private final MotionFilter motion = new MotionFilter();
    private final TurnCountdown countdown = new TurnCountdown();
    private final GuidanceDisplay guidance = new GuidanceDisplay();
    private RoadFrame lastRoad, lastScene;
    private NavInfo lastRich, lastBridge, combined = NavInfo.EMPTY;
    private NavInfo relayBridge, relayMan, relayed = NavInfo.EMPTY;

    void reset() {
        motion.reset();
        laneLines.reset();
        lanes.reset();
        countdown.reset();
        guidance.reset();
        lastRoad = lastScene = null;
        lastRich = lastBridge = relayBridge = relayMan = null;
        combined = relayed = NavInfo.EMPTY;
    }

    void trimScenery() { lastScene = lastRoad = null; }

    RoadFrame simulation(RoadFrame road, Scenery scenery, long now) {
        return compose(road, road.nav, scenery, -1, guidance.update(road.nav, -1, now));
    }

    RoadFrame frame(RoadFrame raw, long modelSample, NavInfo rich, Scenery scenery, long now) {
        NavInfo nav = lanes.update(raw, combined, now, modelSample);
        // The lane estimator keeps the raw observation; only the drawn lines are stabilized.
        RoadFrame road = motion.update(laneLines.update(raw, now, modelSample), now, modelSample);
        NavInfo timing = rich.turn.isEmpty() ? relayed : rich;
        int displayed = countdown.sample(!nav.suppressManeuver && nav.turnM == timing.turnM && nav.turn.equals(timing.turn)
                ? timing : NavInfo.EMPTY, road == null ? -1 : road.speedKph, now);
        int displayTurn = displayed == nav.turnM ? -1 : displayed;
        return compose(road, nav, scenery, displayTurn, guidance.update(nav, displayTurn, now));
    }

    private NavInfo relay(NavInfo bridge, NavInfo man) {
        if (bridge != relayBridge || man != relayMan) {
            relayed = NavInfo.relay(bridge, man);
            relayBridge = bridge;
            relayMan = man;
        }
        return relayed;
    }

    NavInfo navigation(NavInfo rich, NavInfo primaryBridge, NavInfo man) {
        NavInfo bridge = relay(primaryBridge, man);
        if (rich != lastRich || bridge != lastBridge) {
            combined = NavInfo.combine(rich, bridge);
            lastRich = rich;
            lastBridge = bridge;
        }
        return combined;
    }

    private RoadFrame compose(RoadFrame road, NavInfo nav, Scenery scenery, int displayedTurn, int state) {
        NavInfo heldCard = guidance.heldCard();
        if (state == GuidanceDisplay.HOLD) displayedTurn = guidance.heldTurnM();
        if (state == GuidanceDisplay.WAITING && displayedTurn < 0 && scenery == Scenery.EMPTY && ((road != null && road.nav == nav)
                || (!nav.hasDisplay() && !nav.position))) {
            lastRoad = lastScene = null;
            return road;
        }
        if (lastScene != null && lastRoad == road && lastScene.scenery == scenery && lastScene.displayTurnM == displayedTurn
                && lastScene.guidanceState == state && lastScene.heldCard == heldCard && lastScene.nav.same(nav)) return lastScene;
        lastRoad = road;
        lastScene = road == null ? new RoadFrame() : new RoadFrame(road);
        lastScene.nav = nav;
        lastScene.scenery = scenery;
        lastScene.displayTurnM = displayedTurn;
        lastScene.guidanceState = state;
        lastScene.heldCard = heldCard;
        return lastScene;
    }
}
