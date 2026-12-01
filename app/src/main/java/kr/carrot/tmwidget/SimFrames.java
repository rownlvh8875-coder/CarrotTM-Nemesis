package kr.carrot.tmwidget;

/** Local demo. Each 46-second loop approaches a right fork and a signalized intersection. */
public final class SimFrames {
    private static final int SAMPLES = 36;
    private static final float WIDTH = 3.55f;
    private static final float[] DISTANCES = new float[SAMPLES];
    private static final float[][] LANE_DISTANCES = {DISTANCES, DISTANCES, DISTANCES, DISTANCES};
    private static final float[] CONFIDENCE = {.82f, .99f, .99f, .82f};
    private static RoadFrame previous;
    private static double lastTime = Double.NaN, lastCurve, lastShift;

    static {
        for (int i = 0; i < SAMPLES; i++) DISTANCES[i] = 110f * i / (SAMPLES - 1);
    }

    private SimFrames() {}

    private static double smooth(double phase) {
        double t = Math.max(0, Math.min(1, phase));
        return t * t * (3 - 2 * t);
    }

    private static double pulse(double time, double start, double duration) {
        if (time <= start || time >= start + duration) return 0;
        double sine = Math.sin(Math.PI * (time - start) / duration);
        return sine * sine;
    }

    /** Each returned observation and its geometry remain read-only, even across render threads. */
    public static synchronized RoadFrame at(double seconds) {
        if (Double.isNaN(seconds) || Double.isInfinite(seconds)) seconds = 0;
        double t = (seconds % 46 + 46) % 46;
        if (t == lastTime) return previous;
        double braking = Math.min(10, Math.max(0, t - 22));
        double starting = Math.min(8, Math.max(0, t - 36));
        double speed = 10 - braking + 1.25 * starting;
        // Integral of the speed profile. The ego stops behind a lead car, 14 m from the signal.
        double signalDistance = 14 + 10*Math.max(0, 22-t) + .5*(10-braking)*(10-braking)
                - .625*starting*starting - 10*Math.max(0, t-44);
        double shift = smooth((t - 10)/4) - smooth((t - 19)/4);
        double curve = -.0027 * pulse(t, 4, 17) + .0016 * pulse(t, 19, 13);
        int speedKph = (int) Math.round(speed * 3.6);
        float leadX;
        if (t < 18) leadX = 36;
        else if (t < 36) leadX = (float) (8 + 28 * (signalDistance - 14) / 90);
        else leadX = (float) (8 + 28 * smooth((t-36) / 10));
        if (t >= 13 && t < 14.6) leadX = Float.NaN;
        NavInfo nav = navigation(t, shift, signalDistance);
        boolean samePath = previous != null && curve == lastCurve;
        boolean sameLanes = samePath && shift == lastShift;
        lastTime = t;
        if (sameLanes && Float.compare(previous.leadX, leadX) == 0 && previous.speedKph == speedKph
                && previous.nav == nav) return previous;

        RoadFrame f = new RoadFrame();
        f.speedKph = speedKph;
        f.limitKph = 50;
        f.pathX = DISTANCES;
        if (samePath) {
            f.pathY = previous.pathY;
        } else {
            f.pathY = new float[SAMPLES];
            for (int i = 0; i < SAMPLES; i++) {
                float x = DISTANCES[i];
                f.pathY[i] = (float) (curve * x * x);
            }
        }
        f.laneX = LANE_DISTANCES;
        f.laneProb = CONFIDENCE;
        if (sameLanes) {
            f.laneY = previous.laneY;
        } else {
            f.laneY = new float[LANE_DISTANCES.length][SAMPLES];
            for (int lane = 0; lane < f.laneY.length; lane++) {
                float offset = (float) (1.5 - lane + shift) * WIDTH;
                for (int i = 0; i < SAMPLES; i++) f.laneY[lane][i] = f.pathY[i] + offset;
            }
        }
        // The demo briefly loses its lead observation to show the exit transition.
        f.leadX = leadX;
        f.leadY = (float) (curve * f.leadX * f.leadX);
        f.leadSource = Float.isNaN(f.leadX) ? RoadFrame.NONE : RoadFrame.MODEL;
        f.nav = nav;
        previous = f;
        lastCurve = curve;
        lastShift = shift;
        return f;
    }

    private static NavInfo navigation(double t, double shift, double signalDistance) {
        int egoLane = shift < .28 ? 2 : shift > .72 ? 3 : 0;
        boolean fork = t < 18;
        int distance = fork ? (int) Math.round(10 * (18 - t))
                : signalDistance >= 0 ? (int) Math.round(signalDistance) : -1;
        int lamp = !fork && distance >= 0 && t >= 26 ? (t < 36 ? NavInfo.RED : NavInfo.GREEN) : 0;
        int remainingM = 12400 - 10 * (int) t;
        int remainingSec = 1120 - (int) t;
        if (previous != null) {
            NavInfo nav = previous.nav;
            if (nav.egoLane == egoLane && nav.guideCount == (fork ? 3 : 0)
                    && nav.turnM == distance && nav.lampMask == lamp && nav.remainingM == remainingM) return nav;
        }

        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.SIM;
        nav.remainingM = remainingM;
        nav.remainingSec = remainingSec;
        nav.roadCount = 3;
        nav.egoLane = egoLane;
        if (fork) {
            nav.road = "모의 순환로";
            nav.turn = "우측 분기";
            nav.turnM = nav.junctionM = nav.laneM = distance;
            nav.nearDirection = "시청 방면";
            nav.farDirection = "광화문 방면";
            nav.nextTurn = "좌회전 · 모의 교차로";
            nav.nextTurnM = 120;
            nav.guideCount = 3;
            nav.recommendedMask = 1 << 2;
        } else {
            nav.road = "모의 교차로";
            if (distance >= 0) {
                nav.turn = "직진";
                nav.turnM = nav.junctionM = nav.signalM = distance;
                nav.signalPresent = true;
                nav.lampKnown = lamp != 0;
                nav.lampMask = lamp;
            }
        }
        return nav.build();
    }
}
