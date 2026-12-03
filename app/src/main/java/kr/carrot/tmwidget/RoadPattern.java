package kr.carrot.tmwidget;

/** Metric marks along an immutable observed polyline, before perspective projection. */
final class RoadPattern {
    interface Strip {
        void segment(float x0, float y0, float x1, float y1);
        void end();
    }

    static final float HORIZON = 150f;
    private float[] xs, ys;
    private int count;
    private double[] starts = new double[40], lengths = new double[40];

    // Same gap budget as MotionFilter. Bound the actual chord as well as the coordinates.
    static boolean usable(float x0, float y0, float x1, float y1) {
        double dx = (double)x1 - x0, dy = (double)y1 - y0;
        return dx > 0 && dx*dx + dy*dy <= 20*20 && Math.abs(y0) <= 160 && Math.abs(y1) <= 160;
    }

    void set(float[] x, float[] y) {
        if (xs == x && ys == y) return;
        xs = x;
        ys = y;
        count = 0;
        if (x == null || y == null || x.length != y.length || x.length < 2 || x.length > 512) return;
        count = x.length - 1;
        if (count > starts.length) {
            starts = new double[count];
            lengths = new double[count];
        }
        double along = 0;
        float furthest = Float.NEGATIVE_INFINITY;
        for (int i = 0; i < count; i++) {
            float from = x[i], to = x[i+1];
            lengths[i] = 0;
            if (to <= 0 || from >= HORIZON || from < furthest || !usable(from,y[i],to,y[i+1])) continue;
            double dx = (double)to - from, dy = (double)y[i+1] - y[i];
            double length = Math.sqrt(dx*dx + dy*dy);
            // Anchor a crossing at X=0. After a hole only the longitudinal distance is known.
            if (i == 0 || lengths[i-1] == 0) along = from < 0 ? from * length / dx : from;
            starts[i] = along;
            lengths[i] = length;
            along += length;
            furthest = to;
        }
    }

    /** A positive offset moves the start of each repeat farther along the road. */
    void emit(double offset, float length, float period, Strip sink) {
        if (!(period >= .5f && period <= 1000 && length > 0 && length < period)
                || Double.isNaN(offset) || Double.isInfinite(offset)) return;
        double phase = offset % period;
        boolean open = false;
        for (int i = 0; i < count; i++) {
            double chord = lengths[i];
            if (chord == 0) {
                if (open) sink.end();
                open = false;
                continue;
            }
            float x0 = xs[i], x1 = xs[i+1], y0 = ys[i], y1 = ys[i+1];
            double start = starts[i], end = start + chord;
            double lo = x0 < 0 ? 0 : start;
            double hi = x1 > HORIZON ? start + chord * (HORIZON - x0) / (x1 - x0) : end;
            double mark = phase + period * Math.floor((lo - phase) / period);
            for (; mark < hi; mark += period) {
                double a = Math.max(lo,mark), b = Math.min(hi,mark+length);
                if (b <= a) continue;
                double t0 = (a-start)/chord, t1 = (b-start)/chord;
                // Copy the observed endpoints exactly so adjoining quads share their edge.
                float ax = a == lo ? Math.max(0,x0) : (float)(x0 + t0*(x1-x0));
                float bx = b == hi ? Math.min(HORIZON,x1) : (float)(x0 + t1*(x1-x0));
                float ay = a == start ? y0 : (float)(y0 + t0*(y1-y0));
                float by = b == end ? y1 : (float)(y0 + t1*(y1-y0));
                if (bx > ax) {
                    sink.segment(ax,ay,bx,by);
                    open = true;
                }
                if (open && b == mark+length) {
                    sink.end();
                    open = false;
                }
            }
        }
        if (open) sink.end();
    }
}
