package kr.carrot.tmwidget;

/** Placement rules for the floating return button, kept free of Android types for tests. */
final class FloatingBarGeometry {
    private FloatingBarGeometry() {}

    /**
     * Where the button rests: snapped to the nearer left/right edge and kept fully on screen.
     * A negative saved position means "never placed" and yields the default spot on the right,
     * a little above the middle, clear of the stock status bar and bottom dock.
     *
     * @return {x, y} of the button's top-left corner
     */
    static int[] rest(int x, int y, int width, int height, int screenW, int screenH, int margin) {
        int w = Math.max(0, width), h = Math.max(0, height);
        int maxX = Math.max(margin, screenW - w - margin);
        int maxY = Math.max(margin, screenH - h - margin);
        if (x < 0 || y < 0) return new int[]{maxX, clamp(Math.round(screenH * .32f), margin, maxY)};
        int centre = x + w / 2;
        int restX = centre < screenW / 2 ? margin : maxX;
        return new int[]{restX, clamp(y, margin, maxY)};
    }

    /** Position while dragging: follows the finger but never leaves the screen. */
    static int[] drag(int startX, int startY, float dx, float dy, int width, int height,
                      int screenW, int screenH) {
        int maxX = Math.max(0, screenW - Math.max(0, width));
        int maxY = Math.max(0, screenH - Math.max(0, height));
        return new int[]{clamp(Math.round(startX + dx), 0, maxX), clamp(Math.round(startY + dy), 0, maxY)};
    }

    /** True once the finger has travelled far enough that the gesture is a drag, not a tap. */
    static boolean dragging(float dx, float dy, int touchSlop) {
        return dx * dx + dy * dy > (float) touchSlop * touchSlop;
    }

    static int clamp(int value, int min, int max) {
        return value < min ? min : value > max ? max : value;
    }
}
