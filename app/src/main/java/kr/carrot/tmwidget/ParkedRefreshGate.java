package kr.carrot.tmwidget;

import java.io.IOException;
import java.io.InterruptedIOException;

/** A parking event can arrive while HMG is still joining the owner's home Wi-Fi. */
final class ParkedRefreshGate {
    static final long JOIN_WAIT_MS = 100_000;
    private static final long POLL_MS = 3000;

    interface State {
        boolean enabled();
        boolean parked() throws IOException;
        boolean homeWifi();
        long elapsed();
        void pause(long ms) throws InterruptedException;
    }

    static boolean awaitHome(State state) throws IOException, InterruptedException {
        long start = state.elapsed();
        while (state.enabled() && state.parked()) {
            if (state.homeWifi()) return state.enabled();
            long remaining = JOIN_WAIT_MS - (state.elapsed() - start);
            if (remaining <= 0) return false;
            state.pause(Math.min(POLL_MS, remaining));
        }
        return false;
    }

    static void requireHome(State state) throws IOException {
        if (!state.enabled() || !state.parked() || !state.homeWifi() || !state.enabled())
            throw new InterruptedIOException("주차 또는 홈 Wi-Fi 연결 조건이 바뀌었습니다.");
    }
}
