package kr.carrot.tmwidget;

/** Display-only smoothing. The caller supplies null as soon as telemetry expires. */
final class MotionFilter {
    private static final long MAX_GAP_MS = 650;
    private static final double RESPONSE_MS = 120.0;
    private RoadFrame shown;
    private long previousMs;

    void reset() {
        shown = null;
        previousMs = 0;
    }

    RoadFrame update(RoadFrame current, long elapsedRealtimeMs) {
        if (current == null || elapsedRealtimeMs < 0) {
            reset();
            return null;
        }
        long dt = elapsedRealtimeMs - previousMs;
        previousMs = elapsedRealtimeMs;
        if (shown == null || dt <= 0 || dt > MAX_GAP_MS) {
            shown = current;
            return shown;
        }
        if (sameDisplay(shown, current)) return shown;

        float remaining = (float) Math.exp(-dt / RESPONSE_MS);
        float[] path = smoothLine(shown.pathX, shown.pathY, current.pathX, current.pathY, remaining);
        float[][] lanes = current.laneY;
        if (sameLaneMembership(shown, current)) {
            for (int i = 0; i < current.laneX.length; i++) {
                if (!(current.laneProb[i] >= .5f)) continue;
                float[] line = smoothLine(shown.laneX[i], shown.laneY[i],
                                          current.laneX[i], current.laneY[i], remaining);
                if (line != current.laneY[i]) {
                    if (lanes == current.laneY) lanes = lanes.clone();
                    lanes[i] = line;
                }
            }
        }

        float leadX = current.leadX;
        float leadY = current.leadY;
        // No track ID is provided. Ease only close, consecutive measurements from one source.
        if (current.leadSource != RoadFrame.NONE && current.leadSource == shown.leadSource
                && visibleLead(shown) && visibleLead(current)
                && Math.abs(leadX - shown.leadX) <= 2f && Math.abs(leadY - shown.leadY) <= .55f) {
            leadX = blend(shown.leadX, leadX, remaining, .06f);
            leadY = blend(shown.leadY, leadY, remaining, .015f);
        }
        if (path == current.pathY && lanes == current.laneY
                && same(leadX, current.leadX) && same(leadY, current.leadY)) {
            shown = current;
        } else {
            RoadFrame out = new RoadFrame();
            out.pathX = current.pathX;
            out.pathY = path;
            out.laneX = current.laneX;
            out.laneY = lanes;
            out.laneProb = current.laneProb;
            out.leadX = leadX;
            out.leadY = leadY;
            out.leadSource = current.leadSource;
            out.speedKph = current.speedKph;
            out.limitKph = current.limitKph;
            shown = out;
        }
        return shown;
    }

    private static boolean sameLaneMembership(RoadFrame a, RoadFrame b) {
        if (a.laneX == null || b.laneX == null || a.laneY == null || b.laneY == null
                || a.laneProb == null || b.laneProb == null) return false;
        int count = b.laneX.length;
        if (a.laneX.length != count || a.laneY.length != count || b.laneY.length != count
                || a.laneProb.length != count || b.laneProb.length != count) return false;
        for (int i = 0; i < count; i++) {
            if ((a.laneProb[i] >= .5f) != (b.laneProb[i] >= .5f)) return false;
        }
        return true;
    }

    private static boolean validLine(float[] x, float[] y) {
        if (x == null || y == null || x.length < 2 || x.length != y.length) return false;
        for (int i = 0; i < x.length; i++) {
            if (!finite(x[i]) || !finite(y[i]) || (i > 0 && x[i] <= x[i - 1])) return false;
        }
        return true;
    }

    private static float[] smoothLine(float[] oldX, float[] oldY, float[] x, float[] y,
                                      float remaining) {
        if (oldX == x && oldY == y) return y;
        if (!validLine(x, y) || !validLine(oldX, oldY)) return y;
        int last = oldX.length - 1;
        float start = Math.max(oldX[0], x[0]);
        float end = Math.min(oldX[last], x[x.length - 1]);
        float longerSpan = Math.max(oldX[last] - oldX[0], x[x.length - 1] - x[0]);
        if (end - start < longerSpan * .6f) return y;

        // Sample the old observation at each new longitudinal position, only in overlap.
        float[] result = y;
        int segment = 0;
        for (int i = 0; i < x.length; i++) {
            float at = x[i];
            if (at < start || at > end) continue;
            while (segment + 1 < last && oldX[segment + 1] < at) segment++;
            float previous;
            if (at == oldX[segment]) previous = oldY[segment];
            else if (at == oldX[segment + 1]) previous = oldY[segment + 1];
            else {
                float span = oldX[segment + 1] - oldX[segment];
                if (span > 20f) continue;
                float ratio = (at - oldX[segment]) / span;
                previous = oldY[segment] + ratio * (oldY[segment + 1] - oldY[segment]);
            }
            // Let a sudden lane switch or turn reach the display in this frame.
            float jump = .65f + .009f * Math.min(120f, Math.max(0f, at));
            if (Math.abs(previous - y[i]) > jump) return y;
            float next = blend(previous, y[i], remaining, .015f);
            if (next != y[i]) {
                if (result == y) result = y.clone();
                result[i] = next;
            }
        }
        return result;
    }

    private static float blend(float previous, float current, float remaining, float tolerance) {
        float offset = (previous - current) * remaining;
        return Math.abs(offset) <= tolerance ? current : current + offset;
    }

    private static boolean sameDisplay(RoadFrame a, RoadFrame b) {
        return a == b || (a.speedKph == b.speedKph && a.limitKph == b.limitKph
                && a.leadSource == b.leadSource && same(a.leadX, b.leadX) && same(a.leadY, b.leadY)
                && RoadFrame.sameGeometry(a, b));
    }

    private static boolean visibleLead(RoadFrame f) {
        return f.leadX > 0 && f.leadX <= 150 && finite(f.leadY);
    }

    private static boolean same(float a, float b) {
        return Float.floatToIntBits(a) == Float.floatToIntBits(b);
    }

    private static boolean finite(float value) {
        return !Float.isNaN(value) && !Float.isInfinite(value);
    }
}
