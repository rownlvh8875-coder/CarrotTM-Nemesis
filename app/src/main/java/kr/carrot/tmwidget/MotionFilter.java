package kr.carrot.tmwidget;

import java.util.Arrays;

/** Display-only smoothing. The caller supplies null as soon as telemetry expires. */
final class MotionFilter {
    private static final long MAX_GAP_MS = 650;
    private static final long MAX_BLEND_MS = 200;
    private RoadFrame target, shown;
    private long previousMs, lastModelAt, lastLeadAt;
    private long leadStart, leadDuration;
    private final LineTransition pathMotion = new LineTransition();
    private static final LineTransition[] NO_LANES = new LineTransition[0];
    private LineTransition[] laneMotion = NO_LANES;
    private float leadFromX, leadFromY;

    void reset() {
        target = shown = null;
        pathMotion.from = null;
        laneMotion = NO_LANES;
        previousMs = lastModelAt = lastLeadAt = -1;
        leadDuration = 0;
    }

    RoadFrame update(RoadFrame current, long now) {
        return update(current, now, 0);
    }

    /** Model receipts may use a different clock; only intervals within that clock are used. */
    RoadFrame update(RoadFrame current, long now, long modelSample) {
        if (current == null || now < 0) {
            reset();
            return null;
        }
        long tick = now - previousMs;
        if (shown == null || tick < 0 || tick > MAX_GAP_MS || (tick == 0 && current != target)) {
            reset();
            previousMs = lastLeadAt = now;
            lastModelAt = modelSample > 0 ? modelSample : now;
            target = shown = current;
            return shown;
        }
        if (tick == 0) return shown;
        previousMs = now;

        boolean newTarget = current != target;
        long observation = modelSample > 0 ? modelSample : now;
        long interval = duration(observation - lastModelAt);
        boolean changedLines = false;
        if (newTarget) {
            if (!Arrays.equals(target.pathX, current.pathX) || !Arrays.equals(target.pathY, current.pathY)) {
                pathMotion.retarget(shown.pathX, shown.pathY, current.pathX, current.pathY, now, tick, interval);
                changedLines = true;
            }
            if (!sameLaneMembership(target, current)) {
                // A disappeared or newly acquired boundary must take effect immediately.
                laneMotion = NO_LANES;
                changedLines = true;
            } else {
                int count = current.laneY.length;
                for (int i = 0; i < count; i++) {
                    if (!(current.laneProb[i] >= .5f) || (Arrays.equals(target.laneX[i], current.laneX[i])
                            && Arrays.equals(target.laneY[i], current.laneY[i]))) continue;
                    if (laneMotion.length != count) laneMotion = new LineTransition[count];
                    if (laneMotion[i] == null) laneMotion[i] = new LineTransition();
                    laneMotion[i].retarget(shown.laneX[i], shown.laneY[i], current.laneX[i],
                            current.laneY[i], now, tick, interval);
                    changedLines = true;
                }
            }
        }
        if (changedLines || modelSample > 0) lastModelAt = observation;

        if (newTarget && (target.leadSource != current.leadSource || target.leadTrackId != current.leadTrackId
                || (current.leadCue != 0 && current.leadTrackId < 0 && target.leadCue != current.leadCue)
                || !same(target.leadX, current.leadX)
                || !same(target.leadY, current.leadY))) {
            // A newly selected radar lead must receive its own position and warning together.
            boolean continuous = current.leadSource != RoadFrame.NONE && target.leadSource == current.leadSource
                    && target.leadTrackId == current.leadTrackId
                    && (current.leadCue == 0 || current.leadTrackId >= 0)
                    && shown.visibleLead() && current.visibleLead()
                    && Math.abs(current.leadX-shown.leadX) <= 2f && Math.abs(current.leadY-shown.leadY) <= .55f;
            leadDuration = continuous ? duration(now-lastLeadAt) : 0;
            leadStart = now - Math.min(tick, leadDuration/2);
            leadFromX = shown.leadX;
            leadFromY = shown.leadY;
            lastLeadAt = now;
        }
        target = current;

        float[] path = pathMotion.sample(current.pathY, now);
        float[][] lanes = current.laneY;
        for (int i = 0; i < laneMotion.length; i++) {
            if (laneMotion[i] == null || laneMotion[i].from == null) continue;
            float[] line = laneMotion[i].sample(lanes[i], now);
            if (line != current.laneY[i]) {
                if (lanes == current.laneY) lanes = lanes.clone();
                lanes[i] = line;
            }
        }
        float leadRemaining = remaining(now, leadStart, leadDuration);
        if (path == current.pathY && lanes == current.laneY && leadRemaining <= 0f) {
            if (sameDisplay(shown, current)) return shown;
            shown = current;
        } else {
            RoadFrame next = new RoadFrame(current);
            next.pathY = path;
            next.laneY = lanes;
            if (leadRemaining > 0f) {
                next.leadX = mix(leadFromX, current.leadX, leadRemaining);
                next.leadY = mix(leadFromY, current.leadY, leadRemaining);
            }
            shown = next;
        }
        return shown;
    }

    private static final class LineTransition {
        float[] from;
        long start, duration;

        void retarget(float[] oldX, float[] oldY, float[] x, float[] y, long now, long tick, long interval) {
            from = align(oldX, oldY, x, y);
            duration = interval;
            start = now - Math.min(tick, interval/2);
        }

        float[] sample(float[] y, long now) {
            if (from == null) return y;
            float rem = remaining(now, start, duration);
            if (rem <= 0) {
                from = null;
                return y;
            }
            return blendLine(from, y, rem);
        }
    }

    private static long duration(long interval) {
        return Math.max(50, Math.min(MAX_BLEND_MS, interval));
    }

    private static float remaining(long now, long start, long duration) {
        if (duration <= 0 || now - start >= duration) return 0;
        return (duration - (now - start)) / (float) duration;
    }

    private static float mix(float a, float b, float remaining) {
        return b + (a-b) * remaining;
    }

    private static float[] blendLine(float[] from, float[] y, float remaining) {
        float[] result = new float[y.length];
        for (int i = 0; i < result.length; i++) result[i] = mix(from[i], y[i], remaining);
        return result;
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

    // Resample the previous shown line once per observation; never interpolate across a gap.
    private static float[] align(float[] oldX, float[] oldY, float[] x, float[] y) {
        if (oldX == x && oldY == y) return null;
        if (!validLine(x, y) || !validLine(oldX, oldY)) return null;
        int last = oldX.length - 1;
        float start = Math.max(oldX[0], x[0]);
        float end = Math.min(oldX[last], x[x.length - 1]);
        float longerSpan = Math.max(oldX[last] - oldX[0], x[x.length - 1] - x[0]);
        if (end - start < longerSpan * .6f) return null;

        // Sample the old observation at each new longitudinal position, only in overlap.
        float[] result = null;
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
            if (Math.abs(previous - y[i]) > jump) return null;
            if (previous != y[i]) {
                if (result == null) result = y.clone();
                result[i] = previous;
            }
        }
        return result;
    }

    private static boolean sameDisplay(RoadFrame a, RoadFrame b) {
        return a == b || (a.speedKph == b.speedKph && a.limitKph == b.limitKph
                && same(a.motionSpeedMps, b.motionSpeedMps) && a.motionEpoch == b.motionEpoch
                && a.carSignals == b.carSignals && a.freshVision == b.freshVision
                && same(a.motionAccelMps2, b.motionAccelMps2)
                && a.decelLevel == b.decelLevel && a.leadCue == b.leadCue && a.leadTrackId == b.leadTrackId
                && a.leadSource == b.leadSource && same(a.leadX, b.leadX) && same(a.leadY, b.leadY)
                && Arrays.equals(a.others, b.others)
                && a.nav.same(b.nav) && RoadFrame.sameGeometry(a, b));
    }

    private static boolean same(float a, float b) {
        return Float.floatToIntBits(a) == Float.floatToIntBits(b);
    }

    private static boolean finite(float value) {
        return !Float.isNaN(value) && !Float.isInfinite(value);
    }
}
