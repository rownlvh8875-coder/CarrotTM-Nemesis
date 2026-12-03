package kr.carrot.tmwidget;

import java.time.Instant;

public final class ReflectorPostsTest {
    private static final float[] X = {0, 9, 18, 27, 36, 45, 54, 63, 72, 81, 90, 99, 108};

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static RoadFrame road() {
        RoadFrame f = new RoadFrame();
        f.freshVision = true;
        f.pathX = X;
        f.pathY = new float[X.length];
        f.edgeX = new float[][]{X, X};
        f.edgeY = new float[2][X.length];
        for (int i = 0; i < X.length; i++) {
            // Bends across ego Y=0. Both sides use their local edge at the post's range.
            float center = X[i] * .5f;
            f.pathY[i] = center;
            f.edgeY[0][i] = center + 6f;
            f.edgeY[1][i] = center - 5f;
        }
        f.edgeStd = new float[]{.25f, .35f};
        return f;
    }

    private static boolean contains(ReflectorPosts p, float x, float y) {
        for (int i = 0; i < p.count; i++) {
            if (Math.abs(p.x[i]-x) < .0001f && Math.abs(p.y[i]-y) < .0001f) return true;
        }
        return false;
    }

    private static void geometry() {
        RoadFrame f = road();
        ReflectorPosts p = new ReflectorPosts();
        check(ReflectorPosts.eligible(f), "fresh observed edges can animate");
        p.sample(f, 0);
        check(p.count == 12 && contains(p, 18, 15.5f) && contains(p, 18, 3.5f)
                && contains(p, 108, 60.5f), "posts at 18 m stations, half a metre outboard");
        p.sample(f, 5);
        check(p.count == 12 && contains(p, 13, 13f) && contains(p, 31, 10f),
                "five metres of travel moves each station five metres closer on the measured bend");
        p.sample(f, 18_000_000_005.0);
        check(p.count == 12 && contains(p, 13, 13f), "spacing survives wraps and long elapsed distance");

        f.edgeStd[0] = Float.POSITIVE_INFINITY;
        p.sample(f, 0);
        check(p.count == 6 && contains(p, 18, 3.5f), "uncertain left side drops independently");
        f.edgeX[1] = new float[]{0, 9, 30, 39};
        f.edgeY[1] = new float[]{-5, -.5f, 10, 14.5f};
        p.sample(f, 0);
        check(p.count == 1 && contains(p, 36, 12.5f), "omit wide sample gap and stop at observed range");
        f.freshVision = false;
        check(!ReflectorPosts.eligible(f), "stale geometry cannot wake renderer");
        p.sample(f, 0);
        check(p.count == 0, "cached geometry cannot outlive vision freshness");

        f = road();
        f.edgeY[1] = f.edgeY[0];
        p.sample(f, 0);
        check(p.count == 0, "crossed edges cannot bound the observed path");
        f = road();
        f.edgeY[0] = f.pathY;
        f.edgeStd[1] = Float.NaN;
        p.sample(f, 0);
        check(p.count == 0, "zero-width and unknown edges omitted");
        f = road();
        for (int i = 0; i < X.length; i++) f.edgeY[0][i] = f.pathY[i] + 40;
        f.edgeStd[1] = -.1f;
        p.sample(f, 0);
        check(p.count == 0, "implausibly wide and invalid deviations omitted");
        f = road();
        f.laneX = new float[][]{X};
        f.laneY = new float[][]{f.edgeY[0].clone()};
        for (int i = 0; i < X.length; i++) f.laneY[0][i]++;
        f.laneProb = new float[]{.9f};
        p.sample(f, 0);
        check(p.count == 6 && contains(p, 18, 3.5f), "reliable lane beyond an edge suppresses that side");
        f.laneX = null;
        p.sample(f, 0);
        check(p.count == 12, "missing optional lane vectors leave independent measured edges usable");
        f.edgeX = new float[][]{{120, 125}, {120, 125}};
        f.edgeY = new float[][]{{6, 7}, {-6, -7}};
        check(!ReflectorPosts.eligible(f), "no overlap in the visible forward range");
        f.edgeX = new float[0][];
        p.sample(f, 0);
        check(p.count == 0, "path and lane alone never synthesize an edge");
    }

    private static void night() {
        long morning = Instant.parse("2026-06-21T02:00:00Z").toEpochMilli();
        long midnight = Instant.parse("2026-06-21T15:00:00Z").toEpochMilli();
        NavInfo.Builder fix = new NavInfo.Builder();
        fix.source = NavInfo.BRIDGE;
        fix.position = true;
        fix.latitude = 37.5665;
        fix.longitude = 126.978;
        NavInfo seoul = fix.build();
        ReflectorPosts p = new ReflectorPosts();
        check(!p.night(seoul, morning) && p.night(seoul, midnight), "solar night at recorded fix and UTC");
        check(!p.night(NavInfo.EMPTY, midnight + 3000), "missing fix clears prior night immediately");
        check(!p.night(seoul, -1), "missing replay UTC uses neutral reflectors");
        check(!p.night(seoul, morning), "replay restart into daylight");
    }

    public static void main(String[] args) {
        geometry();
        night();
        System.out.println("PASS reflector spacing, measured boundaries, independent confidence and solar night");
    }
}
