package kr.carrot.tmwidget;

import android.app.Application;

public final class TmRoadApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        DriveRecorder.start(this);
        SceneryStore.warm(this);
    }
}
