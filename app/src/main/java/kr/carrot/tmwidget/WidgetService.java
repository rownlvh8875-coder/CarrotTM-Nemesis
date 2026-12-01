package kr.carrot.tmwidget;

import android.app.PendingIntent;
import android.app.Service;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

public final class WidgetService extends Service {
    private static final long FRAME_INTERVAL_MS = 500;
    private static final long TARGET_CHECK_MS = 30000;
    // An ARGB frame stays below 624 KiB, including on high-density phone hosts.
    private static final int MAX_WIDTH = 360;
    private static final int MAX_HEIGHT = 440;

    private HandlerThread thread;
    private Handler worker;
    private AppWidgetManager manager;
    private PendingIntent openSettings;
    private volatile boolean destroyed;

    // Only the worker thread accesses the client, widget sizes and last-frame state.
    private LiveClient client;
    private String clientHost = "";
    private int clientPort;
    private Map<Integer, ArrayList<Integer>> targets =
            new LinkedHashMap<Integer, ArrayList<Integer>>();
    private long nextTargetCheck;
    private RoadFrame lastFrame;
    private String lastStatus;

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            requestUpdate();
        }
    };
    private final Runnable reload = new Runnable() {
        @Override public void run() {
            nextTargetCheck = 0;
            lastStatus = null;
            worker.removeCallbacks(tick);
            tick.run();
        }
    };
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (destroyed) return;
            PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
            if (!power.isScreenOn()) {
                releaseClient();
                return;
            }
            try {
                long now = SystemClock.elapsedRealtime();
                if (now >= nextTargetCheck) {
                    readTargets();
                    nextTargetCheck = now + TARGET_CHECK_MS;
                }
                if (targets.isEmpty()) {
                    releaseClient();
                    stopSelf();
                    return;
                }
                render();
            } catch (RuntimeException e) {
                // The launcher may recreate a host or remove a widget during an update.
                Log.w("RoadWidget", "Widget frame was not delivered", e);
                lastStatus = null;
            }
            if (!destroyed) worker.postDelayed(this, FRAME_INTERVAL_MS);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        manager = AppWidgetManager.getInstance(this);
        Intent settings = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        // FLAG_IMMUTABLE was introduced in API 23. Build against KitKat as well.
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= 0x04000000;
        openSettings = PendingIntent.getActivity(this, 0, settings, flags);
        thread = new HandlerThread("road-widget");
        thread.start();
        worker = new Handler(thread.getLooper());
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(screenReceiver, filter);
    }

    private void requestUpdate() {
        worker.removeCallbacks(reload);
        worker.post(reload);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        requestUpdate();
        return START_STICKY;
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    @Override public void onDestroy() {
        destroyed = true;
        unregisterReceiver(screenReceiver);
        worker.removeCallbacksAndMessages(null);
        worker.post(new Runnable() {
            @Override public void run() {
                releaseClient();
                thread.quit();
            }
        });
        super.onDestroy();
    }

    private void releaseClient() {
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
        lastFrame = null;
        lastStatus = null;
    }

    private void readTargets() {
        Map<Integer, ArrayList<Integer>> updated = new LinkedHashMap<Integer, ArrayList<Integer>>();
        boolean landscape = getResources().getConfiguration().orientation
                == Configuration.ORIENTATION_LANDSCAPE;
        for (int id : manager.getAppWidgetIds(new ComponentName(this, RoadWidget.class))) {
            Bundle opts = manager.getAppWidgetOptions(id);
            int width = opts.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
                    : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            int height = opts.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                    : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            if (width <= 0 || height <= 0) {
                width = 320;
                height = 400;
            }
            float density = getResources().getDisplayMetrics().density;
            float scale = Math.min(density, Math.min((float) MAX_WIDTH / width,
                    (float) MAX_HEIGHT / height));
            int pixelsWide = Math.max(1, Math.round(width * scale));
            int pixelsHigh = Math.max(1, Math.round(height * scale));
            int size = (pixelsWide << 16) | pixelsHigh;
            ArrayList<Integer> ids = updated.get(size);
            if (ids == null) {
                ids = new ArrayList<Integer>();
                updated.put(size, ids);
            }
            ids.add(id);
        }
        if (!targets.equals(updated)) lastStatus = null;
        targets = updated;
    }

    private void render() {
        SharedPreferences prefs = getSharedPreferences("widget", MODE_PRIVATE);
        boolean sim = !"live".equals(prefs.getString("mode", "sim"));
        String host = prefs.getString("host", "").trim();
        int port = prefs.getInt("port", 7000);
        if (client != null && (sim || !host.equals(clientHost) || port != clientPort)) {
            releaseClient();
        }
        RoadFrame frame;
        String status;
        if (sim) {
            frame = SimFrames.at(SimClock.seconds());
            status = "시뮬레이션";
        } else if (host.length() == 0 || port < 1 || port > 65535) {
            frame = null;
            status = "콤마 연결 주소를 설정하세요";
        } else {
            if (client == null) {
                client = LivePool.acquire(host, port);
                clientHost = host;
                clientPort = port;
            }
            frame = client.snapshot();
            status = client.status();
        }
        if (!sim && lastStatus != null && lastStatus.equals(status) && lastFrame == frame) {
            return;
        }
        for (Map.Entry<Integer, ArrayList<Integer>> entry : targets.entrySet()) {
            if (destroyed) return;
            int size = entry.getKey();
            Bitmap bitmap = RoadRenderer.draw(getResources(), size >>> 16, size & 0xffff,
                    frame, sim, status);
            RemoteViews views = new RemoteViews(getPackageName(), R.layout.road_widget);
            views.setImageViewBitmap(R.id.road_image, bitmap);
            views.setViewVisibility(R.id.loading, View.GONE);
            views.setOnClickPendingIntent(R.id.widget_root, openSettings);
            int[] ids = new int[entry.getValue().size()];
            for (int i = 0; i < ids.length; i++) ids[i] = entry.getValue().get(i);
            manager.updateAppWidget(ids, views);
        }
        lastFrame = frame;
        lastStatus = status;
    }
}
