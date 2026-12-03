package kr.carrot.tmwidget;

/** Local, display-only distance on the live or recorded clock, in metres. */
final class TravelDistance {
    static final long MAX_GAP_MS = 1000;
    private static final float STOP_MPS = .3f;
    private double distance;
    private long lastTime = -1;
    private int lastEpoch;
    private float lastSpeed = Float.NaN;
    private boolean reanchored;

    boolean sample(long time, float speed, int epoch) {
        long dt = time - lastTime;
        boolean valid = speed >= 0 && speed < 100;
        reanchored = !valid || Float.isNaN(lastSpeed) || epoch != lastEpoch
                || lastTime < 0 || dt < 0 || dt >= MAX_GAP_MS;
        float moving = speed < STOP_MPS ? 0 : speed;
        boolean advance = !reanchored && dt > 0 && moving > 0;
        if (advance) distance += (lastSpeed + moving) * .0005 * dt;
        lastTime = time;
        lastSpeed = valid ? moving : Float.NaN;
        lastEpoch = epoch;
        return advance;
    }

    boolean reanchored() { return reanchored; }
    double metres() { return distance; }

    void reset() {
        distance = 0;
        lastTime = -1;
        lastSpeed = Float.NaN;
        reanchored = true;
    }
}
