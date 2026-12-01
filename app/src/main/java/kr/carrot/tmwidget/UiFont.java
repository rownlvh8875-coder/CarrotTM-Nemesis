package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Typeface;

/** Reads the dashboard's Hangul typeface on systems whose fallback font has no Korean glyphs. */
public final class UiFont {
    private static Typeface regular;

    private UiFont() {}

    public static synchronized Typeface get(Resources resources) {
        if (regular != null) return regular;
        if (resources == null) return Typeface.DEFAULT;
        try {
            regular = Typeface.createFromAsset(resources.getAssets(), "fonts/tm_road_ui.ttf");
        } catch (RuntimeException unavailable) {
            // Some widget preview/test contexts expose only framework assets.
            return Typeface.DEFAULT;
        }
        return regular;
    }
}
