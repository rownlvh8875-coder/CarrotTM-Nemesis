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
    private long[] holdUntil = new long[0];
    private float[][] goodX = new float[0][], goodY = new float[0][];
    private RoadFrame lastRaw, lastOut;
    private long lastSample, receivedAt, lastDrawAt;
    private long nextExpiry = Long.MAX_VALUE;

    void reset() {
        shown = new boolean[0];
        holdUntil = new long[0];
        goodX = goodY = new float[0][];
        lastRaw = lastOut = null;
        nextExpiry = Long.MAX_VALUE;
    }

    RoadFrame update(RoadFrame raw, long now, long modelSample) {
        if (raw == null || !raw.freshVision) {
            if (lastRaw != null) reset();
            return raw;
        }
        // The producer and the display can use different clocks. Only compare intervals
        // within one clock. Speed/radar packets can replace raw without a new model.
        boolean gap = lastRaw != null && (now < lastDrawAt || now - receivedAt > MAX_GAP_MS
                || modelSample < lastSample || modelSample - lastSample > MAX_GAP_MS);
        lastDrawAt = now;
        if (gap && modelSample == lastSample && now - receivedAt > MAX_GAP_MS) return raw;
        if (lastRaw == null || modelSample != lastSample || gap) receivedAt = now;
        lastSample = modelSample;
        if (raw == lastRaw && !gap && now < nextExpiry) return lastOut;
        int count = raw.laneProb == null || raw.laneX == null || raw.laneY == null ? 0
                : Math.min(raw.laneProb.length, Math.min(raw.laneX.length, raw.laneY.length));
        if (count != shown.length || gap) {
            shown = new boolean[count];
            holdUntil = new long[count];
            goodX = new float[count][];
            goodY = new float[count][];
        }
        nextExpiry = Long.MAX_VALUE;
        float[] prob = null;
        float[][] xs = null, ys = null;
        for (int i = 0; i < count; i++) {
            float p = raw.laneProb[i];
            boolean valid = usable(raw.laneX[i], raw.laneY[i]);
            boolean wasShown = shown[i] && (holdUntil[i] == 0 || now < holdUntil[i]);
            boolean show;
            boolean bridge = false;
            if (valid && p >= SHOW) show = true;
            else if (!wasShown) show = false;
            else if (valid && p >= KEEP) show = true;
            else {
                if (holdUntil[i] == 0) holdUntil[i] = now + HOLD_MS;
                nextExpiry = Math.min(nextExpiry, holdUntil[i]);
                show = bridge = true;
            }
            if (show && !bridge) {
                holdUntil[i] = 0;
                goodX[i] = raw.laneX[i];
                goodY[i] = raw.laneY[i];
            } else if (!show) {
                holdUntil[i] = 0;
                goodX[i] = goodY[i] = null;
            }
            shown[i] = show;
            if (show != (p >= SHOW) || bridge) {
                if (prob == null) {
                    prob = raw.laneProb.clone();
                    xs = raw.laneX.clone();
                    ys = raw.laneY.clone();
                }
                prob[i] = show ? SHOW : 0f;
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

    private static boolean usable(float[] x, float[] y) {
        return x != null && y != null && x.length >= 2 && x.length == y.length;
    }
}
