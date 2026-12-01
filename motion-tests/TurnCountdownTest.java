package kr.carrot.tmwidget;

public final class TurnCountdownTest {
    private static NavInfo nav(int metres) {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.COMMA;
        b.road = "강변로";
        b.turn = "우회전";
        b.turnM = metres;
        return b.build();
    }

    private static void expect(int actual, int wanted, String reason) {
        if (actual != wanted) throw new AssertionError(reason + ": expected " + wanted + " got " + actual);
    }

    private static TurnCountdown moving() {
        TurnCountdown c = new TurnCountdown();
        expect(c.sample(nav(110), 36, 0), 110, "first raw");
        expect(c.sample(nav(105), 36, 500), 105, "first downward report");
        expect(c.sample(nav(105), 36, 900), 105, "two drops required");
        expect(c.sample(nav(100), 36, 1000), 100, "second downward report");
        expect(c.sample(nav(100), 36, 1250), 98, "live intermediate distance");
        return c;
    }

    private static void changed(NavInfo change, String description) {
        TurnCountdown c = moving();
        expect(c.sample(change, 36, 1300), change.turnM, description);
        expect(c.sample(change, 36, 1600), change.turnM, "new context waits for raw observations");
    }

    public static void main(String[] args) {
        TurnCountdown c = moving();
        NavInfo last = nav(100);
        expect(c.sample(last, 36, 1450), 96, "450 ms elapsed");
        expect(c.sample(last, 36, 2600), 96, "hold clipped prediction");
        expect(c.sample(last, 4, 2800), 96, "slowing while still moving cannot count backwards");
        expect(c.sample(nav(98), 36, 3400), 98, "late actual report is authoritative");
        expect(c.sample(nav(98), 36, 3800), 98, "long packet interval disarms interpolation");
        expect(last.turnM, 100, "source remains unchanged");
        c = moving();
        expect(c.sample(last, 0, 1350), 100, "stationary uses raw");
        expect(c.sample(last, 36, 1450), 100, "fresh training after stop");
        c = moving();
        expect(c.sample(last, 36, 3500), 100, "sampling gap clears history");
        c = moving();
        expect(c.sample(last, 36, 1200), 100, "backwards clock");
        c = moving();
        expect(c.sample(nav(95), 36, 1251), 95, "raw update wins");
        expect(c.sample(nav(62), 36, 1450), 62, "implausible jump");
        expect(c.sample(nav(62), 36, 1810), 62, "jump disarms countdown");
        c = moving();
        expect(c.sample(nav(104), 36, 1400), 104, "increasing reading");
        expect(c.sample(nav(104), 36, 1750), 104, "increase disarms countdown");
        c = moving();
        expect(c.sample(null, 36, 1400), -1, "lost navigation");
        expect(c.sample(last, 36, 1650), 100, "reacquisition uses raw");
        c = moving();
        c.reset();
        expect(c.sample(last, 36, 1450), 100, "manual reset");

        NavInfo.Builder b = new NavInfo.Builder(last); b.road = "새 도로"; changed(b.build(), "road changed");
        b = new NavInfo.Builder(last); b.turn = "좌회전"; changed(b.build(), "maneuver changed");
        b = new NavInfo.Builder(last); b.source = NavInfo.BRIDGE; changed(b.build(), "source changed");
        b = new NavInfo.Builder(last); b.junctionM = 80; changed(b.build(), "new junction");
        b = new NavInfo.Builder(last); b.sdiPresent = true; b.sdiM = 40; b.sdiType = 3; changed(b.build(), "new camera");
        b = new NavInfo.Builder(last); b.source = NavInfo.SIM; changed(b.build(), "demo retains own analytical distance");
        b = new NavInfo.Builder(last); b.suppressManeuver = true; changed(b.build(), "off route");
        changed(nav(301), "outside near-turn range");

        c = new TurnCountdown();
        c.sample(nav(31), 108, 0);
        c.sample(nav(16), 108, 500);
        c.sample(nav(1), 108, 1000);
        expect(c.sample(nav(1), 108, 1450), 1, "never invent arrival");
        expect(c.sample(nav(0), 108, 1500), 0, "explicit zero");
        c = new TurnCountdown();
        c.sample(nav(300), 108, 0);
        c.sample(nav(285), 108, 500);
        c.sample(nav(270), 108, 1000);
        expect(c.sample(nav(270), 108, 1450), 265, "fast movement clipped to five metres");
        c = new TurnCountdown();
        b = new NavInfo.Builder(nav(100));
        b.source = NavInfo.BRIDGE;
        c.sample(b.build(), 36, 0);
        b.turnM = 79; c.sample(b.build(), 36, 2100);
        b.turnM = 58; c.sample(b.build(), 36, 4200);
        expect(c.sample(b.build(), 36, 4500), 55, "two-second bridge poll allows I/O and display jitter");
        System.out.println("PASS measured turn countdown, source/route/event resets, stale/stop, time/distance caps and arrival");
    }
}
