package kr.carrot.tmwidget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;

public final class RoadWidget extends AppWidgetProvider {
    static final String CYCLE = "kr.carrot.tmwidget.CYCLE_CAMERA";
    static final String EXTRA_VIEW = "kr.carrot.tmwidget.VIEW_PRESET";
    private static final float[] YAW = {0f, 55f, 180f, -55f};

    static float yawDegrees(int preset) {
        return preset >= 0 && preset < YAW.length ? YAW[preset] : 0f;
    }

    static int preset(SharedPreferences prefs, int id) {
        int saved = prefs.getInt("view_" + id, 0);
        return saved >= 0 && saved < YAW.length ? saved : 0;
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (CYCLE.equals(intent.getAction())) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,
                    AppWidgetManager.INVALID_APPWIDGET_ID);
            int[] ids = AppWidgetManager.getInstance(context)
                    .getAppWidgetIds(new ComponentName(context, RoadWidget.class));
            for (int installed : ids) {
                if (installed == id) {
                    SharedPreferences prefs = context.getSharedPreferences("widget", Context.MODE_PRIVATE);
                    prefs.edit().putInt("view_" + id, (preset(prefs, id) + 1) % YAW.length).apply();
                    refresh(context);
                    break;
                }
            }
            return;
        }
        super.onReceive(context, intent);
    }

    public static void refresh(Context context) {
        int[] ids = AppWidgetManager.getInstance(context)
                .getAppWidgetIds(new ComponentName(context, RoadWidget.class));
        if (ids.length > 0) {
            context.startService(new Intent(context, WidgetService.class));
        } else {
            context.stopService(new Intent(context, WidgetService.class));
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
            int id, Bundle options) {
        refresh(context);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        SharedPreferences.Editor editor = context.getSharedPreferences("widget", Context.MODE_PRIVATE).edit();
        for (int id : ids) editor.remove("view_" + id);
        editor.apply();
        refresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        context.stopService(new Intent(context, WidgetService.class));
    }
}
