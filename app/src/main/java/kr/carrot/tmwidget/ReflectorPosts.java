package kr.carrot.tmwidget;

/** Schematic motion cues. Only their supporting road edges come from the camera model. */
final class ReflectorPosts {
    private static final int STATIONS = 6;
    static final int MAX_POSTS = 2 * STATIONS;
    private static final float SPACING = 18f, RANGE = STATIONS * SPACING;
    final float[] x = new float[MAX_POSTS], y = new float[MAX_POSTS];
    int count;
    private final float[] at = new float[STATIONS], left = new float[STATIONS], right = new float[STATIONS];
    private final float[] line = new float[STATIONS];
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
        for (int i = 0; i < STATIONS; i++) at[i] = first + SPACING * i;
        sampleLine(frame.pathX, frame.pathY, line);
        sampleEdge(frame, 0, left);
        sampleEdge(frame, 1, right);
        for (int i = 0; i < STATIONS; i++) {
            float l = left[i], r = right[i];
            if (!RoadsideTarget.plausibleWidth(line[i], l, r, 1)) left[i] = Float.NaN;
            if (!RoadsideTarget.plausibleWidth(line[i], r, l, -1)) right[i] = Float.NaN;
        }
        int lanes = frame.laneProb == null || frame.laneX == null || frame.laneY == null ? 0
                : Math.min(frame.laneProb.length, Math.min(frame.laneX.length, frame.laneY.length));
        for (int lane = 0; lane < lanes; lane++) {
            if (!RoadsideTarget.confidentLane(frame.laneProb[lane])) continue;
            sampleLine(frame.laneX[lane], frame.laneY[lane], line);
            for (int i = 0; i < STATIONS; i++) {
                if (line[i] - left[i] > RoadsideTarget.LANE_MARGIN) left[i] = Float.NaN;
                if (right[i] - line[i] > RoadsideTarget.LANE_MARGIN) right[i] = Float.NaN;
            }
        }
        for (int i = 0; i < STATIONS; i++) {
            if (!Float.isNaN(left[i])) add(at[i], left[i] + .5f);
            if (!Float.isNaN(right[i])) add(at[i], right[i] - .5f);
        }
    }

    private void sampleEdge(RoadFrame frame, int side, float[] out) {
        if (RoadsideTarget.confident(frame.edgeStd[side])) sampleLine(frame.edgeX[side], frame.edgeY[side], out);
        else java.util.Arrays.fill(out, Float.NaN);
    }

    /** Same brackets as LaneEstimator.at, visiting each model segment at most once per line. */
    private void sampleLine(float[] xs, float[] ys, float[] out) {
        java.util.Arrays.fill(out, Float.NaN);
        if (!hasSamples(xs, ys)) return;
        int i = 0;
        while (i < STATIONS && at[i] < xs[0]) i++;
        for (int p = 1; p < xs.length && i < STATIONS; p++) {
            float from = xs[p-1], to = xs[p], step = to - from;
            if (!(step > 0) || Float.isInfinite(step)) return;
            while (i < STATIONS && at[i] <= to) {
                if (step <= RoadsideTarget.MAX_SAMPLE_GAP)
                    out[i] = ys[p-1] + (ys[p] - ys[p-1]) * ((at[i] - from) / step);
                i++;
            }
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
