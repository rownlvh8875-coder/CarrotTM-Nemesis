package kr.carrot.tmwidget;

import java.util.ArrayList;
import java.util.List;

final class LaneDashesTest {
    /* Collect actual road-space strips before perspective projection. */
    static final class Markings implements RoadPattern.Strip {
        final List<float[]> strips = new ArrayList<>();
        float startX, startY, lastX, lastY;
        double length;
        boolean open;

        public void segment(float x0, float y0, float x1, float y1) {
            if (!(x0 >= 0 && x1 <= 150 && x1 > x0)) throw new AssertionError("unclipped strip");
            if (open) {
                near(lastX, x0);
                near(lastY, y0);
            } else {
                open = true;
                startX = x0;
                startY = y0;
                length = 0;
            }
            length += Math.hypot(x1 - x0, y1 - y0);
            lastX = x1;
            lastY = y1;
        }

        public void end() {
            check(open, "closed an empty strip");
            strips.add(new float[]{startX, startY, lastX, lastY, (float) length});
            open = false;
        }
    }

    static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    static void near(double actual, double expected) {
        if (!(Math.abs(actual - expected) < .001)) throw new AssertionError(actual + " != " + expected);
    }

    static Markings marks(RoadPattern pattern, double offset, float length, float period) {
        Markings marks = new Markings();
        pattern.emit(offset, length, period, marks);
        check(!marks.open, "unclosed mark");
        return marks;
    }

    static void expectBounds(Markings marks, float... bounds) {
        check(marks.strips.size() * 2 == bounds.length, "unexpected number of markings: " + marks.strips.size());
        for (int i = 0; i < marks.strips.size(); i++) {
            near(marks.strips.get(i)[0], bounds[2*i]);
            near(marks.strips.get(i)[2], bounds[2*i+1]);
        }
    }

    static void roadPhase() {
        RoadPattern p = new RoadPattern();
        p.set(new float[]{0, 1, 8, 12, 18, 25}, new float[6]);
        expectBounds(marks(p, 0, 3, 10), 0,3, 10,13, 20,23);
        // After 180 ms the 10 m dash approaches by 1.5, 3, 5 or 0 m.
        for (int[] speedEdge : new int[][]{{30,85}, {60,70}, {100,50}, {0,100}}) {
            double metres = speedEdge[0] * .18 / 3.6;
            Markings moved = marks(p, -metres, 3, 10);
            boolean found = false;
            for (float[] strip : moved.strips) if (Math.abs(strip[0] - speedEdge[1]/10.0) < .001) found = true;
            check(found, "wrong dash at " + speedEdge[0] + " km/h");
        }
        expectBounds(marks(p, 2, 3, 10), 2,5, 12,15, 22,25);
        expectBounds(marks(p, -1000003, 3, 10), 7,10, 17,20);
    }

    static void curvesAndClipping() {
        RoadPattern p = new RoadPattern();
        // Each (3,4) step is 5 m of travelled road. A mark crosses a corner.
        p.set(new float[]{0,3,6,9,12}, new float[]{2,6,2,-2,2});
        Markings curve = marks(p, 4, 3, 10);
        expectBounds(curve, 2.4f,4.2f, 8.4f,10.2f);
        near(curve.strips.get(0)[1], 5.2);
        near(curve.strips.get(0)[3], 4.4);
        near(curve.strips.get(0)[4], 3);
        p.set(new float[]{-2,1,4}, new float[]{-2,2,6});
        expectBounds(marks(p, 0, 3, 5), 0,1.8f, 3,4);
        p.set(new float[]{6,11,16}, new float[]{3,3,3});
        expectBounds(marks(p, 0, 3, 10), 10,13);
        p.set(new float[]{145,154}, new float[]{3,3});
        expectBounds(marks(p, 8, 3, 10), 148,150);
    }

    static void invalidAndSparse() {
        RoadPattern p = new RoadPattern();
        p.set(new float[]{1,3,5,7,9,35,39}, new float[]{0,0,Float.NaN,0,0,0,0});
        expectBounds(marks(p, 0, 9, 10), 1,3, 7,9, 35,39);
        p.set(new float[]{8,12,11,13,15}, new float[5]);
        expectBounds(marks(p, 0, 19, 20), 8,12, 13,15);
        p.set(new float[]{1,2,3,4}, new float[]{0,180,0,0});
        expectBounds(marks(p, 0, 9, 10), 3,4);
        p.set(new float[]{2,4}, new float[]{1});
        expectBounds(marks(p, 0, 3, 10));
        p.set(null, null);
        expectBounds(marks(p, 0, 3, 10));
    }

    static RoadFrame lanes() {
        RoadFrame f = new RoadFrame();
        float[] xs = {0,5,10,15};
        f.laneX = new float[][]{xs,xs,xs,xs};
        f.laneY = new float[][]{{5,5,6,7},{2,2,3,4},{-1,-1,0,1},{-4,-4,-3,-2}};
        f.freshVision = true;
        f.laneProb = new float[]{.91f,.97f,.94f,.88f};
        return f;
    }

    static void interiorOnly() {
        RoadFrame f = lanes();
        check(LaneDashes.hasDashes(f), "observed adjacent lanes");
        check(!LaneDashes.interior(f,0) && !LaneDashes.interior(f,3), "outside markings stay solid");
        check(LaneDashes.interior(f,1) && LaneDashes.interior(f,2), "both interior boundaries eligible");
        f.laneProb[0] = .55f;
        check(!LaneDashes.interior(f,1) && LaneDashes.interior(f,2), "uncertain neighbour on one side");
        f.laneY[3] = null;
        check(!LaneDashes.hasDashes(f), "missing adjacent geometry suppresses idle motion");
        f = lanes();
        f.laneX[0] = new float[]{0,4,8,13,17};
        f.laneY[0] = new float[]{5,5,5.6f,6.6f,7.4f};
        check(LaneDashes.interior(f,1), "independently sampled neighbour");
        f.laneY[0][3] = 2;
        check(!LaneDashes.interior(f,1), "crossing at neighbour sample");
        f = lanes();
        f.laneX[0] = new float[]{5,10,15};
        f.laneY[0] = new float[]{5,6,7};
        check(!LaneDashes.interior(f,1), "neighbour does not cover line start");
        f = lanes();
        f.freshVision = false;
        check(!LaneDashes.hasDashes(f), "repeated stale geometry");
        check(!LaneDashes.hasDashes(new RoadFrame()) && !LaneDashes.hasDashes(null), "empty frame");
    }

    public static void main(String[] args) {
        roadPhase();
        curvesAndClipping();
        invalidAndSparse();
        interiorOnly();
        System.out.println("lane dashes: road phase, curves, clipping and observed interior lanes passed");
    }
}
