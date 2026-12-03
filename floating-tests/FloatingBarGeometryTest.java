package kr.carrot.tmwidget;

import java.util.Arrays;

public final class FloatingBarGeometryTest {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    private static void same(int[] actual, int x, int y, String what) {
        check(actual[0] == x && actual[1] == y, what + ": " + Arrays.toString(actual));
    }

    public static void main(String[] args) {
        int sw = 1280, sh = 720, w = 160, h = 56, m = 8;
        // Never placed: right edge, about a third down.
        same(FloatingBarGeometry.rest(-1, -1, w, h, sw, sh, m), sw - w - m, 230, "default spot");
        // Released left of centre snaps left, right of centre snaps right.
        same(FloatingBarGeometry.rest(400, 300, w, h, sw, sh, m), m, 300, "snap left");
        same(FloatingBarGeometry.rest(700, 300, w, h, sw, sh, m), sw - w - m, 300, "snap right");
        // Kept on screen vertically.
        same(FloatingBarGeometry.rest(10, 2, w, h, sw, sh, m), m, m, "clamp top");
        same(FloatingBarGeometry.rest(10, 9999, w, h, sw, sh, m), m, sh - h - m, "clamp bottom");
        // A saved spot from a larger screen still lands inside a smaller one.
        same(FloatingBarGeometry.rest(1800, 1000, w, h, 800, 480, m), 800 - w - m, 480 - h - m, "smaller screen");
        // Button wider than the screen degrades to the margin instead of a negative position.
        same(FloatingBarGeometry.rest(0, 0, 2000, 900, sw, sh, m), m, m, "oversized button");

        // Drag follows the finger, clamped to the screen.
        same(FloatingBarGeometry.drag(100, 100, 50.4f, -20.6f, w, h, sw, sh), 150, 79, "drag");
        same(FloatingBarGeometry.drag(100, 100, -500, -500, w, h, sw, sh), 0, 0, "drag clamp low");
        same(FloatingBarGeometry.drag(100, 100, 5000, 5000, w, h, sw, sh), sw - w, sh - h, "drag clamp high");

        // Tap versus drag.
        check(!FloatingBarGeometry.dragging(3, 4, 5), "5 px is still a tap");
        check(FloatingBarGeometry.dragging(3, 5, 5), "beyond slop is a drag");
        System.out.println("PASS floating bar: default spot, edge snap, clamping, drag, tap/drag threshold");
    }
}
