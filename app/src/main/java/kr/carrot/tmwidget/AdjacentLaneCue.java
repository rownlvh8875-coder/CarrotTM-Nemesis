package kr.carrot.tmwidget;

/** Road tint for a unique, immediately adjacent route recommendation. */
final class AdjacentLaneCue {
    static final int LEFT = -1, RIGHT = 1;
    static final int START_M = 6, MAX_END_M = 22;
    private static final int MIN_END_M = 14;
    private static final int STEP_M = 2;
    final float[] left = new float[1 + (MAX_END_M - START_M) / STEP_M];
    final float[] right = new float[left.length];
    int count;

    static int direction(RoadFrame frame) {
        NavInfo nav = frame.nav;
        if (frame.guidanceState != GuidanceDisplay.GUIDING || nav.suppressManeuver || nav.destinationApproach
                || nav.laneM < MIN_END_M || nav.laneM > LaneEstimator.MAX_GUIDE_M
                || nav.egoLane <= 0 || nav.roadCount != nav.guideCount || frame.laneProb == null
                || frame.laneProb.length != 4 || !confident(frame.laneProb[1]) || !confident(frame.laneProb[2])
                || recommended(nav, nav.egoLane)) return 0;

        boolean left = recommended(nav, nav.egoLane - 1);
        boolean right = recommended(nav, nav.egoLane + 1);
        if (left == right) return 0;
        int warning = left ? RoadFrame.BLIND_LEFT : RoadFrame.BLIND_RIGHT;
        if ((frame.carSignals & warning) != 0) return 0;
        int direction = left ? LEFT : RIGHT;
        return confident(frame.laneProb[left ? 0 : 3]) ? direction : 0;
    }

    private static boolean recommended(NavInfo nav, int lane) {
        return lane > 0 && lane <= nav.guideCount && (nav.recommendedMask & (1 << (lane - 1))) != 0;
    }

    private static boolean confident(float value) { return value >= .75f && value <= 1f; }

    boolean sample(RoadFrame frame, int direction, int endMetres) {
        count = 0;
        if (frame.laneX == null || frame.laneY == null || frame.laneX.length != 4 || frame.laneY.length != 4
                || endMetres < MIN_END_M || endMetres > MAX_END_M) return false;
        float noseLeft = at(frame, 1, .5f), noseRight = at(frame, 2, .5f);
        if (!(noseLeft > .7f && noseRight < -.7f && Math.abs(noseLeft + noseRight) < 1.1f)) return false;

        int outer = direction == LEFT ? 0 : 3;
        float minWidth = Float.POSITIVE_INFINITY, maxWidth = 0;
        int samples = 1 + (endMetres - START_M) / STEP_M;
        for (int i = 0; i < samples; i++) {
            float x = distance(i);
            float egoLeft = at(frame, 1, x), egoRight = at(frame, 2, x), far = at(frame, outer, x);
            float l = direction == LEFT ? far : egoRight;
            float r = direction == LEFT ? egoLeft : far;
            float width = l - r, egoWidth = egoLeft - egoRight;
            if (!(width >= 2.5f && width <= 5f && egoWidth >= 2.5f && egoWidth <= 5f
                    && Math.abs(width - egoWidth) <= .65f)) return false;
            minWidth = Math.min(minWidth, width);
            maxWidth = Math.max(maxWidth, width);
            if (maxWidth - minWidth > .6f) return false;
            // Leave the painted boundary itself visible along the cue.
            left[i] = l - .1f;
            right[i] = r + .1f;
        }
        count = samples;
        return true;
    }

    static int distance(int index) { return START_M + index * STEP_M; }

    /** Offset in a nominal 3.5 m lane, scaled to the measured width. */
    float lateralAt(float metres, float offset) {
        float pos = (metres - START_M) / STEP_M;
        int i = (int) pos;
        if (!(pos >= 0 && pos < count - 1)) return Float.NaN;
        float part = pos - i;
        float l = left[i] + part * (left[i + 1] - left[i]);
        float r = right[i] + part * (right[i + 1] - right[i]);
        return (l + r) * .5f + (l - r) * offset / 3.5f;
    }

    private static float at(RoadFrame frame, int line, float metres) {
        return LaneEstimator.at(frame.laneX[line], frame.laneY[line], metres, 6f);
    }
}
