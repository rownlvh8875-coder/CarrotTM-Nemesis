package kr.carrot.tmwidget;

/** Display-only suspension response in vehicle axes. Positive pitch lifts the nose;
 * positive roll lifts the left side on a left bend. Sample time is drive/replay time. */
final class EgoBodyMotion {
    private static final int STEP_MS = 80;
    private static final float RESPONSE_MS = 220f;
    private long lastStep = -1;
    private float filteredPitch, filteredRoll;
    float pitch, roll;
    private float[] pathX, pathY;
    private float curvature;

    boolean sample(RoadFrame frame, float speedMps, long time, boolean discontinuity) {
        float oldPitch = pitch, oldRoll = roll;
        long dt = time - lastStep;
        if (frame == null || !(speedMps > 0 && speedMps < 100) || discontinuity
                || lastStep < 0 || dt < 0 || dt > 650) {
            lastStep = time;
            filteredPitch = filteredRoll = pitch = roll = 0;
            pathX = pathY = null;
            return oldPitch != 0 || oldRoll != 0;
        }

        if (pathX != frame.pathX || pathY != frame.pathY) {
            pathX = frame.pathX;
            pathY = frame.pathY;
            curvature = curvature(pathX, pathY);
        }
        boolean hasAccel = frame.motionAccelMps2 >= -15f && frame.motionAccelMps2 <= 15f;
        boolean hasBend = frame.freshVision && !Float.isNaN(curvature);
        if (!hasAccel) filteredPitch = pitch = 0;
        if (!hasBend) filteredRoll = roll = 0;
        if (dt >= STEP_MS) {
            lastStep = time;
            float targetPitch = hasAccel ? clamp(.70f * frame.motionAccelMps2) : 0;
            float targetRoll = hasBend ? clamp(.65f * curvature * speedMps * speedMps) : 0;
            if (filteredPitch != targetPitch || filteredRoll != targetRoll) {
                float blend = (float)(1 - Math.exp(-dt / RESPONSE_MS));
                filteredPitch = approach(filteredPitch, targetPitch, blend);
                filteredRoll = approach(filteredRoll, targetRoll, blend);
                pitch = rasterAngle(pitch, filteredPitch);
                roll = rasterAngle(roll, filteredRoll);
            }
        }
        return pitch != oldPitch || roll != oldRoll;
    }

    // Signed curvature of the circle through three measured near-field points.
    // Off-centre and angled straight paths yield zero. Missing coverage yields NaN.
    private static float curvature(float[] x, float[] y) {
        float a = LaneEstimator.at(x, y, 3f, 10f);
        float b = LaneEstimator.at(x, y, 9f, 10f);
        float c = LaneEstimator.at(x, y, 15f, 10f);
        double u = b-a, v = c-b, chord = c-a;
        return (float)(12 * (v-u) / Math.sqrt((36+u*u)*(36+v*v)*(144+chord*chord)));
    }

    private static float clamp(float angle) { return Math.max(-2f, Math.min(2f, angle)); }

    private static float approach(float from, float to, float blend) {
        return Math.abs(to-from) < .002f ? to : from + blend*(to-from);
    }

    // 1/8-degree bins with hysteresis keep small input noise off the CPU raster path.
    private static float rasterAngle(float current, float measured) {
        return Math.abs(measured-current) < .10f ? current : Math.round(measured*8f)/8f;
    }
}
