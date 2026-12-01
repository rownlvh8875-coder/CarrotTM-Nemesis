package kr.carrot.tmwidget;

public final class FramePacerTest {
    private static void expect(long got, long want) {
        if (got != want) throw new AssertionError("expected " + want + ", got " + got);
    }

    public static void main(String[] args) {
        FramePacer p = new FramePacer();
        // Active start-to-start 16 Hz class. A 45 ms draw leaves ~18 ms for host work.
        expect(p.next(1000, 1020, true, true), 1063);
        for (int i = 0; i < 30; i++) expect(p.next(1000, 1045, true, true), 1063);
        for (int i = 0; i < 3; i++) p.next(1000, 1070, true, true);
        expect(p.next(1000, 1070, true, true), 1100);
        for (int i = 0; i < 7; i++) expect(p.next(1000, 1010, true, true), 1100);
        expect(p.next(1000, 1010, true, true), 1080);
        for (int i = 0; i < 8; i++) p.next(1000, 1010, true, true);
        expect(p.next(1000, 1010, true, true), 1063);
        // Overdue renders skip the missed frame without charging another whole frame of idle time.
        expect(p.next(1000, 1500, true, true), 1536);
        for (int i = 0; i < 6; i++) p.next(1000, 1002, false, true);
        expect(p.next(1000, 1002, false, true), 1125);
        for (int i = 0; i < 6; i++) p.next(1000, 1002, false, true);
        expect(p.next(1000, 1002, false, true), 1250);
        expect(p.next(1000, 1010, true, true), 1063);
        expect(p.next(1000, 1005, true, false), 1505);
        expect(p.next(1000, 1005, true, true), 1063);

        WidgetRasterBudget raster = new WidgetRasterBudget(true);
        expect(raster.width(320, 400), 320);
        if (!raster.compact()) throw new AssertionError("opaque 16-bit KitKat transport");
        for (int i = 0; i < 9; i++) raster.sample(80);
        expect(raster.width(320, 400), 205);
        expect(raster.height(320, 400), 256);
        expect(raster.width(200, 400), 192);
        expect(raster.width(165, 350), 165);
        expect(raster.height(1, 1), 1);
        for (int i = 0; i < 96; i++) raster.sample(12);
        expect(raster.width(320, 400), 320);
        WidgetRasterBudget modern = new WidgetRasterBudget(false);
        if (modern.compact()) throw new AssertionError("modern full-detail transport");
        for (int i = 0; i < 3; i++) modern.sample(55);
        if (!modern.compact()) throw new AssertionError("adaptive compact transport");
        System.out.println("PASS 16 Hz target, continuous 45 ms draw, overload, idle/recovery and raster bounds");
    }
}
