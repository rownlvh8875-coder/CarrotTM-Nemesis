package kr.carrot.tmwidget;

/** Chooses a display glyph at the track's range; compact telemetry has no object-class label. */
final class RoadsideTarget {
    private static final float MAX_EDGE_STD = .6f;
    private static final float MAX_SAMPLE_GAP = 12f;

    private RoadsideTarget() {}

    static boolean outside(RoadFrame f, float x, float y) {
        if (!f.freshVision || !(x > 0) || f.edgeX.length != 2 || f.edgeY.length != 2
                || f.edgeStd.length != 2) return false;
        float path = LaneEstimator.at(f.pathX, f.pathY, x, MAX_SAMPLE_GAP);
        if (Float.isNaN(path) || Float.isInfinite(path)) return false;
        // Compare at x on the curve. A right-side object can have positive ego-relative Y.
        int side = y > path ? 0 : 1;
        int outward = side == 0 ? 1 : -1;
        float std = f.edgeStd[side];
        if (!(std >= 0 && std <= MAX_EDGE_STD)) return false;
        float edge = LaneEstimator.at(f.edgeX[side], f.edgeY[side], x, MAX_SAMPLE_GAP);
        float width = outward * (edge - path);
        if (!(width >= 1f && width <= 32f && outward * (y - edge) > Math.max(1f, 2f * std))) return false;
        int opposite = 1 - side;
        if (f.edgeStd[opposite] >= 0 && f.edgeStd[opposite] <= MAX_EDGE_STD) {
            float far = LaneEstimator.at(f.edgeX[opposite], f.edgeY[opposite], x, MAX_SAMPLE_GAP);
            if (!Float.isNaN(far) && !(outward * (path - far) >= 1f)) return false;
        }
        // A known lane beyond this edge contradicts the boundary (e.g. a split).
        int lanes = Math.min(f.laneProb.length, Math.min(f.laneX.length, f.laneY.length));
        for (int i = 0; i < lanes; i++) {
            if (!(f.laneProb[i] >= .75f && f.laneProb[i] <= 1f)) continue;
            float line = LaneEstimator.at(f.laneX[i], f.laneY[i], x, MAX_SAMPLE_GAP);
            if (outward * (line - edge) > .25f) return false;
        }
        return true;
    }
}
