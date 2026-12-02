package kr.carrot.tmwidget;

/** Side-level warning from carState. The wire flags carry neither a position nor a radar track ID. */
final class BlindSpotCue {
    static final int NORMAL = 0x72ef3935, SIGNALING = 0xb0ef3935;
    // Display footprint in metres, relative to the ego car and its observed forward path.
    static final int REAR = -8, FRONT = 12;
    static final float INNER = 1.5f, OUTER = 5.4f;

    private BlindSpotCue() {}

    static int floorColor(int signals, boolean left) {
        int warning = left ? RoadFrame.BLIND_LEFT : RoadFrame.BLIND_RIGHT;
        if ((signals & warning) == 0) return 0;
        int indicator = left ? RoadFrame.BLINK_LEFT : RoadFrame.BLINK_RIGHT;
        return (signals & indicator) == 0 ? NORMAL : SIGNALING;
    }

    static float centerY(RoadFrame frame, float x) {
        if (x <= 0) return 0;
        float y = LaneEstimator.at(frame.pathX, frame.pathY, x, 12f);
        return Math.abs(y) <= x ? y : 0;
    }

    /** Applies to existing non-lead radar glyphs whose center is in the highlighted flank. */
    static int vehicleColor(RoadFrame frame, float x, float y) {
        if ((frame.carSignals & (RoadFrame.BLIND_LEFT | RoadFrame.BLIND_RIGHT)) == 0
                || !(x >= REAR && x <= FRONT)) return 0;
        float lateral = y - centerY(frame, x);
        float distance = Math.abs(lateral);
        if (!(distance >= INNER && distance <= OUTER)) return 0;
        return floorColor(frame.carSignals, lateral > 0);
    }
}
