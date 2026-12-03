package kr.carrot.tmwidget;

/** Chooses a display glyph at the track's range; compact telemetry has no object-class label. */
final class RoadsideTarget {
    private static final float MAX_EDGE_STD = .6f;
    static final float MAX_SAMPLE_GAP = 12f;

    static final float LANE_MARGIN = .25f;

    private RoadsideTarget() {}

    static boolean outside(RoadFrame f, float x, float y) {
        if (!hasEdges(f) || !(x > 0)) return false;
        float path = LaneEstimator.at(f.pathX, f.pathY, x, MAX_SAMPLE_GAP);
        if (Float.isNaN(path) || Float.isInfinite(path)) return false;
        // Compare at x on the curve. A right-side object can have positive ego-relative Y.
        int side = y > path ? 0 : 1;
        int outward = side == 0 ? 1 : -1;
        float edge = edgeAt(f, side, x);
        if (!(outward * (y - edge) > Math.max(1f, 2f * f.edgeStd[side]))) return false;
        return boundsRoad(f, x, path, side, edge, edgeAt(f, 1 - side, x));
    }

    static boolean hasEdges(RoadFrame f) {
        return f != null && f.freshVision && f.edgeX != null && f.edgeX.length == 2
                && f.edgeY != null && f.edgeY.length == 2 && f.edgeStd != null && f.edgeStd.length == 2;
    }

    static boolean confident(float std) { return std >= 0 && std <= MAX_EDGE_STD; }

    static float edgeAt(RoadFrame f, int side, float x) {
        return confident(f.edgeStd[side]) ? LaneEstimator.at(f.edgeX[side], f.edgeY[side], x, MAX_SAMPLE_GAP) : Float.NaN;
    }

    /** The two edges and path are sampled once per station, including on curves that cross Y=0. */
    static boolean boundsRoad(RoadFrame f, float x, float path, int side, float edge, float opposite) {
        int outward = side == 0 ? 1 : -1;
        if (!plausibleWidth(path, edge, opposite, outward)) return false;
        // A known lane beyond this edge contradicts the boundary (e.g. a split).
        if (f.laneProb == null || f.laneX == null || f.laneY == null) return true;
        int lanes = Math.min(f.laneProb.length, Math.min(f.laneX.length, f.laneY.length));
        for (int i = 0; i < lanes; i++) {
            if (!confidentLane(f.laneProb[i])) continue;
            float line = LaneEstimator.at(f.laneX[i], f.laneY[i], x, MAX_SAMPLE_GAP);
            if (outward * (line - edge) > LANE_MARGIN) return false;
        }
        return true;
    }

    static boolean plausibleWidth(float path, float edge, float opposite, int outward) {
        float width = outward * (edge - path);
        return width >= 1f && width <= 32f && (Float.isNaN(opposite) || outward * (path - opposite) >= 1f);
    }

    static boolean confidentLane(float probability) { return probability >= .75f && probability <= 1f; }
}
