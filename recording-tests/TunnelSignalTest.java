package kr.carrot.tmwidget;

import java.util.ArrayList;

/** Deterministic display ticks; the booleans are already expired by the original navigation providers. */
public final class TunnelSignalTest {
    private static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        ArrayList<byte[]> packets = new ArrayList<byte[]>();
        ArrayList<Long> times = new ArrayList<Long>();
        DriveCapture.Sink sink = (source, mono, wall, payload) -> {
            check(source == DriveLog.TUNNEL_SIGNAL && payload.length == 5, "fixed duration-only payload");
            packets.add(payload);
            times.add(mono);
        };
        DriveCapture.setSink(sink);
        TunnelSignalDiagnostics d = new TunnelSignalDiagnostics();
        check(!d.sample(false, false, false, 0) && !d.stop(), "a blackout cannot infer entry");

        check(d.sample(true, false, true, 100), "actual inside starts an observation");
        d.sample(false, false, true, 200); // Missing heading only: the stock fix is still available.
        d.sample(false, false, false, 500);
        d.sample(true, false, true, 1200);
        d.sample(true, false, false, 1400); // Stock is missing even while another provider matches the map.
        for (int time = 1500; time <= 31000; time += 100) d.sample(false, false, false, time);
        d.sample(false, false, true, 31200); // Stock resumes with no heading before exit is localized.
        check(d.sample(false, true, true, 31400), "actual outside completes the observation");
        check(d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 30500, "two stock blackouts, heading-only excluded");
        check(times.size() == 5 && times.get(1) == 10100 && times.get(2) == 20100 && times.get(3) == 30100,
                "one start, three checkpoints, one completion");
        check(TunnelSignalDiagnostics.decode(packets.get(1)) == 9400 && TunnelSignalDiagnostics.decode(packets.get(4)) == 30500,
                "checkpoints are cumulative");
        check(!d.stop() && !d.sample(false, true, true, 31500), "no duplicate exit");

        d.sample(true, false, true, 32000);
        d.sample(false, false, true, 32100);
        d.sample(false, true, true, 32200);
        check(d.state() == TunnelSignalDiagnostics.COMPLETE && d.lossMs() == 0, "uninterrupted stock reception reports zero");

        d.sample(true, false, false, 33000);
        d.sample(false, false, false, 33770);
        check(d.stop() && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 770
                && times.get(times.size() - 1) == 33770, "shutdown saves only measured time");
        d.sample(true, false, false, 40000);
        d.sample(false, false, false, 40500);
        check(d.sample(false, true, false, 75000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 500,
                "sleep cannot create a fabricated blackout");
        d.sample(true, false, false, 76000);
        check(d.sample(false, true, true, 70000) && d.state() == TunnelSignalDiagnostics.INTERRUPTED && d.lossMs() == 0,
                "clock rollback abandons the interval");

        int before = packets.size();
        DriveCapture.setSink(null);
        d.sample(true, false, false, 80000);
        DriveCapture.setSink(sink);
        d.sample(false, true, true, 81000);
        check(d.lossMs() == 1000 && packets.size() == before, "new recorder cannot include a preceding unrecorded interval");
        d.sample(true, false, false, 82000);
        DriveCapture.setSink(null);
        DriveCapture.setSink(sink);
        d.sample(false, true, true, 82500);
        check(d.lossMs() == 500 && packets.size() == before + 1, "off/on between samples starts a new opt-in period");
        DriveCapture.setSink(null);
        System.out.println("PASS tunnel signal checkpoints, cumulative duration, zero, interruption, pause and opt-in boundaries");
    }
}
