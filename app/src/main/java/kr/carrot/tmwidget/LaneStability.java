package kr.carrot.tmwidget;

/**
 * Keeps comma lane lines from blinking when laneLineProbs hovers around the 0.5 drawing threshold.
 * A line appears at 0.5, stays while it is at least 0.3, and a weaker or missing observation is
 * bridged with its last good geometry for a short time before the line is removed. The renderer
 * and {@link MotionFilter} keep their single 0.5 test; this class only rewrites the probabilities
 * (and, while bridging, the points) that they see.
 */
final class LaneStability {
    static final float SHOW = .5f, KEEP = .3f;
    static final long HOLD_MS = 400, MAX_GAP_MS = 1000;
    private boolean[] shown = new boolean[0];
    private long[] weakSince = new long[0];
    private float[][] goodX = new float[0][], goodY = new float[0][];
    private RoadFrame lastRaw, lastOut;
    private long lastAt = -1;

    void reset() {
        shown = new boolean[0];
        weakSince = new long[0];
        goodX = goodY = new float[0][];
        lastRaw = lastOut = null;
        lastAt = -1;
    }

    RoadFrame update(RoadFrame raw, long now) {
        if (raw == null) {
            reset();
            return null;
        }
        if (raw == lastRaw) return lastOut;
        int count = raw.laneProb == null || raw.laneX == null || raw.laneY == null ? 0
                : Math.min(raw.laneProb.length, Math.min(raw.laneX.length, raw.laneY.length));
        if (count != shown.length || lastAt < 0 || now < lastAt || now - lastAt > MAX_GAP_MS) {
            shown = new boolean[count];
            weakSince = new long[count];
            goodX = new float[count][];
            goodY = new float[count][];
        }
        lastAt = now;
        float[] prob = null;
        float[][] xs = null, ys = null;
        for (int i = 0; i < count; i++) {
            float p = raw.laneProb[i];
            boolean valid = usable(raw.laneX[i], raw.laneY[i]);
            boolean wasShown = shown[i];
            boolean show;
            boolean bridge = false;
            if (valid && p >= SHOW) show = true;
            else if (!wasShown) show = false;
            else if (valid && p >= KEEP) show = true;
            else {
                if (weakSince[i] == 0) weakSince[i] = Math.max(1, now);
                show = now - weakSince[i] < HOLD_MS && goodX[i] != null;
                bridge = show;
            }
            if (show && !bridge) {
                weakSince[i] = 0;
                goodX[i] = raw.laneX[i];
                goodY[i] = raw.laneY[i];
            } else if (!show) {
                weakSince[i] = 0;
                goodX[i] = goodY[i] = null;
            }
            shown[i] = show;
            if (show != (p >= SHOW) || bridge) {
                if (prob == null) {
                    prob = raw.laneProb.clone();
                    xs = raw.laneX.clone();
                    ys = raw.laneY.clone();
                }
                prob[i] = show ? Math.max(SHOW, finiteOr(p, SHOW)) : 0f;
                if (bridge) {
                    xs[i] = goodX[i];
                    ys[i] = goodY[i];
                }
            }
        }
        RoadFrame out = raw;
        if (prob != null) {
            out = new RoadFrame(raw);
            out.laneProb = prob;
            out.laneX = xs;
            out.laneY = ys;
        }
        lastRaw = raw;
        lastOut = out;
        return out;
    }

    private static float finiteOr(float value, float fallback) {
        return value == value && !Float.isInfinite(value) ? value : fallback;
    }

    private static boolean usable(float[] x, float[] y) {
        return x != null && y != null && x.length >= 2 && x.length == y.length;
    }
}
