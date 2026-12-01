package kr.carrot.tmwidget;

public final class FramePacerTest {
    private static void expect(long got, long want) {
        if (got != want) throw new AssertionError("expected " + want + ", got " + got);
    }

    public static void main(String[] args) {
        FramePacer p = new FramePacer();
        expect(p.next(1000, 1020, true, true), 1125); // Start-to-start, rather than after rendering.
        p.next(1000, 1050, true, true);
        p.next(1000, 1050, true, true);
        expect(p.next(1000, 1050, true, true), 1167);
        for (int i = 0; i < 15; i++) expect(p.next(1000, 1010, true, true), 1167);
        expect(p.next(1000, 1010, true, true), 1125);
        expect(p.next(1000, 1500, true, true), 1625);
        for (int i = 0; i < 6; i++) p.next(1000, 1002, false, true);
        expect(p.next(1000, 1002, false, true), 1250);
        expect(p.next(1000, 1005, true, true), 1125);
        expect(p.next(1000, 1005, true, false), 1505);
        expect(p.next(1000, 1005, true, true), 1125);
        WidgetRasterBudget raster = new WidgetRasterBudget();
        expect(raster.width(320, 400), 320);
        for (int i = 0; i < 8; i++) raster.sample(80);
        expect(raster.width(320, 400), 230);
        expect(raster.height(320, 400), 288);
        expect(raster.width(165, 350), 165); // Preserve narrow panels.
        if (!raster.compact()) throw new AssertionError("compact transport");
        for (int i = 0; i < 64; i++) raster.sample(12);
        expect(raster.width(320, 400), 320);
        if (raster.compact()) throw new AssertionError("full-size transport");
        System.out.println("PASS active, steady, overloaded, recovering and idle frame scheduling and raster budget");
    }
}
