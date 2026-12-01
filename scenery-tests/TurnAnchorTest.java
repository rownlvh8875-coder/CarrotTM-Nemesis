package kr.carrot.tmwidget;

public final class TurnAnchorTest {
    public static void main(String[] args) {
        NavInfo.Builder fix = new NavInfo.Builder();
        fix.source = NavInfo.COMMA;
        fix.setPose(37.5, 127, 90, 32);
        fix.turnLatitude = 37.5;
        fix.turnLongitude = 127 + 50 / (111320 * Math.cos(Math.toRadians(37.5)));
        fix.turnM = 50;
        float[] forwards = {0, 30, 60}, left = {0, 0, 0}, point = new float[2];
        if (!TurnAnchor.locate(fix.build(), forwards, left, point) || Math.abs(point[0] - 50) > .1f
                || Math.abs(point[1]) > .1f) throw new AssertionError("reported turn agrees with observed road");
        fix.turnM = 135;
        if (TurnAnchor.locate(fix.build(), forwards, left, point)) throw new AssertionError("contradictory along-road distance");
        fix.turnM = 50;
        fix.turnLatitude += .001;
        if (TurnAnchor.locate(fix.build(), forwards, left, point)) throw new AssertionError("point off the observed road");
        System.out.println("PASS coordinate projection and road agreement");
    }
}
