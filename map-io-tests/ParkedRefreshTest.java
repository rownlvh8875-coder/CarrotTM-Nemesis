package kr.carrot.tmwidget;

import java.io.IOException;
import java.io.InterruptedIOException;

public class ParkedRefreshTest {
    private static final class Fake implements ParkedRefreshGate.State {
        long now, homeAt = Long.MAX_VALUE, unparkAt = Long.MAX_VALUE, disableAt = Long.MAX_VALUE;
        boolean error;
        int parkedReads, wifiReads;
        public boolean enabled() { return now < disableAt; }
        public boolean parked() throws IOException {
            parkedReads++;
            if (error) throw new IOException("park state unavailable");
            return now < unparkAt;
        }
        public boolean homeWifi() { wifiReads++; return now >= homeAt; }
        public long elapsed() { return now; }
        public void pause(long ms) { now += ms; }
    }
    private static void expect(boolean value) {
        if (!value) throw new AssertionError("parking/home eligibility mismatch");
    }
    public static void main(String[] args) throws Exception {
        Fake s = new Fake();
        s.disableAt = 0;
        expect(!ParkedRefreshGate.awaitHome(s) && s.parkedReads==0 && s.wifiReads==0);
        s = new Fake(); s.unparkAt=0; s.homeAt=0;
        expect(!ParkedRefreshGate.awaitHome(s) && s.wifiReads==0);
        s = new Fake(); s.homeAt=8000;
        expect(ParkedRefreshGate.awaitHome(s) && s.now==9000);
        ParkedRefreshGate.requireHome(s);
        s.unparkAt=s.now;
        try { ParkedRefreshGate.requireHome(s); throw new AssertionError("left parking"); }
        catch (InterruptedIOException expected) {}
        s = new Fake(); s.homeAt=5000; s.unparkAt=2000;
        expect(!ParkedRefreshGate.awaitHome(s));
        s = new Fake(); s.homeAt=5000; s.disableAt=2000;
        expect(!ParkedRefreshGate.awaitHome(s));
        s = new Fake();
        expect(!ParkedRefreshGate.awaitHome(s) && s.now==ParkedRefreshGate.JOIN_WAIT_MS);
        try { ParkedRefreshGate.requireHome(s); throw new AssertionError("home Wi-Fi down"); }
        catch (InterruptedIOException expected) {}
        s = new Fake(); s.homeAt=0; s.error=true;
        try { ParkedRefreshGate.awaitHome(s); throw new AssertionError("no vehicle state"); }
        catch (IOException expected) { expect(s.wifiReads==0); }
        System.out.println("PASS delayed home join, off, unpark, home loss, timeout and absent HMG");
    }
}
