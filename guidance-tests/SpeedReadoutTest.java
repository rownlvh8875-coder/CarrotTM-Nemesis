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

    private static void cameraDistance() {
        RoadFrame frame = new RoadFrame();
        frame.speedKph = 55;
        SpeedReadout view = new SpeedReadout();
        NavInfo.Builder b = new NavInfo.Builder(navigation(60, true, 30));
        for (int distance : new int[]{800, 301, 300, 250, 1, 0, -1}) {
            b.sdiM = distance;
            frame.nav = b.build();
            view.update(frame, -1);
            boolean near = distance > 0 && distance <= 300;
            check(view.limitKph == (near ? 30 : 60) && view.overspeed == near,
                    "55 km/h, road 60, camera 30 at " + distance + " m");
            check(frame.nav.sdiLimitKph == 30, "advance alert retained");
        }
    }

    private static void sectionAndRelay() {
        RoadFrame frame = new RoadFrame();
        frame.speedKph = 55;
        SpeedReadout view = new SpeedReadout();
        NavInfo.Builder b = new NavInfo.Builder(navigation(60, true, 30));
        b.sdiM = 800;
        for (int type : new int[]{2, 3, 4}) {
            b.sdiType = type;
            frame.nav = b.build();
            view.update(frame, -1);
            check(!view.overspeed && view.limitKph == 60, "section type alone is an advance alert");
        }
        b.sectionLimitKph = 40;
        frame.nav = b.build();
        view.update(frame, -1);
        check(view.overspeed && view.limitKph == 40, "active section has its own observed limit");
        b.sectionLimitKph = -1;
        b.sdiM = 250;
        b.sdiControlTarget = true;
        frame.nav = b.build();
        view.update(frame, -1);
        check(!view.overspeed && view.limitKph == 60, "adjusted carrotMan control target is alert-only");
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
        cameraDistance();
        sectionAndRelay();
        simulation();
        System.out.println("PASS speed readout threshold, speed and limit sources, missing inputs, and simulation");
    }
}
