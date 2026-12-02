package kr.carrot.tmwidget;

public final class AdjacentLaneCueTest {
    private static final float[] X = {0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24};

    public static void main(String[] args) {
        AdjacentLaneCue cue = new AdjacentLaneCue();
        RoadFrame frame = frame();
        frame.nav = guide(3, 2, 4, 28);
        int direction = AdjacentLaneCue.direction(frame);
        check(direction == AdjacentLaneCue.RIGHT && cue.sample(frame, direction, 20), "confident right neighbour");
        check(cue.left[0] < 0 && cue.right[0] < cue.left[0], "right strip follows the right edge of the ego lane");
        float center = cue.lateralAt(11, 0);
        check(center < -3 && cue.lateralAt(11, -.9f) < center, "arrow can be aimed toward the right within the observed strip");
        frame.nav = guide(3, 2, 1, 28);
        direction = AdjacentLaneCue.direction(frame);
        check(direction == AdjacentLaneCue.LEFT && cue.sample(frame, direction, 20), "confident left neighbour");
        check(cue.right[0] > 0 && cue.lateralAt(11, .9f) > cue.lateralAt(11, 0), "left strip and arrow mirror");

        frame.carSignals = RoadFrame.BLIND_RIGHT;
        check(AdjacentLaneCue.direction(frame) == AdjacentLaneCue.LEFT, "other side warning leaves cue visible");
        frame.carSignals = RoadFrame.BLIND_LEFT;
        check(AdjacentLaneCue.direction(frame) == 0 && frame.nav.recommendedMask == 1,
                "warning takes priority over the left road arrow, card keeps route guidance");
        frame.nav = guide(3, 2, 4, 28);
        frame.carSignals = RoadFrame.BLIND_RIGHT | RoadFrame.BLINK_RIGHT;
        check(AdjacentLaneCue.direction(frame) == 0, "no right road arrow during right warning");
        frame.carSignals = 0;
        check(AdjacentLaneCue.direction(frame) == AdjacentLaneCue.RIGHT, "restore arrow when warning clears");

        for (NavInfo absent : new NavInfo[]{guide(5, 2, 8, 28), guide(3, 2, 2|4, 28), guide(3, 2, 1|4, 28),
                guide(3, 0, 4, 28), guide(3, 2, 4, 41), guide(3, 2, 4, 9)}) {
            frame.nav = absent;
            check(AdjacentLaneCue.direction(frame) == 0, "no distant, ambiguous, unconfirmed or late cue");
        }
        frame.nav = guide(3, 2, 4, 28);
        for (int state : new int[]{GuidanceDisplay.HOLD, GuidanceDisplay.LOST, GuidanceDisplay.OFF_ROUTE, GuidanceDisplay.WAITING}) {
            frame.guidanceState = state;
            check(AdjacentLaneCue.direction(frame) == 0, "non-guiding state hides the cue");
        }
        frame.guidanceState = GuidanceDisplay.GUIDING;
        frame.laneProb[3] = .5f;
        check(AdjacentLaneCue.direction(frame) == 0, "outer boundary must be confident");
        frame.laneProb[3] = .95f;
        frame.laneY[3][8] -= 2f;
        check(!cue.sample(frame, AdjacentLaneCue.RIGHT, 20), "diverging boundaries cannot paint a candidate lane");
        frame = frame();
        frame.laneX[3] = new float[]{0, 2, 4, 12, 24};
        frame.laneY[3] = new float[]{-5.25f, -5.25f, -5.25f, -5.25f, -5.25f};
        check(!cue.sample(frame, AdjacentLaneCue.RIGHT, 20), "never paint through a gap in observations");
        frame = frame();
        frame.laneY[2][1] = -.3f;
        frame.laneY[2][0] = -.3f;
        check(!cue.sample(frame, AdjacentLaneCue.RIGHT, 20), "straddling the current lane boundary suppresses the cue");
        RoadFrame simulation = new RoadFrame(SimFrames.at(8));
        simulation.guidanceState = GuidanceDisplay.GUIDING;
        check(AdjacentLaneCue.direction(simulation) == AdjacentLaneCue.RIGHT
                && cue.sample(simulation, AdjacentLaneCue.RIGHT, 20), "simulation uses the same adjacent lane rules");
        System.out.println("PASS measured adjacent lane, both directions, visibility, age, and ambiguity gates");
    }

    private static RoadFrame frame() {
        RoadFrame f = new RoadFrame();
        f.guidanceState = GuidanceDisplay.GUIDING;
        f.laneX = new float[][] {X, X, X, X};
        f.laneY = new float[4][X.length];
        for (int line = 0; line < 4; line++) for (int i = 0; i < X.length; i++)
            f.laneY[line][i] = (1.5f - line) * 3.5f + .0005f * X[i] * X[i];
        f.laneProb = new float[] {.95f, .95f, .95f, .95f};
        return f;
    }

    private static NavInfo guide(int count, int ego, int mask, int metres) {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.COMMA;
        b.guideCount = b.roadCount = count;
        b.egoLane = ego;
        b.recommendedMask = mask;
        b.laneM = metres;
        return b.build();
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
