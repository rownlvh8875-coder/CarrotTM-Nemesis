package kr.carrot.tmwidget;

import java.util.Arrays;

/** Removes the measured HD intervals from one camera boundary before projection. */
final class HdLaneClip implements RoadPattern.Strip {
    private final RoadPattern.Strip output;
    private float[] bounds = new float[4];
    private int count;

    HdLaneClip(RoadPattern.Strip output) { this.output = output; }
    void clear() { count = 0; }
    boolean empty() { return count == 0; }

    void cover(float start, float end) {
        if (!(start < end)) return;
        int first = 0;
        while (first < count && bounds[first + 1] < start) first += 2;
        int after = first;
        while (after < count && bounds[after] <= end) {
            start = Math.min(start, bounds[after]);
            end = Math.max(end, bounds[after + 1]);
            after += 2;
        }
        if (count + 2 > bounds.length) bounds = Arrays.copyOf(bounds, count + 2);
        System.arraycopy(bounds, after, bounds, first + 2, count - after);
        count += 2 - (after - first);
        bounds[first] = start;
        bounds[first + 1] = end;
    }

    @Override public void segment(float x0, float y0, float x1, float y1) {
        float start = x0, startY = y0;
        for (int i = 0; i < count; i += 2) {
            float before = bounds[i], after = bounds[i + 1];
            if (after <= start) continue;
            if (before >= x1) break;
            if (start < before) output.segment(start, startY, before, y0 + (y1-y0)*(before-x0)/(x1-x0));
            output.end();
            if (after >= x1) return;
            start = after;
            startY = y0 + (y1-y0)*(after-x0)/(x1-x0);
        }
        output.segment(start, startY, x1, y1);
    }

    @Override public void end() { output.end(); }
}
