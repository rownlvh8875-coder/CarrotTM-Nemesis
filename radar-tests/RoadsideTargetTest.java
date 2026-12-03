package kr.carrot.tmwidget;

public final class RoadsideTargetTest {
    private static void check(boolean expected, RoadFrame f, float x, float y, String label) {
        if (RoadsideTarget.outside(f, x, y) != expected) throw new AssertionError(label);
    }

    private static RoadFrame road() {
        RoadFrame f = new RoadFrame();
        f.freshVision = true;
        float[] x = {0, 8, 16, 24};
        f.pathX = x;
        f.pathY = new float[]{0, 1, 4, 9};
        f.edgeX = new float[][]{x, x};
        f.edgeY = new float[][]{{6, 7, 10, 15}, {-6, -5, -2, 3}};
        f.edgeStd = new float[]{.3f, .4f};
        f.laneX = new float[][]{x, x, x, x};
        f.laneY = new float[][]{{5, 6, 9, 14}, {2, 3, 6, 11}, {-2, -1, 2, 7}, {-5, -4, -1, 4}};
        f.laneProb = new float[]{.9f, .9f, .9f, .9f};
        return f;
    }

    public static void main(String[] args) {
        RoadFrame f = road();
        check(false, f, 20, 10, "left neighbor inside a curved road");
        check(false, f, 24, 5, "right neighbor on a curve crossing ego Y=0");
        check(true, f, 20, 14, "left of interpolated road edge");
        check(true, f, 24, 1, "right roadside on curve, still positive Y");
        check(false, f, 16, 10.7f, "within edge uncertainty");
        check(false, f, 30, 24, "outside the observed range");
        check(false, f, -2, -10, "rear track");
        f.edgeStd[0] = Float.POSITIVE_INFINITY;
        check(false, f, 16, 14, "uncertain near-side edge");
        check(true, f, 16, -5, "only relevant edge needs confidence");
        f.edgeY[1] = new float[]{-3, -2, 1, 6};
        check(false, f, 16, -6, "road edge contradicts reliable outer lane");
        f.edgeX = new float[0][];
        check(false, f, 16, 14, "lane lines alone cannot mark the edge of the road");
        f = road();
        f.freshVision = false;
        check(false, f, 16, 14, "frozen vision");
        f = road();
        f.edgeY[1] = f.edgeY[0];
        check(false, f, 16, 14, "crossed road edges");
        f = road();
        f.edgeX[0] = new float[]{0, 22};
        f.edgeY[0] = new float[]{6, 12};
        check(false, f, 16, 19, "gap in camera coverage");
        f = SimFrames.at(8);
        if (f.others.length != 6) throw new AssertionError("mixed simulation");
        for (int i = 0; i < 3; i++)
            check(i == 2, f, f.others[2*i], f.others[2*i+1], "sim track " + i);
        check(false, f, f.leadX, f.leadY, "sim lead stays a vehicle");
        System.out.println("PASS roadside markers: curves, both sides, adjacent lanes, stale/uncertain edges, mixed simulation");
    }
}
