package kr.carrot.tmwidget;

/** Display treatment for a divider observed between two complete, adjacent lanes.
 * The model does not report painted marking types. */
final class LaneDashes {
    // Visual spacing chosen for this display, in metres.
    static final float LENGTH = 3f, PERIOD = 10f;

    static boolean hasDashes(RoadFrame f) {
        if (f == null || f.laneProb == null) return false;
        for (int i = 1; i + 1 < f.laneProb.length; i++) if (interior(f,i)) return true;
        return false;
    }

    static boolean interior(RoadFrame f, int i) {
        if (f == null || !f.freshVision || f.laneProb == null || f.laneX == null || f.laneY == null
                || i <= 0 || i + 1 >= f.laneProb.length || i + 1 >= f.laneX.length || i + 1 >= f.laneY.length) {
            return false;
        }
        for (int line = i-1; line <= i+1; line++) {
            float p = f.laneProb[line];
            float[] x = f.laneX[line], y = f.laneY[line];
            if (!(p >= .75f && p <= 1) || x == null || y == null
                    || x.length < 2 || x.length > 512 || x.length != y.length) return false;
        }
        return beside(f.laneX[i],f.laneY[i], f.laneX[i-1],f.laneY[i-1], 1)
                && beside(f.laneX[i],f.laneY[i], f.laneX[i+1],f.laneY[i+1], -1);
    }

    // Walk the union of both sampling grids. Width varies linearly between successive
    // endpoints, so checking both ends also rejects a neighbour crossing within a span.
    private static boolean beside(float[] xs, float[] ys, float[] nx, float[] ny, int side) {
        int j = 0;
        boolean seen = false;
        for (int i = 0; i + 1 < xs.length; i++) {
            float x0 = xs[i], x1 = xs[i+1];
            if ((x0 <= 0 && x1 <= 0) || (x0 >= RoadPattern.HORIZON && x1 >= RoadPattern.HORIZON)) continue;
            if (!RoadPattern.usable(x0,ys[i],x1,ys[i+1])) return false;
            float from = Math.max(0,x0), to = Math.min(RoadPattern.HORIZON,x1);
            while (j + 1 < nx.length && nx[j+1] <= from) j++;
            while (from < to) {
                if (j + 1 >= nx.length || nx[j] > from || nx[j+1] <= from
                        || !RoadPattern.usable(nx[j],ny[j],nx[j+1],ny[j+1])) return false;
                float end = Math.min(to,nx[j+1]);
                float lineSlope = (ys[i+1]-ys[i])/(x1-x0);
                float otherSlope = (ny[j+1]-ny[j])/(nx[j+1]-nx[j]);
                float width = side * ((ny[j]+otherSlope*(from-nx[j])) - (ys[i]+lineSlope*(from-x0)));
                float endWidth = width + side*(otherSlope-lineSlope)*(end-from);
                if (!(width >= 2.5f && width <= 5f && endWidth >= 2.5f && endWidth <= 5f)) return false;
                seen = true;
                from = end;
                if (from == nx[j+1]) j++;
            }
        }
        return seen;
    }
}
