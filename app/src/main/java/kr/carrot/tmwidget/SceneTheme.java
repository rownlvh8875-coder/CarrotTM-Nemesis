package kr.carrot.tmwidget;

/** Selection and palette for the 3D scene, shared by settings and full-screen navigation. */
enum SceneTheme {
    CLASSIC(.52f, .073f, 0x2f9ce7df, new Overlay(0xff101b26, 0xe213202a, 0xff384951,
            0xff37505d, 0xff293f4b, 0xffedf3f3, 0xffb2c3ca, 0xff73dfcd, 0xffffb576)),
    MINIMAL(.96f, .055f, 0x2db2d7ff, new Overlay(0xff191919, 0xe2232323, 0xff484848,
            0xff505050, 0xff3c3c3c, 0xfff1f1f1, 0xffc3c3c3, 0xffa0cbff, 0xffdedede)),
    DAY(.96f, .055f, 0x349ad3f8, new Overlay(0xffe7ebee, 0xf3f7f8f9, 0xff879399,
            0xffcddbe2, 0xffdce5e9, 0xff182329, 0xff43535b, 0xff125486, 0xff743e18));

    static final String MINIMAL_SETTING = "minimal_scene";
    final float routeHalfWidth, laneHalfWidth;
    final int routeLight;
    final Overlay overlay;

    SceneTheme(float routeHalfWidth, float laneHalfWidth, int routeLight, Overlay overlay) {
        this.routeHalfWidth = routeHalfWidth;
        this.laneHalfWidth = laneHalfWidth;
        this.routeLight = routeLight;
        this.overlay = overlay;
    }

    static SceneTheme fromSetting(boolean minimal) { return minimal ? MINIMAL : CLASSIC; }

    int sceneryHaze(int color, float depth) {
        if (this == DAY) {
            float amount = Math.min(.88f, Math.max(0f, (depth - 16f) / 125f));
            return gray(blend(Math.min(211, 116 + luminance(color) * 3 / 5), 219, amount));
        }
        if (this == MINIMAL) {
            float amount = Math.min(.87f, Math.max(0f, (depth - 16f) / 122f));
            int value = 75 + (luminance(color) - 85) / 2;
            return gray(blend(value, 55, amount));
        }
        float amount = Math.min(.49f, Math.max(0f, (depth - 16f) / 164f));
        int r = blend((color >> 16) & 255, 45, amount);
        int g = blend((color >> 8) & 255, 60, amount);
        int b = blend(color & 255, 73, amount);
        return 0xff000000 | (r << 16) | (g << 8) | b;
    }

    int leadColor(int color) {
        if (this == DAY) return gray(38 + luminance(color) * 48 / 100);
        return this == MINIMAL ? gray(24 + luminance(color) * 54 / 100) : color;
    }

    /** Other radar vehicles: lighter than the lead so the car the driver follows stands out. */
    int otherColor(int color) {
        if (this == DAY) return gray(98 + luminance(color) * 40 / 100);
        return this == MINIMAL ? gray(110 + luminance(color) * 45 / 100) : color;
    }

    private static int luminance(int color) {
        return (54 * ((color >> 16) & 255) + 183 * ((color >> 8) & 255) + 19 * (color & 255)) >> 8;
    }

    private static int gray(int value) { return 0xff000000 | (value << 16) | (value << 8) | value; }

    private static int blend(int start, int end, float amount) { return start + (int) ((end - start) * amount); }

    static final class Overlay {
        final int background, panel, border, pressed, focused, text, muted, active, secondaryStatus;

        Overlay(int background, int panel, int border, int pressed, int focused,
                int text, int muted, int active, int secondaryStatus) {
            this.background = background;
            this.panel = panel;
            this.border = border;
            this.pressed = pressed;
            this.focused = focused;
            this.text = text;
            this.muted = muted;
            this.active = active;
            this.secondaryStatus = secondaryStatus;
        }
    }
}
