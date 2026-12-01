package kr.carrot.tmwidget;

/** Scale the transported panel bitmap under sustained load. Keep the aspect and HUD legibility. */
final class WidgetRasterBudget {
    private static final int[] SCALE = {100, 85, 72, 64};
    private final boolean opaque16;
    private int level, expensive, cheap;

    WidgetRasterBudget(boolean opaque16) {
        this.opaque16 = opaque16;
    }

    boolean compact() { return opaque16 || level > 0; }

    int width(int width, int height) { return scaled(width, width, height); }
    int height(int width, int height) { return scaled(height, width, height); }

    private int scaled(int value, int width, int height) {
        float ratio = Math.min(1f, Math.max(SCALE[level] / 100f, 192f / Math.min(width, height)));
        return Math.max(1, Math.round(value * ratio));
    }

    void sample(long millis) {
        // First reduce bitmap work/IPC; recover detail only after sustained spare capacity.
        if (millis >= 48) {
            cheap = 0;
            if (++expensive >= 3) {
                level = Math.min(SCALE.length - 1, level + 1);
                expensive = 0;
            }
        } else if (millis <= 24) {
            expensive = 0;
            if (++cheap >= 32) {
                level = Math.max(0, level - 1);
                cheap = 0;
            }
        } else {
            expensive = cheap = 0;
        }
    }
}
