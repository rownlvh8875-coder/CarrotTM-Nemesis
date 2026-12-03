package kr.carrot.tmwidget;

/** Local orbit pose. All times are elapsed milliseconds, angles are degrees. */
final class AutoCamera {
    static final String SETTING = "automatic_camera";
    static final float DEFAULT_PITCH = 38f, DEFAULT_ZOOM = .41f;
    private static final int LOW_KPH = 30, HIGH_KPH = 80, SPEED_STEP_KPH = 5;
    // Chase view: the camera drops toward the road as speed rises so more of the road ahead and
    // the horizon stream past, instead of rising into a map-like overhead view.
    private static final float LOW_PITCH = 30f, HIGH_PITCH = 21f, MIN_PITCH = 16f;
    private static final float LOW_ZOOM = .51f, HIGH_ZOOM = .36f;
    private static final float TURN_LOWER_DEG = 5f, TURN_YAW_DEG = 22f;
    // Look into observed bends: degrees of yaw per m/s^2 of lateral acceleration, capped.
    private static final float CURVE_YAW_PER_MPS2 = 3f, CURVE_YAW_MAX = 9f, CURVE_DEADBAND = .6f, CURVE_STEP = 1.5f;
    // Camera lags on acceleration (car pulls away) and closes in under braking.
    private static final float SURGE_PER_MPS2 = .03f, SURGE_MAX = .07f, SURGE_DEADBAND = .5f, SURGE_STEP = .5f;
    private static final int FULL_TURN_M = 20;
    private static final float TURN_ENTRY_FRACTION = .08f;
    static final float PITCH_PER_SEC = 12f, YAW_PER_SEC = 16f, ZOOM_PER_SEC = .13f;
    // Reproject at most 12.5 times per second. Reuse cached layers between steps.
    static final long STEP_MS = 80;
    private static final long MAX_STEP_MS = 300, MANUAL_HOLD_MS = 10000;
    private static final float RESPONSE_SECONDS = .38f;

    float yaw, pitch = DEFAULT_PITCH, zoom = DEFAULT_ZOOM;
    long manualUntil;
    private long lastStep = -1;
    private boolean touching;
    private int speedBandKph = -1;
    private float[] curvePathX, curvePathY;
    private float pathCurvature = Float.NaN;

    void manualInput(long now, boolean gesture) {
        if (gesture) touching = true;
        manualUntil = now + MANUAL_HOLD_MS;
    }

    void endGesture(long now) {
        if (touching) {
            manualUntil = now + MANUAL_HOLD_MS;
            touching = false;
        }
    }

    void pause(long now) {
        endGesture(now);
        lastStep = -1;
        speedBandKph = -1;
    }

    /** Only continuous manual manipulation needs the renderer's reduced vehicle mesh. */
    boolean manualGestureActive() { return touching; }

    /** True when automatic tracking changed the pose. Active excludes the P-gear view. */
    boolean sample(boolean active, RoadFrame frame, int fallbackKph, long now) {
        if (!active || touching || now < manualUntil || lastStep < 0 || now < lastStep) {
            lastStep = now;
            return false;
        }
        long elapsed = now - lastStep;
        if (elapsed < STEP_MS) return false;
        lastStep = now;

        int speed = speedBand(frame != null && frame.speedKph >= 0 ? frame.speedKph : fallbackKph);
        float targetPitch = DEFAULT_PITCH, targetZoom = DEFAULT_ZOOM;
        if (speed >= 0) {
            float t = Math.min(1f, Math.max(0f, (speed - LOW_KPH) / (float) (HIGH_KPH - LOW_KPH)));
            t = t * t * (3f - 2f * t);
            targetPitch = LOW_PITCH + (HIGH_PITCH - LOW_PITCH) * t;
            targetZoom = LOW_ZOOM + (HIGH_ZOOM - LOW_ZOOM) * t;
        }
        float turn = turnAmount(frame);
        // OrbitRenderer.cameraX = -sin(yaw)*forward - cos(yaw)*left.
        // Positive yaw therefore centers a point to the vehicle's right.
        float targetYaw = turn * TURN_YAW_DEG;
        targetPitch -= Math.abs(turn) * TURN_LOWER_DEG;
        if (speed >= 0) {
            targetYaw = Math.max(-TURN_YAW_DEG, Math.min(TURN_YAW_DEG, targetYaw + curveYaw(frame)));
            targetZoom *= 1f - surge(frame);
            targetPitch = Math.max(MIN_PITCH, targetPitch);
        }
        if (pitch == targetPitch && zoom == targetZoom && yaw == targetYaw) return false;

        float seconds = Math.min(elapsed, MAX_STEP_MS) / 1000f;
        float blend = (float) (1 - Math.exp(-seconds / RESPONSE_SECONDS));
        // Choose the shortest arc from any manually selected orbit angle.
        float fromYaw = targetYaw + ((yaw - targetYaw + 540f) % 360f) - 180f;
        yaw = approach(fromYaw, targetYaw, YAW_PER_SEC * seconds, blend, .08f);
        pitch = approach(pitch, targetPitch, PITCH_PER_SEC * seconds, blend, .04f);
        zoom = approach(zoom, targetZoom, ZOOM_PER_SEC * seconds, blend, .0004f);
        return true;
    }

    /** Quantized look-into-bend yaw; zero without fresh vision so steady cruising stays still. */
    private float curveYaw(RoadFrame frame) {
        if (frame == null || !frame.freshVision || !(frame.motionSpeedMps > 3f)) return 0;
        if (curvePathX != frame.pathX || curvePathY != frame.pathY) {
            curvePathX = frame.pathX;
            curvePathY = frame.pathY;
            pathCurvature = EgoBodyMotion.curvature(curvePathX, curvePathY);
        }
        if (Float.isNaN(pathCurvature)) return 0;
        // Y is left, so a right bend has negative curvature; positive yaw looks right.
        float lateral = pathCurvature * frame.motionSpeedMps * frame.motionSpeedMps;
        return quantize(-lateral * CURVE_YAW_PER_MPS2, CURVE_DEADBAND * CURVE_YAW_PER_MPS2, CURVE_STEP, CURVE_YAW_MAX);
    }

    /** Fraction the camera falls back (positive) or closes in (negative) with carState.aEgo. */
    private static float surge(RoadFrame frame) {
        if (frame == null || !(frame.motionAccelMps2 >= -15f && frame.motionAccelMps2 <= 15f)) return 0;
        float accel = quantize(frame.motionAccelMps2, SURGE_DEADBAND, SURGE_STEP, SURGE_MAX / SURGE_PER_MPS2);
        return accel * SURGE_PER_MPS2;
    }

    // Deadband, then whole steps, so sensor noise does not keep the pose (and the car tile) redrawing.
    private static float quantize(float value, float deadband, float step, float max) {
        if (Math.abs(value) < deadband) return 0;
        float stepped = Math.round(value / step) * step;
        return Math.max(-max, Math.min(max, stepped));
    }

    private int speedBand(int measuredKph) {
        if (measuredKph < 0) {
            speedBandKph = -1;
        } else {
            int speed = Math.max(LOW_KPH, Math.min(HIGH_KPH, measuredKph));
            // The nearest 5 km/h band is sticky until the next band's center is reached.
            // Oscillation across the midpoint (e.g. 62/63) therefore leaves the pose settled.
            if (speedBandKph < 0 || Math.abs(speed - speedBandKph) >= SPEED_STEP_KPH) {
                speedBandKph = (speed + SPEED_STEP_KPH / 2) / SPEED_STEP_KPH * SPEED_STEP_KPH;
            }
        }
        return speedBandKph;
    }

    private static float approach(float from, float to, float maxStep, float blend, float epsilon) {
        float gap = to - from;
        if (Math.abs(gap) <= Math.min(epsilon, maxStep)) return to;
        return from + Math.max(-maxStep, Math.min(maxStep, gap * blend));
    }

    private static float turnAmount(RoadFrame frame) {
        if (frame == null || frame.guidanceState != GuidanceDisplay.GUIDING
                || frame.nav.suppressManeuver || frame.nav.turnM <= 0) return 0;
        int metres = frame.displayTurnM >= 0 ? frame.displayTurnM : frame.nav.turnM;
        if (metres <= 0 || metres > GuidanceDisplay.NEAR_TURN_M) return 0;
        float t = Math.min(1f, (GuidanceDisplay.NEAR_TURN_M - metres)
                / (float) (GuidanceDisplay.NEAR_TURN_M - FULL_TURN_M));
        float strength = TURN_ENTRY_FRACTION + (1f - TURN_ENTRY_FRACTION) * t * t * (3f - 2f * t);
        return turnSide(frame.nav) * strength;
    }

    private static int turnSide(NavInfo nav) {
        switch (nav.turnClass) {
            case NavInfo.TURN_LEFT: case NavInfo.TURN_EXIT_LEFT: return -1;
            case NavInfo.TURN_RIGHT: case NavInfo.TURN_EXIT_RIGHT: return 1;
            case -1: break;
            default: return 0;
        }
        // Compact guidance and simulator frames can carry just the maneuver label.
        String label = NavInfo.maneuverLabel(nav.turn);
        switch (label) {
            case "좌회전": case "급좌회전": case "완만한 좌회전": case "좌측 분기": case "왼쪽 연결로": return -1;
            case "우회전": case "급우회전": case "완만한 우회전": case "우측 분기": case "오른쪽 연결로": return 1;
            default:
                if (label.equalsIgnoreCase("left") || label.equalsIgnoreCase("turn left")
                        || label.equalsIgnoreCase("slight left") || label.equalsIgnoreCase("keep left")) return -1;
                if (label.equalsIgnoreCase("right") || label.equalsIgnoreCase("turn right")
                        || label.equalsIgnoreCase("slight right") || label.equalsIgnoreCase("keep right")) return 1;
                return 0;
        }
    }
}
