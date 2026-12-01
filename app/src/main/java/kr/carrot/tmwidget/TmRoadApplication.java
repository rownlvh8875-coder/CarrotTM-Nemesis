package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;

public final class TmRoadApplication extends Application {
    private int visible;

    @Override public void onCreate() {
        super.onCreate();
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
        @Override public void onActivityResumed(Activity activity) {}
        @Override public void onActivityPaused(Activity activity) {}
        @Override public void onActivitySaveInstanceState(Activity activity, Bundle state) {}
        @Override public void onActivityDestroyed(Activity activity) {}
    }
}
