package kr.carrot.tmwidget;

/** Selection and palette for the 3D scene, shared by settings and full-screen navigation. */
enum SceneTheme {
    CLASSIC(.52f, .073f),
    MINIMAL(.96f, .055f);

    static final String MINIMAL_SETTING = "minimal_scene";
    final float routeHalfWidth, laneHalfWidth;

    SceneTheme(float routeHalfWidth, float laneHalfWidth) {
        this.routeHalfWidth = routeHalfWidth;
        this.laneHalfWidth = laneHalfWidth;
    }

    static SceneTheme fromSetting(boolean minimal) { return minimal ? MINIMAL : CLASSIC; }

    int sceneryHaze(int color, float depth) {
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
        return this == MINIMAL ? gray(24 + luminance(color) * 54 / 100) : color;
    }

    private static int luminance(int color) {
        return (54 * ((color >> 16) & 255) + 183 * ((color >> 8) & 255) + 19 * (color & 255)) >> 8;
    }

    private static int gray(int value) { return 0xff000000 | (value << 16) | (value << 8) | value; }

    private static int blend(int start, int end, float amount) { return start + (int) ((end - start) * amount); }
}
