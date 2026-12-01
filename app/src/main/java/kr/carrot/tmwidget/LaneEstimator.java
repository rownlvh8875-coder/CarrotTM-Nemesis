package kr.carrot.tmwidget;

/** Requires a nearby directional navigation lane group and independent camera observations.
 * RoadFrame lateral coordinates are positive to the left of the vehicle. */
final class LaneEstimator {
    static final int MAX_GUIDE_M = 40;
    private static final float[] SECTIONS = {6f, 12f, 20f, 28f};
    private static final long MAX_GAP_MS = 600, HOLD_MS = 350, CONFIRM_MS = 450;
    private long lastSample, lastSeen, since;
    private int samples, candidate, group, provider;
    private boolean confirmed;
    private float centreReference;
    private NavInfo previousNav, previousResult;
    private float[][] previousLaneX;
    private long fallbackStamp;

    void reset() {
        lastSample = lastSeen = since = 0;
        samples = candidate = group = provider = 0;
        confirmed = false;
        previousNav = previousResult = null;
        previousLaneX = null;
        fallbackStamp = 0;
    }

    /** For consumers without a model clock, changes to an envelope alone cannot confirm a lane. */
    NavInfo update(RoadFrame observation, NavInfo nav, long now) {
        if (observation != null && observation.laneX != previousLaneX) {
            previousLaneX = observation.laneX;
            fallbackStamp = Math.max(1, now);
        }
        return update(observation, nav, now, fallbackStamp);
    }

    /** sample is the newest fresh model packet time in its producer's monotonic time domain. */
    NavInfo update(RoadFrame observation, NavInfo nav, long now, long sample) {
        if (nav == null) nav = NavInfo.EMPTY;
        boolean directionalGroup = (nav.source == NavInfo.COMMA || nav.source == NavInfo.BRIDGE)
                && nav.laneM > 0 && nav.laneM <= MAX_GUIDE_M && nav.guideCount > 0 && nav.guideCount <= 6;
        if (observation == null || !directionalGroup || sample <= 0 || now < 0) {
            reset();
            return output(nav, 0);
        }

        if (nav.guideCount != group || nav.source != provider || sample < lastSample
                || now < lastSeen || now - lastSeen > MAX_GAP_MS) {
            samples = candidate = 0;
            confirmed = false;
            group = nav.guideCount;
            provider = nav.source;
        }
        if (sample != lastSample) {
            if (sample - lastSample > MAX_GAP_MS) samples = 0;
            lastSample = sample;
            lastSeen = now;
            int lane = estimate(observation, group);
            float mid = lane == 0 ? Float.NaN : (at(observation.laneX[1], observation.laneY[1], .5f)
                    + at(observation.laneX[2], observation.laneY[2], .5f)) * .5f;
            if (lane == 0 || samples == 0 || lane != candidate || Math.abs(mid - centreReference) > .28f) {
                candidate = lane;
                samples = lane == 0 ? 0 : 1;
                since = sample;
                centreReference = mid;
                confirmed = false;
            } else {
                samples = Math.min(samples + 1, 4);
                centreReference += .12f * (mid - centreReference);
                confirmed = samples >= 4 && sample - since >= CONFIRM_MS;
            }
        } else if (now - lastSeen > HOLD_MS) {
            samples = candidate = 0;
            confirmed = false;
        }
        return output(nav, confirmed ? candidate : 0);
    }

    private NavInfo output(NavInfo nav, int lane) {
        int count = lane == 0 ? 0 : nav.guideCount;
        if (nav.egoLane == lane && nav.roadCount == count) return nav;
        if (nav == previousNav && previousResult.egoLane == lane && previousResult.roadCount == count) {
            return previousResult;
        }
        NavInfo.Builder out = new NavInfo.Builder(nav);
        out.roadCount = count;
        out.egoLane = lane;
        previousNav = nav;
        previousResult = out.build();
        return previousResult;
    }

    private static int estimate(RoadFrame f, int expectedCount) {
        if (f.laneX == null || f.laneY == null || f.laneProb == null || f.edgeX == null
                || f.edgeY == null || f.edgeStd == null || f.laneX.length != 4
                || f.laneY.length != 4 || f.laneProb.length != 4 || f.edgeX.length != 2
                || f.edgeY.length != 2 || f.edgeStd.length != 2) return 0;
        if (!visible(f.laneProb[1]) || !visible(f.laneProb[2])) return 0;
        boolean wideRoad = expectedCount >= 4;
        float maxEdgeDeviation = wideRoad ? .45f : .7f;
        for (float std : f.edgeStd) if (!(std >= 0 && std <= maxEdgeDeviation)) return 0;

        float nearLeft = at(f.laneX[1], f.laneY[1], .5f);
        float nearRight = at(f.laneX[2], f.laneY[2], .5f);
        // Suppress while crossing a divider or substantially offset from lane centre.
        if (!(nearLeft > .7f && nearRight < -.7f && Math.abs(nearLeft + nearRight) < 1.1f)) return 0;
        int ordinal = 0;
        float narrowest = Float.POSITIVE_INFINITY, widest = 0f;
        for (float x : SECTIONS) {
            float left = at(f.laneX[1], f.laneY[1], x);
            float right = at(f.laneX[2], f.laneY[2], x);
            float slope = (at(f.laneX[1], f.laneY[1], x + 2f) + at(f.laneX[2], f.laneY[2], x + 2f)
                    - at(f.laneX[1], f.laneY[1], x - 2f) - at(f.laneX[2], f.laneY[2], x - 2f)) / 8f;
            if (!(Math.abs(slope) <= .6f)) return 0;
            float normal = (float) (1.0 / Math.sqrt(1.0 + slope*slope));
            float width = (left - right) * normal;
            if (!(width >= 2.65f && width <= 4.35f)) return 0;
            narrowest = Math.min(narrowest, width);
            widest = Math.max(widest, width);
            int extraLeft = beside(f, 0, 0, x, left, width, normal, wideRoad);
            int extraRight = beside(f, 1, 3, x, right, width, -normal, wideRoad);
            if (extraLeft < 0 || extraRight < 0 || extraLeft + 1 + extraRight != expectedCount) return 0;
            // A visible near edge must anchor the ordinal. Never combine two inferred far sides.
            if (extraLeft > 1 && extraRight > 1) return 0;
            int index = extraLeft + 1;
            if (ordinal != 0 && ordinal != index) return 0;
            ordinal = index;
        }
        return widest - narrowest <= .45f ? ordinal : 0;
    }

    private static int beside(RoadFrame f, int edge, int outer, float x, float inner, float width,
                              float scale, boolean wideRoad) {
        float toEdge = (at(f.edgeX[edge], f.edgeY[edge], x) - inner) * scale;
        if (!(toEdge >= -.2f)) return -1;
        float shoulder = wideRoad ? .65f : .85f;
        if (!visible(f.laneProb[outer])) return toEdge <= shoulder ? 0 : -1;
        float toMark = (at(f.laneX[outer], f.laneY[outer], x) - inner) * scale;
        float remainder = toEdge - toMark;
        if (!(toMark >= .80f * width && toMark <= 1.22f * width && remainder >= -.2f)) return -1;
        if (remainder <= shoulder) return 1;
        // Recover the far span only from a measured edge and a clearly observed adjacent lane.
        // The independent full approach count and the opposite anchored side are checked above.
        if (!wideRoad || f.laneProb[outer] < .80f || toMark < .94f*width || toMark > 1.06f*width) return -1;
        float meanWidth = (toMark + width) / 2f;
        int more = Math.round(remainder / meanWidth);
        float margin = remainder - more * meanWidth;
        return more >= 1 && more <= 4 && margin >= -.12f && margin <= .42f ? 1 + more : -1;
    }

    private static boolean visible(float probability) { return probability >= .65f && probability <= 1f; }

    private static float at(float[] xs, float[] ys, float x) {
        return at(xs, ys, x, Float.POSITIVE_INFINITY);
    }

    static float at(float[] xs, float[] ys, float x, float maxGap) {
        if (xs == null || ys == null || xs.length < 2 || xs.length != ys.length || !(xs[0] <= x)) {
            return Float.NaN;
        }
        for (int i = 1; i < xs.length; i++) {
            float step = xs[i] - xs[i-1];
            if (!(step > 0f) || Float.isInfinite(step)) return Float.NaN;
            if (x <= xs[i]) return step <= maxGap ? ys[i-1] + (ys[i] - ys[i-1]) * ((x - xs[i-1]) / step) : Float.NaN;
        }
        return Float.NaN;
    }
}
