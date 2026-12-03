package kr.carrot.tmwidget;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Two bounded observations after Orbit pauses. Only the package of the observed top activity is retained. */
final class ScreenTransitions implements Runnable {
    private static final String PREFS = "screen_diagnostics", KEY = "screen_changes";
    private static final int LIMIT = 30;
    private static final long FIRST_MS = 350, RETRY_MS = 750, DEADLINE_MS = 2000;
    private final Context app;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String entry, older;
    private long pausedAt;
    private boolean retried;

    ScreenTransitions(Context app) { this.app = app.getApplicationContext(); }

    private static SharedPreferences prefs(Context app) {
        return app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String history(Context app) { return prefs(app).getString(KEY, ""); }

    static String preceding(String history) {
        int end = -1;
        for (int i = 0; i < LIMIT - 1; i++) {
            end = history.indexOf('\n', end + 1);
            if (end < 0) return history;
        }
        return history.substring(0, end);
    }

    void paused(String action) {
        resumed();
        pausedAt = SystemClock.elapsedRealtime();
        String time = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS Z", Locale.US).format(new Date());
        entry = time + " · " + action + " · ";
        older = preceding(history(app));
        save("확인 불가");
        retried = false;
        main.postDelayed(this, FIRST_MS);
    }

    void resumed() {
        main.removeCallbacks(this);
        entry = older = null;
    }

    private void save(String observation) {
        prefs(app).edit().putString(KEY, entry + observation + (older.isEmpty() ? "" : "\n" + older)).apply();
    }

    @Override public void run() {
        if (entry == null) return;
        long delay = SystemClock.elapsedRealtime() - pausedAt;
        if (delay > DEADLINE_MS) { resumed(); return; }
        String observed = foregroundPackage();
        if (observed != null) {
            save(observed + " (+" + delay + " ms)");
        } else if (!retried) {
            retried = true;
            main.postDelayed(this, RETRY_MS);
            return;
        }
        resumed();
    }

    @SuppressWarnings("deprecation")
    private String foregroundPackage() {
        if (Build.VERSION.SDK_INT >= 21) return null; // Later platforms filter other applications' tasks.
        try {
            PowerManager power = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
            if (power == null || !power.isScreenOn()) return null;
            ActivityManager manager = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
            List<ActivityManager.RunningTaskInfo> tasks = manager == null ? null : manager.getRunningTasks(1);
            if (tasks == null || tasks.isEmpty() || tasks.get(0) == null) return null;
            ComponentName top = tasks.get(0).topActivity;
            if (top == null) return null;
            return observedPackage(app.getPackageName(), top.getPackageName(), top.getClassName());
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    static String observedPackage(String own, String pkg, String activity) {
        if (pkg == null || pkg.length() > 255 || !pkg.matches("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)*")) return null;
        // The outgoing task can still report Orbit or its launcher alias while Android is switching.
        if (own.equals(pkg) && !MainActivity.class.getName().equals(activity)) return null;
        return pkg;
    }
}
