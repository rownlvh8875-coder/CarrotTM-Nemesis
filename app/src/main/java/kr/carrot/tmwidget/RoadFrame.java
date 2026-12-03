package kr.carrot.tmwidget;

import java.util.Arrays;

/** A single display observation. Published live frames and their arrays are read-only.
 * X is forward and Y is left, both in metres. */
public final class RoadFrame {
    private static final float[] EMPTY = new float[0];
    private static final float[][] NO_LINES = new float[0][];
    static final int NONE = 0, MODEL = 1, RADAR = 2;
    static final int BRAKE_LIGHTS = 1, BLINK_LEFT = 2, BLINK_RIGHT = 4, BLIND_LEFT = 8, BLIND_RIGHT = 16;
    // Only current, wire-validated signals reach the renderer. Zero draws no effects.
    int carSignals;

    public int speedKph = -1;
    // Unrounded physical vEgo for display motion; absent after one second without a sample.
    float motionSpeedMps = Float.NaN;
    int motionEpoch;
    public int limitKph = -1;
    // Display bands from observed longitudinal acceleration, never a brake or engagement signal.
    int decelLevel;
    float motionAccelMps2 = Float.NaN; // signed carState.aEgo, NaN when missing or stale
    static final int LEAD_YELLOW = 1, LEAD_RED = 2, LEAD_FCW = 3;
    int leadCue, leadTrackId = -1;
    int displayTurnM = -1;
    int guidanceState;

    public float[] pathX = EMPTY;
    public float[] pathY = EMPTY;
    public float[][] laneX = NO_LINES;
    public float[][] laneY = NO_LINES;
    public float[] laneProb = EMPTY;
    public float[][] edgeX = NO_LINES, edgeY = NO_LINES;
    boolean freshVision;
    public float[] edgeStd = EMPTY;
    NavInfo nav = NavInfo.EMPTY;
    NavInfo heldCard = NavInfo.EMPTY;
    Scenery scenery = Scenery.EMPTY;

    public float leadX = Float.NaN;
    public float leadY = Float.NaN;
    int leadSource = NONE;
    /** Other radar observations, packed {x0, y0, x1, y1, ...}; never includes the lead above. */
    float[] others = RadarTargets.NONE;

    public RoadFrame() {}

    RoadFrame(RoadFrame original) {
        speedKph = original.speedKph;
        motionSpeedMps = original.motionSpeedMps;
        motionEpoch = original.motionEpoch;
        carSignals = original.carSignals;
        limitKph = original.limitKph;
        decelLevel = original.decelLevel;
        motionAccelMps2 = original.motionAccelMps2;
        leadCue = original.leadCue;
        leadTrackId = original.leadTrackId;
        displayTurnM = original.displayTurnM;
        guidanceState = original.guidanceState;
        pathX = original.pathX;
        pathY = original.pathY;
        laneX = original.laneX;
        laneY = original.laneY;
        laneProb = original.laneProb;
        edgeX = original.edgeX;
        edgeY = original.edgeY;
        edgeStd = original.edgeStd;
        freshVision = original.freshVision;
        leadX = original.leadX;
        leadY = original.leadY;
        leadSource = original.leadSource;
        others = original.others;
        nav = original.nav;
        heldCard = original.heldCard;
        scenery = original.scenery;
    }

    static int decelerationBand(float acceleration) {
        if (!(acceleration >= -15f && acceleration <= -.65f)) return 0;
        return acceleration <= -1.6f ? 2 : 1;
    }

    static int approachCue(float range, float relativeSpeed) {
        if (!(range > 0 && range <= 200 && relativeSpeed >= -100 && relativeSpeed < -3)) return 0;
        float seconds = range / -relativeSpeed;
        return seconds < 2 ? LEAD_RED : seconds < 4 ? LEAD_YELLOW : 0;
    }

    boolean visibleLead() {
        return leadX > 0 && leadX <= 150 && Math.abs(leadY) <= 40;
    }

    static boolean sameGeometry(RoadFrame a, RoadFrame b) {
        return Arrays.equals(a.pathX, b.pathX) && Arrays.equals(a.pathY, b.pathY)
                && Arrays.equals(a.laneProb, b.laneProb) && Arrays.deepEquals(a.laneX, b.laneX)
                && Arrays.deepEquals(a.laneY, b.laneY) && Arrays.equals(a.edgeStd, b.edgeStd)
                && Arrays.deepEquals(a.edgeX, b.edgeX) && Arrays.deepEquals(a.edgeY, b.edgeY);
    }
}
