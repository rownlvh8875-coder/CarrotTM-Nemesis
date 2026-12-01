package kr.carrot.tmwidget;

import android.os.SystemClock;

final class SimClock {
    private static final long start = SystemClock.elapsedRealtime();

    static double seconds() {
        return (SystemClock.elapsedRealtime() - start) / 1000.0;
    }

    private SimClock() {}
}
