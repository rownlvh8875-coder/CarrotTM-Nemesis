package com.carrotvision3d.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/** Keeps Android 15 audio focus available while the opted-in navigation window is visible. */
public final class SmallWindowAudioService extends Service {
  private static final String CHANNEL = "small-window-nav-audio";

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    NotificationManager notifications = getSystemService(NotificationManager.class);
    if (notifications == null) {
      stopSelf(startId);
      return START_NOT_STICKY;
    }
    notifications.createNotificationChannel(
        new NotificationChannel(CHANNEL, "작은 창 내비 음성", NotificationManager.IMPORTANCE_LOW));
    Notification alert = new Notification.Builder(this, CHANNEL)
        .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
        .setContentTitle("작은 창에서 내비 음성 사용 중")
        .setOngoing(true)
        .build();
    try {
      startForeground(221, alert);
    } catch (IllegalStateException | SecurityException unavailable) {
      stopSelf(startId);
    }
    return START_NOT_STICKY;
  }

  @Override public IBinder onBind(Intent intent) {
    return null;
  }
}
