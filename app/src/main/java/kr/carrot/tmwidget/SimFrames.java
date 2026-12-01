package kr.carrot.tmwidget;

/** Local demo. Each 46-second loop approaches a right fork and a signalized intersection. */
public final class SimFrames {
    private static final int SAMPLES = 36;
    private static final float WIDTH = 3.55f;
    private static final float[] DISTANCES = new float[SAMPLES];
    private static final float[][] LANE_DISTANCES = {DISTANCES, DISTANCES, DISTANCES, DISTANCES};
    private static final float[] CONFIDENCE = {.82f, .99f, .99f, .82f};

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

    public static RoadFrame at(double seconds) {
        if (Double.isNaN(seconds) || Double.isInfinite(seconds)) seconds = 0;
        double t = (seconds % 46 + 46) % 46;
        double braking = Math.min(10, Math.max(0, t - 22));
        double starting = Math.min(8, Math.max(0, t - 36));
        double speed = 10 - braking + 1.25 * starting;
        // Integral of the speed profile. The ego stops behind a lead car, 14 m from the signal.
        double signalDistance = 14 + 10*Math.max(0, 22-t) + .5*(10-braking)*(10-braking)
                - .625*starting*starting - 10*Math.max(0, t-44);
        double shift = smooth((t - 10)/4) - smooth((t - 19)/4);
        double curve = -.0027 * pulse(t, 4, 17) + .0016 * pulse(t, 19, 13);
        RoadFrame f = new RoadFrame();
        f.speedKph = (int) Math.round(speed * 3.6);
        f.limitKph = 50;
        f.pathX = DISTANCES;
        f.pathY = new float[SAMPLES];
        f.laneX = LANE_DISTANCES;
        f.laneY = new float[LANE_DISTANCES.length][SAMPLES];
        f.laneProb = CONFIDENCE;
        for (int i = 0; i < SAMPLES; i++) {
            float x = DISTANCES[i];
            float y = (float) (curve * x * x);
            f.pathY[i] = y;
            for (int lane = 0; lane < f.laneY.length; lane++) {
                f.laneY[lane][i] = y + (float) (1.5 - lane + shift) * WIDTH;
            }
        }
        if (t < 18) f.leadX = 36;
        else if (t < 36) f.leadX = (float) (8 + 28 * (signalDistance - 14) / 90);
        else f.leadX = (float) (8 + 28 * smooth((t-36) / 10));
        f.leadY = (float) (curve * f.leadX * f.leadX);
        f.leadSource = RoadFrame.MODEL;

        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.SIM;
        nav.roadCount = 3;
        nav.egoLane = shift < .28 ? 2 : shift > .72 ? 3 : 0;
        if (t < 18) {
            nav.road = "모의 순환로";
            nav.turn = "우측 분기";
            nav.turnM = nav.junctionM = nav.laneM = (int) Math.round(10 * (18-t));
            nav.guideCount = 3;
            nav.recommendedMask = 1 << 2;
        } else {
            nav.road = "모의 교차로";
            if (signalDistance >= 0) {
                nav.turn = "직진";
                nav.turnM = nav.junctionM = nav.signalM = (int) Math.round(signalDistance);
                nav.signalPresent = true;
                nav.lampKnown = t >= 26;
                nav.lampMask = !nav.lampKnown ? 0 : t < 36 ? NavInfo.RED : NavInfo.GREEN;
            }
        }
        f.nav = nav.build();
        return f;
    }
}
