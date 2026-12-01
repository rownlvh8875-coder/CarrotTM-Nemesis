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
import android.graphics.Canvas;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.util.SparseArray;
import android.util.SparseIntArray;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

public final class WidgetService extends Service {
    private static final long TARGET_CHECK_MS = 30000;
    // An ARGB frame stays below 624 KiB, including on high-density phone hosts.
    private static final int MAX_WIDTH = 360;
    private static final int MAX_HEIGHT = 440;

    private HandlerThread thread;
    private Handler worker;
    private AppWidgetManager manager;
    private final PendingIntent[] openOrbit = new PendingIntent[4];
    private final SparseArray<PendingIntent> cycleButtons = new SparseArray<PendingIntent>();
    private final SparseIntArray presets = new SparseIntArray();
    private int clickFlags;
    private OrbitRenderer orbit;
    private volatile boolean destroyed;
    private volatile boolean screenOn;

    // Only the worker thread accesses the client, widget sizes and last-frame state.
    private final DriveSource source = new DriveSource();
    private final FramePacer pacer = new FramePacer();
    private final WidgetRasterBudget raster = new WidgetRasterBudget();
    private Map<Integer, ArrayList<Integer>> targets =
            new LinkedHashMap<Integer, ArrayList<Integer>>();
    private long nextTargetCheck;
    private RoadFrame lastFrame;
    private String lastStatus;

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            screenOn = Intent.ACTION_SCREEN_ON.equals(intent.getAction());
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
            long started = SystemClock.uptimeMillis();
            boolean published = false;
            if (!screenOn) {
                releaseSource();
                return;
            }
            try {
                long now = SystemClock.elapsedRealtime();
                if (now >= nextTargetCheck) {
                    readTargets();
                    nextTargetCheck = now + TARGET_CHECK_MS;
                }
                if (targets.isEmpty()) {
                    releaseSource();
                    stopSelf();
                    return;
                }
                published = render();
            } catch (RuntimeException e) {
                // The launcher may recreate a host or remove a widget during an update.
                Log.w("RoadWidget", "Widget frame was not delivered", e);
                lastStatus = null;
            }
            if (!destroyed) {
                long finished = SystemClock.uptimeMillis();
                if (published && lastFrame != null) raster.sample(finished - started);
                long next = pacer.next(started, finished, published, lastFrame != null && lastStatus != null);
                worker.postAtTime(this, next);
            }
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        manager = AppWidgetManager.getInstance(this);
        clickFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) clickFlags |= 0x04000000; // FLAG_IMMUTABLE
        for (int i = 0; i < openOrbit.length; i++) {
            Intent open = new Intent(this, OrbitActivity.class)
                    .putExtra(RoadWidget.EXTRA_VIEW, i)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            openOrbit[i] = PendingIntent.getActivity(this, i, open, clickFlags);
        }
        thread = new HandlerThread("road-widget");
        thread.start();
        worker = new Handler(thread.getLooper());
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(screenReceiver, filter);
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        screenOn = power.isScreenOn();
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
                releaseSource();
                thread.quit();
            }
        });
        super.onDestroy();
    }

    private void releaseSource() {
        source.close();
        pacer.reset();
        lastFrame = null;
        lastStatus = null;
    }

    private void readTargets() {
        Map<Integer, ArrayList<Integer>> updated = new LinkedHashMap<Integer, ArrayList<Integer>>();
        boolean landscape = getResources().getConfiguration().orientation
                == Configuration.ORIENTATION_LANDSCAPE;
        presets.clear();
        SharedPreferences prefs = getSharedPreferences("widget", MODE_PRIVATE);
        for (int id : manager.getAppWidgetIds(new ComponentName(this, RoadWidget.class))) {
            presets.put(id, RoadWidget.preset(prefs, id));
            if (cycleButtons.get(id) == null) {
                Intent cycle = new Intent(this, RoadWidget.class).setAction(RoadWidget.CYCLE)
                        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
                cycleButtons.put(id, PendingIntent.getBroadcast(this, id, cycle, clickFlags));
            }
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
        for (int i = cycleButtons.size() - 1; i >= 0; i--) {
            if (presets.indexOfKey(cycleButtons.keyAt(i)) < 0) cycleButtons.removeAt(i);
        }
    }

    private boolean render() {
        SharedPreferences prefs = getSharedPreferences("widget", MODE_PRIVATE);
        source.update(prefs);
        boolean sim = source.simulation();
        RoadFrame frame = source.frame();
        String status = source.status();
        if (!sim && lastStatus != null && lastStatus.equals(status) && lastFrame == frame) {
            return false;
        }
        for (Map.Entry<Integer, ArrayList<Integer>> entry : targets.entrySet()) {
            if (destroyed) return false;
            int size = entry.getKey();
            int width = size >>> 16, height = size & 0xffff;
            int w = raster.width(width, height), h = raster.height(width, height);
            Bitmap[] pictures = new Bitmap[openOrbit.length];
            for (int id : entry.getValue()) {
                int preset = presets.get(id);
                if (pictures[preset] == null) pictures[preset] = renderPreset(preset, w, h, frame, sim, status);
                RemoteViews views = new RemoteViews(getPackageName(), R.layout.road_widget);
                views.setImageViewBitmap(R.id.road_image, pictures[preset]);
                views.setViewVisibility(R.id.loading, View.GONE);
                views.setOnClickPendingIntent(R.id.widget_root, openOrbit[preset]);
                views.setOnClickPendingIntent(R.id.cycle_camera, cycleButtons.get(id));
                manager.updateAppWidget(id, views);
            }
        }
        lastFrame = frame;
        lastStatus = status;
        return true;
    }

    private Bitmap renderPreset(int preset, int w, int h, RoadFrame frame, boolean sim, String status) {
        if (preset == 0) return RoadRenderer.draw(getResources(), w, h, frame, sim, status, raster.compact());
        if (orbit == null) {
            orbit = new OrbitRenderer();
            orbit.setWidgetPanel(true); // The shared panel HUD draws here above the orbit scene.
        }
        Bitmap.Config format = raster.compact() ? Bitmap.Config.RGB_565 : Bitmap.Config.ARGB_8888;
        Bitmap image = Bitmap.createBitmap(w, h, format);
        Canvas canvas = new Canvas(image);
        orbit.draw(canvas, w, h, frame, RoadWidget.yawDegrees(preset), 32f, 1f, getResources());
        RoadRenderer.paintHud(getResources(), canvas, w, h, frame, sim, status);
        return image;
    }
}
