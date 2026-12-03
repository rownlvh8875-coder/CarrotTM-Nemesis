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

    private float rasterTolerance = .30f;

    // Called when a camera change already requires the tile to be rasterized.
    void setProjection(float focal, float distance) {
        // Convert 0.9 display pixels at the near side of the ego into degree-metres.
        rasterTolerance = (float)Math.toDegrees(.9f * Math.max(.65f, distance-3f) / focal);
        pitch = filteredPitch;
        roll = filteredRoll;
    }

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
                // A sprung vertex can be at most 2.95 m from the pitch axis and
                // 2.05 m from the roll axis. Reuse the tile for subpixel changes.
                float error = 2.95f*Math.abs(filteredPitch-pitch) + 2.05f*Math.abs(filteredRoll-roll);
                if (error >= rasterTolerance || boundary(pitch, filteredPitch) || boundary(roll, filteredRoll)) {
                    pitch = filteredPitch;
                    roll = filteredRoll;
                }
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

    private static float clamp(float angle) {
        return Math.abs(angle) < .002f ? 0 : Math.max(-2f, Math.min(2f, angle));
    }

    private static float approach(float from, float to, float blend) {
        return Math.abs(to-from) < .002f ? to : from + blend*(to-from);
    }

    private static boolean boundary(float displayed, float filtered) {
        return displayed != filtered && (filtered == 0 || Math.abs(filtered) == 2f);
    }
}
