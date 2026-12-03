package kr.carrot.tmwidget;

/** Maps real elapsed milliseconds to the recording, preserving position when the rate changes. */
final class ReplayClock {
    private long realStart, offset;
    private int rate;

    ReplayClock(long now, int rate) {
        realStart = now;
        this.rate = rate == 4 ? 4 : 1;
    }

    long position(long now) { return offset + Math.max(0, now - realStart) * rate; }

    void setRate(long now, int selected) {
        int next = selected == 4 ? 4 : 1;
        if (next == rate) return;
        offset = position(now);
        realStart = now;
        rate = next;
    }
}
