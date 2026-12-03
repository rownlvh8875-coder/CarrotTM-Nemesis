package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.os.Debug;
import android.os.SystemClock;
import android.util.DisplayMetrics;

/** Samples Android screen and memory figures; the formatting lives in {@link DeviceReport}. */
final class DeviceStats {
    private static final long TICK_MS = 1000;
    private static long peakUsed, lastTick = -TICK_MS, startedAt = -1;

    /** Called about once per rendered second so the peak covers the whole drive. */
    static synchronized void tick() {
        long now = SystemClock.elapsedRealtime();
        if (startedAt < 0) startedAt = now;
        if (now - lastTick < TICK_MS) return;
        lastTick = now;
        long used = usedHeap();
        if (used > peakUsed) peakUsed = used;
    }

    static synchronized DeviceReport.Snapshot sample(Resources resources) {
        long now = SystemClock.elapsedRealtime();
        if (startedAt < 0) startedAt = now;
        long used = usedHeap();
        if (used > peakUsed) peakUsed = used;
        DisplayMetrics metrics = resources.getDisplayMetrics();
        return new DeviceReport.Snapshot(metrics.widthPixels, metrics.heightPixels, metrics.densityDpi,
                DeviceReport.viewWidth(), DeviceReport.viewHeight(), Runtime.getRuntime().maxMemory(),
                used, peakUsed, Debug.getNativeHeapAllocatedSize(), now - startedAt);
    }

    private static long usedHeap() {
        Runtime runtime = Runtime.getRuntime();
        return runtime.totalMemory() - runtime.freeMemory();
    }

    private DeviceStats() {}
}
