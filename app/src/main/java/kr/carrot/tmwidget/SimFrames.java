package kr.carrot.tmwidget;

/** Local demo. Each 46-second loop approaches a right fork and a signalized intersection. */
public final class SimFrames {
    private static final int SAMPLES = 36;
    private static final float WIDTH = 3.55f;
    private static final float[] DISTANCES = new float[SAMPLES];
    private static final float[][] LANE_DISTANCES = {DISTANCES, DISTANCES, DISTANCES, DISTANCES};
    private static final float[][] EDGE_DISTANCES = {DISTANCES, DISTANCES};
    private static final float[] EDGE_STD = {.3f, .3f};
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

    // Acceleration decreases linearly to -2 m/s², then eases back to zero.
    // This speed integral preserves the original 50 m approach and the stop at 32 s.
    static double distanceAt(double t) {
        double b = Math.min(10, Math.max(0,t-22));
        double remaining = 10-b;
        double brakeTravel = b<=5 ? 10*b-b*b*b/15 : 50-remaining*remaining*remaining/15;
        double start = Math.min(8, Math.max(0,t-36));
        return 10*Math.min(t,22)+brakeTravel+.625*start*start+10*Math.max(0,t-44);
    }

    /** Each returned observation and its geometry remain read-only, even across render threads. */
    public static synchronized RoadFrame at(double seconds) {
        if (Double.isNaN(seconds) || Double.isInfinite(seconds)) seconds = 0;
        double t = (seconds % 46 + 46) % 46;
        if (t == lastTime) return previous;
        double braking = Math.min(10, Math.max(0, t - 22));
        double starting = Math.min(8, Math.max(0, t - 36));
        double remaining = 10-braking;
        double speed = (braking<=5 ? 10-.2*braking*braking : .2*remaining*remaining) + 1.25*starting;
        float acceleration = t >= 36 && t < 44 ? 1.25f : (float)(-.4 * Math.min(braking, remaining));
        int decel = RoadFrame.decelerationBand(acceleration);
        // Integral of the speed profile. The ego stops behind a lead car, 14 m from the signal.
        double signalDistance = 284-distanceAt(t);
        double shift = smooth((t - 10)/4) - smooth((t - 19)/4);
        double curve = -.0027 * pulse(t, 4, 17) + .0016 * pulse(t, 19, 13);
        int speedKph = (int) Math.round(speed * 3.6);
        int signals = t >= 22 && t < 36 ? RoadFrame.BRAKE_LIGHTS : 0;
        if (t >= 6 && t < 14) signals |= RoadFrame.BLINK_RIGHT;
        // Scripted detector flags accompany, but do not generate, the two radar tracks.
        if (t >= 7 && t < 9 || t >= 26 && t < 32) signals |= RoadFrame.BLIND_LEFT;
        if (t >= 8.5 && t < 11.5) signals |= RoadFrame.BLIND_RIGHT;
        if (t >= 17 && t < 23) signals |= RoadFrame.BLINK_LEFT;
        // From 22 s the observed lead closes at 7 m/s, then matches ego speed at an 8 m gap.
        double closing = Math.max(0, Math.min(3.5, t - 22));
        double recovery = Math.max(0, Math.min(1, t - 25.5));
        float leadX = (float) (36 - 7*closing - 7*recovery + 3.5*recovery*recovery);
        float relativeSpeed = t >= 22 && t < 26.5 ? (float) (-7*(1 - recovery)) : 0;
        if (t >= 36) leadX = (float) (8 + 28 * smooth((t-36) / 10));
        if (t >= 13 && t < 14.6) leadX = Float.NaN;
        NavInfo nav = navigation(t, shift, signalDistance);
        float[] others = others(t, shift, curve);
        boolean samePath = previous != null && curve == lastCurve;
        boolean sameLanes = samePath && shift == lastShift;
        lastTime = t;
        int leadSource = Float.isNaN(leadX) ? RoadFrame.NONE : t>=18 && t<32 ? RoadFrame.RADAR : RoadFrame.MODEL;
        int cue = t >= 25.65 && t < 26.65 ? RoadFrame.LEAD_FCW : RoadFrame.approachCue(leadX, relativeSpeed);
        if (sameLanes && Float.compare(previous.leadX, leadX) == 0 && previous.speedKph == speedKph
                && Float.compare(previous.motionSpeedMps, (float)speed) == 0 && previous.carSignals == signals
                && previous.decelLevel == decel && previous.leadCue == cue && previous.leadSource == leadSource
                && previous.motionAccelMps2 == acceleration
                && previous.nav == nav && java.util.Arrays.equals(previous.others, others)) return previous;

        RoadFrame f = new RoadFrame();
        f.speedKph = speedKph;
        f.motionSpeedMps = (float)speed;
        f.carSignals = signals;
        f.motionAccelMps2 = acceleration;
        f.decelLevel = decel;
        f.leadCue = cue;
        f.leadTrackId = leadSource == RoadFrame.RADAR ? 5 : -1;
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
        f.freshVision = true;
        f.edgeX = EDGE_DISTANCES;
        f.edgeStd = EDGE_STD;
        if (sameLanes) {
            f.edgeY = previous.edgeY;
            f.laneY = previous.laneY;
        } else {
            f.laneY = new float[LANE_DISTANCES.length][SAMPLES];
            for (int lane = 0; lane < f.laneY.length; lane++) {
                float offset = (float) (1.5 - lane + shift) * WIDTH;
                for (int i = 0; i < SAMPLES; i++) f.laneY[lane][i] = f.pathY[i] + offset;
            }
            f.edgeY = new float[2][SAMPLES];
            for (int i = 0; i < SAMPLES; i++) {
                f.edgeY[0][i] = f.laneY[0][i] + .55f;
                f.edgeY[1][i] = f.laneY[3][i] - .55f;
            }
        }
        // The demo briefly loses its lead observation to show the exit transition.
        f.leadX = leadX;
        f.leadY = (float) (curve * f.leadX * f.leadX);
        f.leadSource = leadSource;
        f.others = others;
        f.nav = nav;
        previous = f;
        lastCurve = curve;
        lastShift = shift;
        return f;
    }

    /** Adjacent-lane radar vehicles: one is overtaken on the left, then both queue at the signal. */
    private static float[] others(double t, double shift, double curve) {
        double left = Double.NaN, right = Double.NaN;
        if (t < 14) left = 22 - 1.6 * t;
        if (t < 12) right = Math.max(6, 30 - 2.4 * t);
        if (t >= 26) {
            double go = smooth((t - 36) / 10);
            left = 7 + 20 * go;
            right = 15 + 20 * go;
        }
        int n = (Double.isNaN(left) ? 0 : 1) + (Double.isNaN(right) ? 0 : 1);
        boolean roadside = t >= 6 && t < 11;
        if (roadside) n++;
        if (n == 0) return RadarTargets.NONE;
        float[] out = new float[2 * n];
        int k = 0;
        if (!Double.isNaN(left)) {
            out[k++] = (float) left;
            out[k++] = (float) (curve * left * left + (1 + shift) * WIDTH);
        }
        if (!Double.isNaN(right)) {
            out[k++] = (float) right;
            out[k++] = (float) (curve * right * right + (shift - 1) * WIDTH);
        }
        if (roadside) {
            double x = 39 - 6 * (t - 6);
            out[k++] = (float)x;
            out[k] = (float)(curve*x*x + (shift - 1.5)*WIDTH - 2.8);
        }
        return out;
    }

    private static NavInfo navigation(double t, double shift, double signalDistance) {
        if (t >= 40) return finalGuidance(t);
        if (t >= 14.8 && t < 16.1) return simulatedStatus(NavInfo.UNKNOWN_GUIDANCE, -1);
        int egoLane = shift < .28 ? 2 : shift > .72 ? 3 : 0;
        boolean fork = t < 18;
        int distance = fork ? (int) Math.round(10 * (18 - t))
                : signalDistance >= 0 ? (int) Math.round(signalDistance) : -1;
        int lamp = !fork && distance >= 0 && t >= 26 ? (t < 36 ? NavInfo.RED : NavInfo.GREEN) : 0;
        int remainingM = 12400 - 10 * (int) t;
        int remainingSec = 1120 - (int) t;
        int bumpM = t<7 ? Math.max(1,(int)Math.round(10*(7-t))) : -1;
        // A 30 km/h camera sits 20 m before the signal on the 50 km/h road.
        int cameraM = fork ? -1 : (int)Math.round(signalDistance - 20);
        int sdiM = cameraM > 0 ? cameraM : bumpM;
        if (previous != null) {
            NavInfo nav = previous.nav;
            if (nav.egoLane == egoLane && nav.guideCount == (fork ? 3 : 0)
                    && nav.turnM == distance && nav.lampMask == lamp && nav.remainingM == remainingM
                    && nav.sdiM == sdiM) return nav;
        }

        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.SIM;
        nav.destinationName = "서울시청";
        nav.remainingM = remainingM;
        nav.remainingSec = remainingSec;
        nav.roadCount = 3;
        nav.roadLimitKph = 50;
        if (sdiM > 0) {
            nav.sdiPresent = true;
            nav.sdiType = cameraM > 0 ? 1 : 22; // Speed camera or speed bump.
            nav.sdiLimitKph = cameraM > 0 ? 30 : -1;
            nav.sdiM = sdiM;
        }
        nav.egoLane = egoLane;
        if (fork) {
            nav.road = "모의 순환로";
            nav.turn = "우측 분기";
            nav.turnM = nav.junctionM = distance;
            nav.laneM = Math.min(distance, 30);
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

    private static NavInfo finalGuidance(double t) {
        int state = t < 41 ? NavInfo.OFF_ROUTE : t < 42 ? NavInfo.ACTIVE_GUIDANCE : NavInfo.UNKNOWN_GUIDANCE;
        int distance = state == NavInfo.ACTIVE_GUIDANCE ? (int) Math.ceil((43 - t) * 10) : -1;
        return simulatedStatus(state, distance);
    }

    private static NavInfo simulatedStatus(int state, int distance) {
        if (previous != null && previous.nav.guidance == state && previous.nav.turnM == distance
                && (state != NavInfo.UNKNOWN_GUIDANCE || previous.nav.road.isEmpty())) return previous.nav;
        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.SIM;
        nav.guidance = state;
        nav.roadLimitKph = 50;
        nav.suppressManeuver = state == NavInfo.OFF_ROUTE;
        if (state == NavInfo.ACTIVE_GUIDANCE) {
            nav.destinationApproach = true;
            nav.destinationName = "서울시청";
            nav.turn = "목적지 접근";
            nav.turnM = distance;
        }
        return nav.build();
    }
}
