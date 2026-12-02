package kr.carrot.tmwidget;

public final class SpeedReadoutTest {
    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static NavInfo navigation(int road, boolean present, int sdi) {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.COMMA;
        b.roadLimitKph = road;
        b.sdiPresent = present;
        b.sdiType = 1;
        b.sdiM = 120;
        b.sdiLimitKph = sdi;
        return b.build();
    }

    private static void sourcesAndBoundary() {
        SpeedReadout view = new SpeedReadout();
        RoadFrame frame = new RoadFrame();
        frame.nav = navigation(70, true, 50);
        frame.limitKph = 80;
        for (int speed : new int[]{49, 50, 51, 52, 60, 51, 0}) {
            frame.speedKph = speed;
            view.update(frame, 78);
            check(view.speedKph == speed && view.limitKph == 50 && view.showSign, "current digits and SDI sign");
            check(view.overspeed == (speed > 51), "threshold and clear at " + speed);
        }
        frame.speedKph = -1;
        view.update(frame, 52);
        check(view.speedKph == 52 && view.overspeed, "fresh vehicle speed drives digits and warning");
        view.update(frame, -1);
        check(view.speedKph < 0 && !view.overspeed && view.showSign, "both speed feeds expired");

        frame.speedKph = 68;
        for (NavInfo nav : new NavInfo[]{navigation(70, true, 0), navigation(70, true, 250), navigation(70, false, 50)}) {
            frame.nav = nav;
            view.update(frame, -1);
            check(view.limitKph == 70 && view.showSign && !view.overspeed, "road fallback without a valid SDI limit");
        }
        frame.nav = navigation(30, true, 70);
        view.update(frame, -1);
        check(view.limitKph == 70 && !view.overspeed, "higher SDI takes precedence too");

        frame.nav = NavInfo.EMPTY;
        frame.limitKph = 60;
        view.update(frame, -1);
        check(view.overspeed && view.showSign && view.limitKph == 60, "compact road-limit warning");
        frame.speedKph = 61;
        view.update(frame, -1);
        check(!view.overspeed && !view.showSign && view.limitKph == 60, "restore legacy text at threshold");
        frame.speedKph = 114;
        for (int invalid : new int[]{-1, 0, 200}) {
            frame.limitKph = invalid;
            view.update(frame, -1);
            check(view.limitKph < 0 && !view.showSign && !view.overspeed, "unknown or invalid compact limit");
        }
        view.update(null, 60);
        check(view.speedKph == 60 && view.limitKph < 0 && !view.overspeed, "vehicle speed alone");
        view.update(null, -1);
        check(view.speedKph < 0 && view.limitKph < 0 && !view.overspeed, "disconnected");
    }

    private static void simulation() {
        SpeedReadout view = new SpeedReadout();
        view.update(SimFrames.at(5), -1);
        check(view.limitKph == 50 && !view.overspeed, "speed bump has no posted limit");
        view.update(SimFrames.at(20), -1);
        check(view.speedKph == 36 && view.limitKph == 30 && view.overspeed, "camera approach");
        view.update(SimFrames.at(26), -1);
        check(view.speedKph == 24 && view.limitKph == 30 && !view.overspeed, "slows before camera");
        view.update(SimFrames.at(28), -1);
        check(view.limitKph == 50 && !view.overspeed, "past the camera, road limit returns");
    }

    public static void main(String[] args) {
        sourcesAndBoundary();
        simulation();
        System.out.println("PASS speed readout threshold, speed and limit sources, missing inputs, and simulation");
    }
}
