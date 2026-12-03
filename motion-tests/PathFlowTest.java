package kr.carrot.tmwidget;

public final class PathFlowTest {
    private static void require(boolean value, String why) {
        if (!value) throw new AssertionError(why);
    }

    private static void observations() {
        RoadFrame frame = new RoadFrame();
        require(!PathFlow.visible(null), "no light without a road");
        frame.pathX = new float[]{0, 3, 6};
        frame.pathY = new float[]{0, 1, 2};
        frame.speedKph = 36;
        require(!PathFlow.visible(frame), "fallback road has no travelling light");
        frame.freshVision = true;
        require(PathFlow.visible(frame), "fresh regular road shows light");
        frame.pathY = new float[]{0};
        require(!PathFlow.visible(frame), "mismatched observation has no light");
        frame.pathX = frame.pathY;
        require(!PathFlow.visible(frame), "one observation cannot make a strip");
        frame.pathX = new float[]{0, 3, 6};
        frame.pathY = new float[]{0, 1, 2};
        frame.speedKph = 0;
        require(PathFlow.visible(frame), "a stop retains the frozen pattern");
        frame.carSignals = RoadFrame.BLINK_LEFT;
        require(PathFlow.visible(frame), "turn signal alone does not erase the ribbon light");
        for (int blind : new int[]{RoadFrame.BLIND_LEFT, RoadFrame.BLIND_RIGHT}) {
            frame.carSignals = blind;
            require(!PathFlow.visible(frame), "blind-spot warning has priority");
        }
        frame.carSignals = 0;
        frame.leadCue = RoadFrame.LEAD_FCW;
        require(!PathFlow.visible(frame), "FCW has priority throughout the flash cycle");
        frame.leadCue = RoadFrame.LEAD_YELLOW;
        require(!PathFlow.visible(frame), "approach warning has priority");
        frame.leadCue = 0;
        frame.decelLevel = 1;
        require(!PathFlow.visible(frame), "deceleration markings have priority");
    }

    private static void pace() {
        TravelDistance slow = new TravelDistance(), fast = new TravelDistance();
        slow.sample(0, 5, 1);
        fast.sample(0, 10, 1);
        slow.sample(400, 5, 1);
        fast.sample(400, 10, 1);
        double slowStart = PathFlow.start(slow.metres()), fastStart = PathFlow.start(fast.metres());
        require(slowStart > 0 && Math.abs(fastStart - 2 * slowStart) < .0001,
                "the light moves forward in proportion to real distance");
        fast.sample(600, 0, 1);
        fast.sample(800, 0, 1);
        require(fastStart == PathFlow.start(fast.metres()), "a stop freezes the light");
    }

    private static final class Span implements RoadPattern.Strip {
        int segments;
        float firstX, firstY, lastX, lastY;
        double length;
        public void segment(float x0, float y0, float x1, float y1) {
            if (segments++ == 0) {
                firstX = x0;
                firstY = y0;
            }
            lastX = x1;
            lastY = y1;
            length += Math.hypot(x1 - x0, y1 - y0);
        }
        public void end() {}
    }

    private static void projection() {
        // Two 3:4:5 segments followed by a straight. The light crosses their corner.
        float[] xs = {0, 3, 6, 10}, ys = {0, 4, 8, 8};
        RoadPattern route = new RoadPattern();
        route.set(xs, ys);
        Span span = new Span();
        route.emit(PathFlow.start(16), PathFlow.LENGTH, PathFlow.PERIOD, span);
        require(span.segments == 2 && Math.abs(span.firstX - 4.8) < .001
                && Math.abs(span.firstY - 6.4) < .001, "light begins eight metres into the curve");
        require(span.lastX > 6 && span.lastY == 8 && Math.abs(span.length - PathFlow.LENGTH) < .001,
                "length is measured across the bend in road metres");

        route.set(new float[]{0, 3, 6, 6.2f}, ys);
        Span clipped = new Span();
        route.emit(PathFlow.start(16), PathFlow.LENGTH, PathFlow.PERIOD, clipped);
        require(clipped.lastX == 6.2f && clipped.lastY == 8 && clipped.length < span.length,
                "light stops at the last observed point");
        route.set(new float[]{0, 3, 6, 10}, new float[]{0, Float.NaN, Float.NaN, 8});
        Span gap = new Span();
        route.emit(PathFlow.start(16), PathFlow.LENGTH, PathFlow.PERIOD, gap);
        require(gap.segments == 0, "invalid geometry never connects two observations");
    }

    private static void palettes() {
        for (SceneTheme theme : SceneTheme.values()) {
            int color = theme.routeLight;
            int alpha = color >>> 24, red = color >> 16 & 255;
            int green = color >> 8 & 255, blue = color & 255;
            require(alpha > 0 && alpha <= 60, "light stays translucent in " + theme);
            if (theme == SceneTheme.CLASSIC) {
                require(green > blue && blue > red, "teal light on classic route");
            } else {
                require(blue > green && green > red, "blue light on " + theme + " route");
            }
        }
    }

    public static void main(String[] args) {
        observations();
        palettes();
        pace();
        projection();
        System.out.println("PASS path flow direction, stop, curved projection, warnings and palette");
    }
}
