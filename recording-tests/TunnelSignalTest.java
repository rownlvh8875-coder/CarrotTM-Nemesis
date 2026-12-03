package kr.carrot.tmwidget;

import java.util.ArrayList;

/** Deterministic display ticks; the booleans are already expired by the original navigation providers. */
public final class TunnelSignalTest {
    private static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    private static boolean sample(TunnelSignalDiagnostics d, StockPositionClock stock, boolean inside,
                                  boolean outside, boolean available, long now) {
        stock.observe(now, available ? now + 4000 : now);
        return d.sample(inside, outside, stock, now);
    }

    private static void delayedDisplay() {
        TunnelSignalDiagnostics d = new TunnelSignalDiagnostics();
        StockPositionClock stock = new StockPositionClock();
        stock.observe(0, 3000);
        check(d.sample(true, false, stock, 100), "mapped entry with a fresh stock fix");
        stock.observe(2000, 3000); // The file repeated its old packet. It still expires at 3000.
        check(!d.sample(false, false, stock, 2200), "2.1s late display retains verified reader continuity");
        stock.observe(4000, 4000);
        stock.observe(6000, 10000); // A new stock fix arrived while rendering was stalled.
        check(!d.sample(false, false, stock, 6500) && d.lossMs() == 3000,
                "reader preserves the complete stock outage between UI samples");
        stock.observe(8000, 12000);
        check(d.sample(false, true, stock, 8100) && d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 3000,
                "exit keeps the same observed passage and accumulated duration");

        stock.observe(10000, 10000);
        d.sample(true, false, stock, 10100);
        stock.observe(12000, 12000);
        d.sample(false, false, stock, 12400);
        stock.observe(22000, 22000); // Neither UI nor reader observed the intervening suspension.
        check(d.sample(false, false, stock, 22000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 2300,
                "a real reader discontinuity cannot fabricate time or entry");
        d.sample(true, false, stock, 22100);
        check(d.sample(false, false, stock, 28000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 0,
                "stopped reader also interrupts without another poll");
    }

    public static void main(String[] args) {
        delayedDisplay();
        StockPositionClock stock = new StockPositionClock();
        ArrayList<byte[]> packets = new ArrayList<byte[]>();
        ArrayList<Long> times = new ArrayList<Long>();
        DriveCapture.Sink sink = (source, mono, wall, payload) -> {
            check(source == DriveLog.TUNNEL_SIGNAL && payload.length == 5, "fixed duration-only payload");
            packets.add(payload);
            times.add(mono);
        };
        DriveCapture.setSink(sink);
        TunnelSignalDiagnostics d = new TunnelSignalDiagnostics();
        check(!sample(d, stock, false, false, false, 0) && !d.stop(), "a blackout cannot infer entry");

        check(sample(d, stock, true, false, true, 100), "actual inside starts an observation");
        sample(d, stock, false, false, true, 200); // Missing heading only: the stock fix is still available.
        sample(d, stock, false, false, false, 500);
        sample(d, stock, true, false, true, 1200);
        sample(d, stock, true, false, false, 1400); // Stock is missing even while another provider matches the map.
        for (int time = 1500; time <= 31000; time += 100) sample(d, stock, false, false, false, time);
        sample(d, stock, false, false, true, 31200); // Stock resumes with no heading before exit is localized.
        check(sample(d, stock, false, true, true, 31400), "actual outside completes the observation");
        check(d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 30500, "two stock blackouts, heading-only excluded");
        check(times.size() == 5 && times.get(1) == 10100 && times.get(2) == 20100 && times.get(3) == 30100,
                "one start, three checkpoints, one completion");
        check(TunnelSignalDiagnostics.decode(packets.get(1)) == 9400 && TunnelSignalDiagnostics.decode(packets.get(4)) == 30500,
                "checkpoints are cumulative");
        check(!d.stop() && !sample(d, stock, false, true, true, 31500), "no duplicate exit");

        sample(d, stock, true, false, true, 32000);
        sample(d, stock, false, false, true, 32100);
        sample(d, stock, false, true, true, 32200);
        check(d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 0, "uninterrupted stock reception reports zero");

        sample(d, stock, true, false, false, 33000);
        sample(d, stock, false, false, false, 33770);
        check(d.stop() && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 770
                && times.get(times.size() - 1) == 33770, "shutdown saves only measured time");
        sample(d, stock, true, false, false, 40000);
        sample(d, stock, false, false, false, 40500);
        check(sample(d, stock, false, true, false, 75000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 500,
                "sleep cannot create a fabricated blackout");
        sample(d, stock, true, false, false, 76000);
        check(sample(d, stock, false, true, true, 70000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 0,
                "clock rollback abandons the interval");

        int before = packets.size();
        DriveCapture.setSink(null);
        sample(d, stock, true, false, false, 80000);
        sample(d, stock, false, false, false, 80250);
        DriveCapture.setSink(sink);
        sample(d, stock, false, false, false, 80500);
        sample(d, stock, false, false, false, 81100);
        DriveCapture.setSink(null);
        check(packets.size() == before + 2 && times.get(before) == 80500 && times.get(before + 1) == 81100,
                "in-place recording starts and stops on its observed samples");
        check(TunnelSignalDiagnostics.decode(packets.get(before)) == 0 && packets.get(before + 1)[0] == TunnelSignalDiagnostics.INTERRUPTED
                && TunnelSignalDiagnostics.decode(packets.get(before + 1)) == 600, "mid-tunnel capture saves only opt-in loss");
        sample(d, stock, false, false, false, 81900);
        DriveCapture.setSink(sink);
        sample(d, stock, false, false, false, 82500);
        sample(d, stock, false, true, true, 82900);
        check(d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 2900, "diagnostics retains the complete measurement");
        check(packets.size() == before + 4 && TunnelSignalDiagnostics.decode(packets.get(before + 2)) == 0
                && packets.get(before + 3)[0] == TunnelSignalDiagnostics.COMPLETE && TunnelSignalDiagnostics.decode(packets.get(before + 3)) == 400,
                "reenabling the same sink starts a fresh recording baseline");
        sample(d, stock, true, false, false, 84000);
        DriveCapture.setSink(null);
        DriveCapture.setSink(sink);
        sample(d, stock, false, true, true, 84500);
        check(d.lossMs() == 500 && packets.size() == before + 6, "no samples inside for the new period");
        DriveCapture.setSink(null);
        System.out.println("PASS tunnel signal checkpoints, cumulative duration, zero, interruption, pause and opt-in boundaries");
    }
}
