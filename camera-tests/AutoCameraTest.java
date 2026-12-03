package kr.carrot.tmwidget;

public final class AutoCameraTest {
    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static void near(float got, float expected, String message) {
        check(Math.abs(got - expected) < .0001f, message + " (" + got + ", expected " + expected + ")");
    }

    private static RoadFrame frame(int speed, String turn, int turnClass, int metres) {
        NavInfo.Builder nav = new NavInfo.Builder();
        nav.source = NavInfo.COMMA;
        nav.turn = turn;
        nav.turnClass = turnClass;
        nav.turnM = metres;
        RoadFrame frame = new RoadFrame();
        frame.guidanceState = GuidanceDisplay.GUIDING;
        frame.nav = nav.build();
        frame.speedKph = speed;
        return frame;
    }

    private static void run(AutoCamera c, RoadFrame frame, long from, long to) {
        for (long t = from; t <= to; t += 50) c.sample(true, frame, -1, t);
    }

    private static AutoCamera settled(RoadFrame frame) {
        AutoCamera c = new AutoCamera();
        run(c, frame, 0, 4900);
        check(!c.sample(true, frame, -1, 5000), "camera settles at target");
        return c;
    }

    private static void speeds() {
        AutoCamera low = settled(frame(30, "", -1, -1));
        AutoCamera middle = settled(frame(55, "", -1, -1));
        AutoCamera high = settled(frame(80, "", -1, -1));
        check(low.pitch > middle.pitch && middle.pitch > high.pitch, "chase camera drops toward the road with speed");
        check(low.zoom > middle.zoom && middle.zoom > high.zoom, "distance increases with speed");
        near(low.pitch, settled(frame(0, "", -1, -1)).pitch, "low speed clamp");
        near(high.zoom, settled(frame(135, "", -1, -1)).zoom, "high speed clamp");
        near(settled(null).pitch, AutoCamera.DEFAULT_PITCH, "unknown speed uses neutral pitch");
        AutoCamera fallback = new AutoCamera();
        for (long t = 0; t <= 5000; t += 50) fallback.sample(true, null, 80, t);
        near(fallback.pitch, high.pitch, "HMG fallback");
        for (long t = 5050; t <= 10000; t += 50) fallback.sample(true, frame(30, "", -1, -1), 80, t);
        near(fallback.pitch, low.pitch, "comma speed takes precedence");
    }

    private static void turns() {
        AutoCamera base = settled(frame(80, "", -1, -1));
        RoadFrame right = frame(80, "우측 출구", NavInfo.TURN_EXIT_RIGHT, 300);
        AutoCamera c = settled(right);
        check(c.pitch < base.pitch && c.yaw > 0 && c.yaw <= 22, "right turn at 300 m lowers and looks right");
        near(c.zoom, base.zoom, "speed still sets distance");
        AutoCamera halfway = settled(frame(80, "우회전", NavInfo.TURN_RIGHT, 150));
        AutoCamera close = settled(frame(80, "우회전", NavInfo.TURN_RIGHT, 20));
        check(c.yaw < halfway.yaw && halfway.yaw < close.yaw, "progressive yaw from 300 to 150 to 20 m");
        check(c.pitch > halfway.pitch && halfway.pitch > close.pitch, "progressive approach pitch");
        near(close.yaw, 22, "full yaw at close range");
        RoadFrame interpolated = frame(80, "우회전", NavInfo.TURN_RIGHT, 154);
        interpolated.displayTurnM = 150;
        near(settled(interpolated).yaw, halfway.yaw, "uses the live interpolated distance");
        interpolated.displayTurnM = 0;
        near(settled(interpolated).yaw, 0, "displayed zero ends the approach");
        RoadFrame left = frame(80, "완만한 좌회전", -1, 25);
        AutoCamera l = settled(left);
        check(l.yaw < 0 && l.yaw >= -22, "typeless compact left turn looks left");
        check(settled(frame(30, "turn right", -1, 1)).yaw > 0, "compact English right");
        check(settled(frame(30, "좌회전", NavInfo.TURN_LEFT, 10)).pitch < settled(frame(30, "", -1, -1)).pitch,
                "near turn lowers even at low speed");
        near(settled(frame(80, "우회전", NavInfo.TURN_RIGHT, 301)).yaw, 0, "outside approach");
        near(settled(frame(80, "우회전", NavInfo.TURN_RIGHT, -1)).yaw, 0, "unknown distance");
        near(settled(frame(80, "우회전", NavInfo.TURN_RIGHT, 0)).yaw, 0, "passed maneuver");
        near(settled(frame(80, "직진 · 좌회전로", -1, 50)).yaw, 0, "a place name isn't a maneuver");
        near(settled(frame(80, "좌회전 금지", -1, 50)).yaw, 0, "a prohibition isn't a maneuver");
        RoadFrame fork = new RoadFrame(SimFrames.at(2));
        fork.guidanceState = new GuidanceDisplay().update(fork.nav, -1, 0);
        check(settled(fork).yaw > 0, "normal simulator's signed fork");
        for (int state : new int[]{GuidanceDisplay.HOLD, GuidanceDisplay.LOST, GuidanceDisplay.OFF_ROUTE, GuidanceDisplay.WAITING}) {
            c = settled(right);
            RoadFrame stale = new RoadFrame(right);
            stale.guidanceState = state;
            stale.heldCard = right.nav;
            run(c, stale, 5050, 10000);
            near(c.yaw, 0, "stale maneuver returns within 5 seconds");
            near(c.pitch, base.pitch, "speed pitch restored");
        }
        for (int period : new int[]{33, 67, 125, 250, 500}) {
            c = settled(frame(80, "우회전", NavInfo.TURN_RIGHT, 1));
            RoadFrame straight = frame(80, "직진", -1, 50);
            for (int now = 5000 + period; now <= 10000; now += period) c.sample(true, straight, -1, now);
            near(c.yaw, 0, "returns even with slow samples " + period);
            near(c.pitch, base.pitch, "restores speed pitch " + period);
        }
        NavInfo.Builder suppress = new NavInfo.Builder(right.nav);
        suppress.suppressManeuver = true;
        right.nav = suppress.build();
        near(settled(right).yaw, 0, "suppressed maneuver");
    }

    private static void timingAndInput() {
        RoadFrame high = frame(90, "우회전", NavInfo.TURN_RIGHT, 1);
        AutoCamera c = new AutoCamera();
        c.sample(true, high, -1, 0);
        int changes = 0;
        for (int t = 10; t <= 5000; t += 10) {
            float a = c.yaw, p = c.pitch, z = c.zoom;
            if (c.sample(true, high, -1, t)) changes++;
            if (a != c.yaw || p != c.pitch || z != c.zoom) {
                float dt = AutoCamera.STEP_MS / 1000f;
                check(Math.abs(a - c.yaw) <= AutoCamera.YAW_PER_SEC * dt + .0001f, "yaw rate limit");
                check(Math.abs(p - c.pitch) <= AutoCamera.PITCH_PER_SEC * dt + .0001f, "pitch rate limit");
                check(Math.abs(z - c.zoom) <= AutoCamera.ZOOM_PER_SEC * dt + .0001f, "zoom rate limit");
            }
        }
        check(changes > 1 && changes <= 5000 / AutoCamera.STEP_MS, "limited redraws while moving");
        check(!c.sample(true, high, -1, 5500), "no redraw when settled");

        c.yaw = 359;
        c.manualInput(6000, true);
        c.sample(true, high, -1, 20000);
        near(c.yaw, 359, "held drag or pinch keeps control even after ten seconds");
        c.endGesture(20000);
        c.endGesture(21000); // a later tap must not extend the manual hold
        c.sample(true, high, -1, 29999);
        near(c.yaw, 359, "hold ten seconds after release");
        c.sample(true, high, -1, 30100);
        check(c.yaw > -1 && c.yaw < 15, "returns on the shortest arc around zero");
        c.manualInput(30200, false); // TUNE or default-view button
        c.yaw = 45;
        c.sample(true, high, -1, 40199);
        near(c.yaw, 45, "dial hold");
        c.sample(false, high, -1, 49000);
        near(c.yaw, 45, "disabled/parking preserves the current pose");
        c.pause(50000);
        c.sample(true, high, -1, 90000);
        near(c.yaw, 45, "resume never catches up in one jump");
        c.sample(true, high, -1, 90100);
        check(c.yaw < 45 && c.yaw > 40, "resumes gradually");
        c.manualInput(90200, true);
        c.pause(90300); // a window can disappear without ACTION_UP
        run(c, high, 100300, 105300);
        near(c.yaw, 22, "interrupted gesture cannot block the resumed camera");
    }

    private static RoadFrame bend(int kph, float curvature, float accel) {
        RoadFrame f = frame(kph, "", -1, -1);
        f.motionSpeedMps = kph / 3.6f;
        f.motionAccelMps2 = accel;
        f.freshVision = true;
        int n = 25;
        f.pathX = new float[n];
        f.pathY = new float[n];
        for (int i = 0; i < n; i++) {
            f.pathX[i] = i;
            f.pathY[i] = .5f * curvature * i * i; // y left; positive curvature bends left
        }
        return f;
    }

    private static void dynamics() {
        AutoCamera straight = settled(bend(80, 0f, 0f));
        near(straight.yaw, 0, "straight observed path keeps yaw centered");
        AutoCamera right = settled(bend(80, -.004f, 0f));
        AutoCamera left = settled(bend(80, .004f, 0f));
        check(right.yaw > 0 && right.yaw <= 9.0001f, "right bend looks right, capped (" + right.yaw + ")");
        near(left.yaw, -right.yaw, "left bend mirrors right");
        near(settled(bend(80, -.0005f, 0f)).yaw, 0, "gentle bend inside the deadband");
        AutoCamera accel = settled(bend(80, 0f, 2f));
        AutoCamera brake = settled(bend(80, 0f, -2f));
        check(accel.zoom < straight.zoom && brake.zoom > straight.zoom, "acceleration falls back, braking closes in");
        near(settled(bend(80, 0f, .3f)).zoom, straight.zoom, "aEgo noise inside the deadband");
        check(settled(bend(80, 0f, 15f)).zoom >= straight.zoom * (1 - .07f) - .0001f, "surge capped at 7%");
        AutoCamera c = new AutoCamera();
        int changes = 0;
        for (int t = 0; t <= 20000; t += 100) {
            float z = c.zoom, y = c.yaw;
            c.sample(true, bend(80, 0f, (t / 100 % 2 == 0) ? .2f : -.2f), -1, t);
            if (t > 5000 && (z != c.zoom || y != c.yaw)) changes++;
        }
        check(changes == 0, "jittery aEgo at steady cruise never moves the camera");
    }

    public static void main(String[] args) {
        speeds();
        dynamics();
        turns();
        timingAndInput();
        System.out.println("AutoCameraTest passed");
    }
}
