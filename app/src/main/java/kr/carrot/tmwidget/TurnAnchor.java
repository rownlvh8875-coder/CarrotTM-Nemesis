package kr.carrot.tmwidget;

/** Uses a received geographic turn only when it agrees with the current observed road. */
final class TurnAnchor {
    private TurnAnchor() {}

    static boolean locate(NavInfo nav, float[] pathX, float[] pathY, float[] point) {
        if (!nav.turnPoint || !nav.position || Float.isNaN(nav.headingDeg)
                || pathX == null || pathY == null) return false;
        double heading = Math.toRadians(nav.headingDeg);
        double north = (nav.turnLatitude - nav.latitude) * 111320;
        double longitudeDelta = nav.turnLongitude - nav.longitude;
        longitudeDelta -= 360 * Math.rint(longitudeDelta / 360);
        double east = longitudeDelta * 111320 * Math.cos(Math.toRadians((nav.turnLatitude + nav.latitude) * .5));
        float forward = (float) (north * Math.cos(heading) + east * Math.sin(heading));
        float left = (float) (north * Math.sin(heading) - east * Math.cos(heading));
        if (!(forward > 0 && forward <= 150 && Math.abs(left) <= 85)) return false;

        float closest = 100, closestAlong = -1, distance = 0;
        int length = Math.min(pathX.length, pathY.length);
        for (int i = 1; i < length; i++) {
            float x = pathX[i-1], y = pathY[i-1];
            float dx = pathX[i] - x, dy = pathY[i] - y;
            float segmentSquared = dx * dx + dy * dy;
            if (!(x >= 0 && dx > 0 && segmentSquared > 0 && segmentSquared < 20000)) break;
            if (i == 1) distance = (float) Math.hypot(x,y);
            float fraction = Math.max(0, Math.min(1, ((forward-x)*dx + (left-y)*dy) / segmentSquared));
            float missX = forward - x - fraction * dx, missY = left - y - fraction * dy;
            float miss = missX * missX + missY * missY;
            float segment = (float) Math.sqrt(segmentSquared);
            if (miss < closest) {
                closest = miss;
                closestAlong = distance + fraction * segment;
            }
            distance += segment;
        }
        if (closestAlong < 0 || (nav.turnM >= 0 && Math.abs(closestAlong - nav.turnM) > Math.max(15, nav.turnM * .25f))) {
            return false;
        }
        point[0] = forward;
        point[1] = left;
        return true;
    }
}
