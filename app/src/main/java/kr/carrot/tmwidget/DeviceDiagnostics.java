package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Debug;
import android.util.DisplayMetrics;
import android.view.WindowManager;

/** Measurements never depend on an active recorder or a currently-attached fullscreen view. */
final class DeviceDiagnostics {
    private static final String FULL_SIZE = "diagnostics_fullscreen_px", PREVIEW_SIZE = "diagnostics_preview_px";

    static void rememberView(SharedPreferences settings, boolean preview, int width, int height) {
        if (width <= 0 || height <= 0) return;
        String key = preview ? PREVIEW_SIZE : FULL_SIZE;
        long packed = (long)width << 32 | (height & 0xffffffffL);
        if (settings.getLong(key, 0) != packed) settings.edit().putLong(key, packed).apply();
    }

    /** Called on a worker. Reading file sizes and waiting for the renderer census can take time. */
    static DeviceMetrics measure(Context app) {
        DisplayMetrics display = new DisplayMetrics();
        WindowManager windows = (WindowManager)app.getSystemService(Context.WINDOW_SERVICE);
        windows.getDefaultDisplay().getRealMetrics(display);
        SharedPreferences prefs = app.getSharedPreferences("widget", Context.MODE_PRIVATE);
        long full = prefs.getLong(FULL_SIZE, 0), preview = prefs.getLong(PREVIEW_SIZE, 0);
        CacheFootprint cache = CacheFootprint.snapshot(app.getFilesDir());
        Runtime runtime = Runtime.getRuntime();
        return new DeviceMetrics(display.widthPixels, display.heightPixels, display.densityDpi,
                full >>> 32, (int)full, preview >>> 32, (int)preview,
                runtime.maxMemory(), runtime.totalMemory(), runtime.freeMemory(),
                Debug.getNativeHeapSize(), Debug.getNativeHeapAllocatedSize(), Debug.getNativeHeapFreeSize(),
                cache.mapDiskBytes, cache.mapGeometryBytes, cache.sceneryBufferBytes,
                cache.vehicleBitmapBytes, cache.vehicleBufferBytes);
    }

    private DeviceDiagnostics() {}
}
