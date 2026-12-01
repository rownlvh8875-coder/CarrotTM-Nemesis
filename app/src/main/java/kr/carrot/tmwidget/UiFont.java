package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Typeface;

/** Loads the bundled bold Hangul typeface, including on older head units. */
public final class UiFont {
    private static Typeface bold;

    private UiFont() {}

    public static synchronized Typeface get(Resources resources) {
        if (bold != null) return bold;
        if (resources == null) return Typeface.DEFAULT;
        try {
            bold = Typeface.createFromAsset(resources.getAssets(), "fonts/tm_road_ui.ttf");
        } catch (RuntimeException unavailable) {
            // Some test contexts expose only framework assets.
            return Typeface.DEFAULT;
        }
        return bold;
    }
}
