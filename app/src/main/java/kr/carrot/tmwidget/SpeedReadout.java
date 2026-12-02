package kr.carrot.tmwidget;

/** Resolves the displayed speed and limit from the current, freshness-filtered samples. */
final class SpeedReadout {
    int speedKph, limitKph;
    boolean overspeed, showSign;

    void update(RoadFrame frame, int vehicleKph) {
        speedKph = frame != null && frame.speedKph >= 0 ? frame.speedKph : vehicleKph;
        NavInfo nav = frame == null ? NavInfo.EMPTY : frame.nav;
        int posted = nav.sdiPresent && nav.sdiLimitKph > 0 ? nav.sdiLimitKph : nav.roadLimitKph;
        limitKph = posted;
        if (posted < 0 && frame != null) limitKph = NavInfo.speedLimit(frame.limitKph);
        overspeed = limitKph > 0 && speedKph > limitKph + 1;
        // The older compact road-limit-only record normally uses a text label.
        showSign = posted > 0 || overspeed;
    }
}
