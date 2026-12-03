package kr.carrot.tmwidget;

/** Travelling highlight on the current model path. */
final class PathFlow {
    static final float PERIOD = 18f, LENGTH = 3.2f, CORE_LENGTH = 1.2f;

    private PathFlow() {}

    // Half-speed travel keeps the bands readable even on the low-rate widget.
    static double start(double travelledMetres) { return .5 * travelledMetres; }

    static boolean visible(RoadFrame frame) {
        return frame != null && frame.freshVision && frame.pathX != null && frame.pathY != null
                && frame.pathX.length >= 2 && frame.pathX.length == frame.pathY.length
                && frame.leadCue == 0 && frame.decelLevel == 0
                && (frame.carSignals & (RoadFrame.BLIND_LEFT | RoadFrame.BLIND_RIGHT)) == 0;
    }
}
