package kr.carrot.tmwidget;

/** Display phase and ground strip for the currently visible radarState leadOne. */
final class LeadCollisionCue {
    private static final int HALF_PERIOD_MS = 250;
    private long started = -1;
    private int trackId = -1;
    private boolean drawn;
    // Compact model paths have at most 512 points, plus the two measured endpoints.
    final float[] x = new float[514], y = new float[x.length];
    int count;

    int sample(RoadFrame frame, long now) {
        int cue = frame != null && frame.leadSource == RoadFrame.RADAR && frame.visibleLead() ? frame.leadCue : 0;
        if (cue != RoadFrame.LEAD_FCW) {
            started = -1;
            drawn = false;
            return cue;
        }
        if (started < 0 || now < started || trackId != frame.leadTrackId) started = now;
        trackId = frame.leadTrackId;
        drawn = on(now);
        return drawn ? RoadFrame.LEAD_FCW : 0;
    }

    boolean needsRedraw(long now) {
        return started >= 0 && drawn != on(now);
    }

    private boolean on(long now) {
        return ((now-started) / HALF_PERIOD_MS & 1) == 0;
    }

    void ground(RoadFrame frame) {
        count = 0;
        if (!frame.visibleLead()) return;
        x[0] = y[0] = 0;
        int n = curvedPoints(frame);
        x[n] = frame.leadX;
        y[n] = frame.leadY;
        count = n + 1;
    }

    // Preserve the measured path's bends, aligning its endpoints with the ego and lead center.
    // With incomplete path coverage the two observations still define a straight warning strip.
    private int curvedPoints(RoadFrame frame) {
        float[] xs = frame.pathX, ys = frame.pathY;
        if (xs == null || ys == null || xs.length != ys.length || xs.length > x.length-2) return 1;
        float start = LaneEstimator.at(xs,ys,0,12f), end = LaneEstimator.at(xs,ys,frame.leadX,12f);
        if (!(Math.abs(start) <= 40 && Math.abs(end) <= 160)) return 1;
        float correction = (frame.leadY - end + start) / frame.leadX;
        int n = 1;
        for (int i = 1; i < xs.length && xs[i-1] < frame.leadX; i++) {
            if (xs[i] <= 0) continue;
            if (!(xs[i] > xs[i-1] && xs[i]-xs[i-1] <= 12 && Math.abs(ys[i]) <= 160)) return 1;
            if (xs[i] >= frame.leadX) break;
            x[n] = xs[i];
            y[n++] = ys[i] - start + xs[i]*correction;
        }
        return n;
    }
}
