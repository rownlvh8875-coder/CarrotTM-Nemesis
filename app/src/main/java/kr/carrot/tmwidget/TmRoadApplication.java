package kr.carrot.tmwidget;

import android.app.Application;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;

public final class TmRoadApplication extends Application {
    private String version = "unknown";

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
        DriveRecorder.start(this);
        SceneryStore.warm(this);
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            DrivingScenery.shared.clear();
            SceneryStore.trimCache();
        }
    }

    String version() { return version; }
}
