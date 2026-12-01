package kr.carrot.tmwidget;

import android.app.Application;

public final class TmRoadApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        SceneryStore.warm(this);
    }
}
