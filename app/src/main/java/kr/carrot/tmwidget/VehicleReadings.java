package kr.carrot.tmwidget;

import android.os.SystemClock;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;

/** Samples the declared HMG-API read-only signals while a live display is visible. */
final class VehicleReadings {
    static final String DISPLAY_SETTING = "vehicle_display";
    static final Values EMPTY = new Values(-1, Float.NaN, Float.NaN, -1, -1);
    private static final Executor WORKER = Executors.newSingleThreadExecutor(new ThreadFactory() {
        @Override public Thread newThread(Runnable task) {
            Thread worker = new Thread(task, "CarrotTM-vehicle");
            worker.setDaemon(true);
            return worker;
        }
    });

    static final class Values {
        final int speedKph, park;
        final float steering, brake;
        final long at;

        Values(int speedKph, float steering, float brake, int park, long at) {
            this.speedKph = speedKph;
            this.steering = steering;
            this.brake = brake;
            this.park = park;
            this.at = at;
        }

        boolean fresh(long now) { return at >= 0 && now >= at && now - at < 1600; }
    }

    private volatile Values latest = EMPTY;
    private long next;
    private int generation;
    private boolean pending;

    Values snapshot(long now) {
        Values current = latest;
        return current.fresh(now) ? current : EMPTY;
    }

    synchronized void sample(long now) {
        if (pending || now < next) return;
        pending = true;
        final int request = generation;
        WORKER.execute(new Runnable() {
            @Override public void run() {
                Values values = EMPTY;
                long at = SystemClock.elapsedRealtime();
                try { values = values(HmgRead.vehicle("speed", "steering.angle", "brake.pressure", "gear.park"), at); }
                catch (IOException | SecurityException unavailable) { /* Retry with a slower cadence. */ }
                synchronized (VehicleReadings.this) {
                    pending = false;
                    if (request == generation) {
                        latest = values;
                        next = SystemClock.elapsedRealtime() + (values == EMPTY ? 8000 : 500);
                    }
                }
            }
        });
    }

    synchronized void stop() {
        generation++;
        latest = EMPTY;
        next = 0;
    }

    static Values values(Map<String, String> raw, long at) {
        float speed = number(raw.get("speed"), 0, 300);
        float steering = number(raw.get("steering.angle"), -720, 720);
        float brake = number(raw.get("brake.pressure"), 0, Float.MAX_VALUE);
        String gear = raw.get("gear.park");
        int park = "1".equals(gear) ? 1 : "0".equals(gear) ? 0 : -1;
        if (Float.isNaN(speed) && Float.isNaN(steering) && Float.isNaN(brake) && park < 0) return EMPTY;
        return new Values(Float.isNaN(speed) ? -1 : Math.round(speed), steering, brake, park, at);
    }

    private static float number(String text, float min, float max) {
        if (text == null || text.isEmpty() || "-".equals(text)) return Float.NaN;
        try {
            float value = Float.parseFloat(text);
            return value >= min && value <= max ? value : Float.NaN;
        } catch (NumberFormatException malformed) {
            return Float.NaN;
        }
    }
}
