package kr.carrot.tmwidget;

/** Schematic motion cues. Only their supporting road edges come from the camera model. */
final class ReflectorPosts {
    private static final int STATIONS = 6;
    private static final float SPACING = 18f, RANGE = STATIONS * SPACING;
    final float[] x = new float[2 * STATIONS], y = new float[2 * STATIONS];
    int count;
    private long solarMinute = -1;
    private boolean solarNight;

    static boolean eligible(RoadFrame frame) {
        if (!RoadsideTarget.hasEdges(frame) || !hasSamples(frame.pathX, frame.pathY)) return false;
        for (int side = 0; side < 2; side++) {
            float[] edge = frame.edgeX[side];
            if (!RoadsideTarget.confident(frame.edgeStd[side]) || !hasSamples(edge, frame.edgeY[side])) continue;
            float start = Math.max(0, Math.max(frame.pathX[0], edge[0]));
            float end = Math.min(RANGE, Math.min(frame.pathX[frame.pathX.length - 1], edge[edge.length - 1]));
            if (end > start) return true;
        }
        return false;
    }

    private static boolean hasSamples(float[] xs, float[] ys) {
        return xs != null && ys != null && xs.length >= 2 && xs.length == ys.length;
    }

    void sample(RoadFrame frame, double metres) {
        count = 0;
        if (!eligible(frame) || !(metres >= 0) || Double.isInfinite(metres)) return;
        float first = (float) (SPACING - metres % SPACING);
        for (int station = 0; station < STATIONS; station++) {
            float at = first + SPACING * station;
            float center = LaneEstimator.at(frame.pathX, frame.pathY, at, RoadsideTarget.MAX_SAMPLE_GAP);
            float left = RoadsideTarget.edgeAt(frame, 0, at);
            float right = RoadsideTarget.edgeAt(frame, 1, at);
            if (RoadsideTarget.boundsRoad(frame, at, center, 0, left, right)) add(at, left + .5f);
            if (RoadsideTarget.boundsRoad(frame, at, center, 1, right, left)) add(at, right - .5f);
        }
    }

    private void add(float at, float lateral) {
        x[count] = at;
        y[count++] = lateral;
    }

    boolean night(NavInfo nav, long utcMillis) {
        if (nav == null || !nav.position || utcMillis < 0) {
            resetDaylight();
            return false;
        }
        long minute = utcMillis / 60_000;
        if (minute != solarMinute) {
            solarMinute = minute;
            solarNight = !Daylight.isDay(utcMillis, nav.latitude, nav.longitude);
        }
        return solarNight;
    }

    void resetDaylight() { solarMinute = -1; }
}
