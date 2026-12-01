package kr.carrot.tmwidget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The manifest requires DEVICE_POWER on the sender of these package-targeted HMG events. */
public final class SceneryParkEvent extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!"hmgapi.intent.action.CAR_EVENT".equals(intent.getAction())) return;
        String event = intent.getStringExtra("event");
        if ("parked".equals(event)) {
            SceneryRefreshService.startIfEnabled(context);
        } else if ("unparked".equals(event) || "wake".equals(event) || "shutdown".equals(event)) {
            SceneryRefreshService.stop(context);
        }
    }
}
