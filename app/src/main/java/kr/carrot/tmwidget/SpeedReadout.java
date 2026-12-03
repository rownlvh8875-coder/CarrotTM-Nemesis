package kr.carrot.tmwidget;

/** Resolves the displayed speed and limit from the current, freshness-filtered samples. */
final class SpeedReadout {
    static final int CAMERA_APPROACH_M = 300;
    int speedKph, limitKph;
    boolean overspeed, showSign;

    void update(RoadFrame frame, int vehicleKph) {
        speedKph = frame != null && frame.speedKph >= 0 ? frame.speedKph : vehicleKph;
        NavInfo nav = frame == null ? NavInfo.EMPTY : frame.nav;
        int posted = nav.roadLimitKph;
        if (nav.sectionLimitKph > 0) {
            posted = nav.sectionLimitKph;
        } else if (!nav.sdiControlTarget && nav.sdiLimitKph > 0 && nav.sdiM > 0 && nav.sdiM <= CAMERA_APPROACH_M) {
            posted = nav.sdiLimitKph;
        }
        limitKph = posted;
        if (posted < 0 && frame != null) limitKph = NavInfo.speedLimit(frame.limitKph);
        overspeed = limitKph > 0 && speedKph > limitKph + 1;
        // The older compact road-limit-only record normally uses a text label.
        showSign = posted > 0 || overspeed;
    }
}
