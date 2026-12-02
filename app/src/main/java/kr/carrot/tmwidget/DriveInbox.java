package kr.carrot.tmwidget;

import java.util.ArrayDeque;

/** The only lock shared with live callbacks protects memory, never disk operations. */
final class DriveInbox implements DriveCapture.Sink {
    static final int GAP = -1, SAVE = -2, REPLACE = -3;
    static final class Event {
        final int source;
        final long mono, wall;
        final byte[] payload;
        Event(int source, long mono, long wall, byte[] payload) {
            this.source = source;
            this.mono = mono;
            this.wall = wall;
            this.payload = payload;
        }
    }

    private final ArrayDeque<Event> queue = new ArrayDeque<Event>();
    private final int maxItems, maxBytes;
    private int bytes;
    private long acceptedSince, lastAt, minuteStart = -1, currentBytes, lastMinute = -1, dropped;
    private boolean gapQueued, saveQueued, accepting;

    DriveInbox(int maxItems, int maxBytes) { this.maxItems = maxItems; this.maxBytes = maxBytes; }

    synchronized void enable(boolean enabled) {
        if (enabled == accepting) return;
        accepting = enabled;
        minuteStart = -1;
        currentBytes = 0;
        long at = now();
        gap(at, System.currentTimeMillis());
        if (enabled) {
            acceptedSince = at;
            lastMinute = -1;
        }
        notifyAll();
    }
    static long now() { return DriveCapture.now(); }

    public synchronized void offer(int source, long mono, long wall, byte[] payload) {
        if (!accepting || mono < acceptedSince || payload == null || payload.length > DriveLog.MAX_PAYLOAD) return;
        if ((source == DriveLog.PRIMARY || source == DriveLog.NAV) && !compact(payload)) return;
        if (source == DriveLog.PRIMARY || source == DriveLog.NAV) {
            if (minuteStart < 0) minuteStart = mono;
            advanceMinute(mono);
            currentBytes += payload.length;
        }
        // Observations from concurrent sockets that enter the queue out of order share the last tick.
        mono = Math.max(lastAt, mono);
        lastAt = mono;
        if (queue.size() >= maxItems || bytes + (long)payload.length > maxBytes) {
            dropped++;
            gap(mono, wall);
            return;
        }
        queue.add(new Event(source, mono, wall, payload.clone()));
        bytes += payload.length;
        gapQueued = false;
        notifyAll();
    }

    private static boolean compact(byte[] p) {
        return p.length >= 4 && p[0] == 'C' && p[1] == 'V' && (p[2] == 'S' || p[2] == 'B') && p[3] == '1';
    }

    private void gap(long mono, long wall) {
        lastAt = Math.max(lastAt, mono);
        if (!gapQueued) queue.add(new Event(GAP, lastAt, wall, DriveCapture.EMPTY));
        gapQueued = true;
        notifyAll();
    }

    synchronized void save(boolean replace) {
        if (!saveQueued) queue.add(new Event(replace ? REPLACE : SAVE, now(), System.currentTimeMillis(), DriveCapture.EMPTY));
        saveQueued = true;
        notifyAll();
    }

    synchronized boolean saving() { return saveQueued; }
    synchronized void saved() { saveQueued = false; }

    synchronized Event poll(long waitMs) throws InterruptedException {
        if (queue.isEmpty() && waitMs != 0) wait(Math.max(0, waitMs));
        Event item = queue.poll();
        if (item != null) bytes -= item.payload.length;
        return item;
    }

    private void advanceMinute(long mono) {
        if (minuteStart < 0 || mono - minuteStart < 60000) return;
        long windows = (mono - minuteStart) / 60000;
        lastMinute = windows == 1 ? currentBytes : 0;
        minuteStart += windows * 60000;
        currentBytes = 0;
    }
    synchronized long latestMinute(long mono) { advanceMinute(mono); return lastMinute; }
    synchronized long dropped() { return dropped; }
}
