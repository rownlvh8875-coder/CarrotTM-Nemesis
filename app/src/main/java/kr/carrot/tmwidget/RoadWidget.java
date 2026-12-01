package kr.carrot.tmwidget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public final class RoadWidget extends AppWidgetProvider {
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
        refresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        context.stopService(new Intent(context, WidgetService.class));
    }
}
