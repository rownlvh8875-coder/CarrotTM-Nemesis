package kr.carrot.tmwidget;

/** Local demo that exercises the same ground geometry as the live renderer. */
public final class SimFrames {
    private static final int SAMPLES = 36;
    private static final float[] DISTANCES = new float[SAMPLES];
    private static final float[][] LANE_DISTANCES = {DISTANCES, DISTANCES, DISTANCES, DISTANCES};
    private static final float[] CONFIDENCE = {.82f, .99f, .99f, .82f};

    static {
        for (int i = 0; i < SAMPLES; i++) DISTANCES[i] = 110f * i / (SAMPLES - 1);
    }

    private SimFrames() {}

    private static double pulse(double time, double start, double duration) {
        if (time <= start || time >= start + duration) return 0;
        double sine = Math.sin(Math.PI * (time - start) / duration);
        return sine * sine;
    }

    public static RoadFrame at(double seconds) {
        if (Double.isNaN(seconds) || Double.isInfinite(seconds)) seconds = 0;
        double t = (seconds % 46 + 46) % 46;
        double curve = .0033 * pulse(t, 5, 18) - .0024 * pulse(t, 23, 17);
        double approach = pulse(t, 18, 25);
        RoadFrame frame = new RoadFrame();
        frame.speedKph = (int) Math.round(54 + 6 * pulse(t, 1, 17) - 15 * approach);
        frame.limitKph = 60;
        frame.pathX = DISTANCES;
        frame.pathY = new float[SAMPLES];
        frame.laneX = LANE_DISTANCES;
        frame.laneY = new float[LANE_DISTANCES.length][SAMPLES];
        frame.laneProb = CONFIDENCE;
        for (int i = 0; i < SAMPLES; i++) {
            float x = DISTANCES[i];
            float y = (float) (curve * x * x);
            frame.pathY[i] = y;
            for (int lane = 0; lane < frame.laneY.length; lane++) {
                frame.laneY[lane][i] = y + (1.5f - lane) * 3.55f;
            }
        }
        frame.leadX = (float) (47 - 34 * approach);
        frame.leadY = (float) (curve * frame.leadX * frame.leadX);
        return frame;
    }
}
