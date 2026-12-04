package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.Application;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;

public final class TmRoadApplication extends Application {
    private String version = "unknown";
    private int visible;
    private ScreenTransitions transitions;

    @Override public void onCreate() {
        super.onCreate();
        try {
            PackageInfo own = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (own.versionName != null && own.versionName.matches("[A-Za-z0-9._-]{1,48}")) {
                version = own.versionName + " (" + own.versionCode + ")";
            }
        } catch (PackageManager.NameNotFoundException ignored) {}
        Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        if (previous != null) Thread.setDefaultUncaughtExceptionHandler(new CrashJournal(getFilesDir(), version, previous));
        transitions = new ScreenTransitions(this);
        DriveRecorder.start(this);
        SceneryStore.warm(this);
        registerActivityLifecycleCallbacks(new Visibility());
    }

    /** Shows the floating return button only while none of this app's screens is visible. */
    private final class Visibility implements ActivityLifecycleCallbacks {
        @Override public void onActivityStarted(Activity activity) {
            visible++;
            FloatingBar.hide(activity, activity instanceof OrbitActivity);
        }

        @Override public void onActivityStopped(Activity activity) {
            visible = Math.max(0, visible - 1);
            if (visible == 0 && !activity.isChangingConfigurations()) FloatingBar.show(activity);
        }

        @Override public void onActivityCreated(Activity activity, Bundle state) {}
        @Override public void onActivityResumed(Activity activity) {
            if (activity instanceof OrbitActivity) transitions.resumed();
        }
        @Override public void onActivityPaused(Activity activity) {
            if (activity instanceof OrbitActivity) transitions.paused(((OrbitActivity)activity).takeExitAction());
        }
        @Override public void onActivitySaveInstanceState(Activity activity, Bundle state) {}
        @Override public void onActivityDestroyed(Activity activity) {}
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            DrivingScenery.shared.clear();
            SceneryStore.trimCache();
            HdLaneStore.trim();
        }
    }

    String version() { return version; }
}
