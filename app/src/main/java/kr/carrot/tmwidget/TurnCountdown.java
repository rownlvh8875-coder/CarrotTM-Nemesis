package kr.carrot.tmwidget;

/** Conservative on-screen interpolation of one observed turn distance. Never modifies navigation data. */
final class TurnCountdown {
    private NavInfo previous;
    private long rawAt, lastPoll;
    private int displayed, anchorSpeed, coherentDrops;
    private double metresPerMs;

    void reset() { previous = null; }

    int sample(NavInfo nav, int speedKph, long nowMillis) {
        int raw = nav == null ? -1 : nav.turnM;
        if (raw <= 0 || raw > 300 || speedKph < 4 || speedKph > 300 || nowMillis < 0
                || (nav.source != NavInfo.COMMA && nav.source != NavInfo.BRIDGE && nav.source != NavInfo.CARROTMAN)
                || nav.suppressManeuver || (nav.turn.isEmpty() && !nav.turnPoint)) {
            reset();
            return raw;
        }
        // BridgeAddress sleeps two seconds between reads, in addition to provider I/O and scheduling.
        int maxInterval = nav.source == NavInfo.BRIDGE ? 2500 : 2000;
        if (previous == null || nowMillis < lastPoll || nowMillis - lastPoll > maxInterval
                || !sameContext(previous, nav, speedKph, maxInterval)) {
            previous = nav;
            lastPoll = rawAt = nowMillis;
            coherentDrops = 0;
            anchorSpeed = speedKph;
            displayed = raw;
            return raw;
        }
        long age = nowMillis - rawAt;
        int drop = previous.turnM - raw;
        previous = nav;
        lastPoll = nowMillis;
        if (drop != 0) {
            double expected = (anchorSpeed + speedKph) * age / 7200.0;
            if (age >= 60 && age <= maxInterval && drop > 0
                    && drop >= expected * .4 - 1 && drop <= expected * 1.6 + 1) {
                coherentDrops = Math.min(2, coherentDrops + 1);
                metresPerMs = (double) drop / age;
            } else {
                coherentDrops = 0;
            }
            rawAt = nowMillis;
            anchorSpeed = speedKph;
            displayed = raw;
        } else if (coherentDrops == 2) {
            double rate = Math.min(metresPerMs, speedKph / 3600.0);
            int advance = Math.min(5, (int) (rate * Math.min(450, age)));
            displayed = Math.min(displayed, Math.max(1, raw - advance));
        }
        return displayed;
    }

    private static boolean sameContext(NavInfo a, NavInfo b, int speedKph, int maxInterval) {
        if (a == b) return true;
        // Other route events can arrive at a different cadence from the turn distance itself.
        double allowedDrop = 4 + speedKph * (maxInterval / 3600.0);
        return a.source == b.source && a.road.equals(b.road) && a.turn.equals(b.turn)
                && a.nearDirection.equals(b.nearDirection) && a.farDirection.equals(b.farDirection)
                && a.nextTurn.equals(b.nextTurn) && a.routePointCount == b.routePointCount
                && a.turnPoint == b.turnPoint && (!a.turnPoint || (a.turnLatitude == b.turnLatitude
                    && a.turnLongitude == b.turnLongitude))
                && a.sdiPresent == b.sdiPresent && a.sdiType == b.sdiType && a.sdiLimitKph == b.sdiLimitKph
                && a.signalPresent == b.signalPresent && continuous(a.junctionM, b.junctionM, allowedDrop)
                && continuous(a.sdiM, b.sdiM, allowedDrop) && continuous(a.signalM, b.signalM, allowedDrop)
                && continuous(a.remainingM, b.remainingM, allowedDrop);
    }

    private static boolean continuous(int oldMetres, int metres, double allowedDrop) {
        if (oldMetres < 0 || metres < 0) return oldMetres == metres;
        int drop = oldMetres - metres;
        return drop >= -2 && drop <= allowedDrop;
    }
}
