package kr.carrot.tmwidget;

/** Trades a small amount of raster resolution for update frequency on slower hosts. */
final class WidgetRasterBudget {
    private static final int[] SCALE = {100, 85, 72};
    private int level;
    private int expensive;
    private int cheap;

    boolean compact() { return level > 0; }

    int width(int width, int height) {
        return scaled(width, width, height);
    }

    int height(int width, int height) {
        return scaled(height, width, height);
    }

    private int scaled(int value, int width, int height) {
        // Preserve text at small host sizes and maintain the requested aspect ratio.
        float ratio = Math.min(1f, Math.max(SCALE[level] / 100f, 224f / Math.min(width, height)));
        return Math.max(1, Math.round(value * ratio));
    }

    void sample(long millis) {
        if (millis >= 55) {
            cheap = 0;
            if (++expensive >= 4) {
                level = Math.min(SCALE.length - 1, level + 1);
                expensive = 0;
            }
        } else if (millis <= 23) {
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
