package kr.carrot.tmwidget;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Arrays;

public final class DriveRecordingTest {
    static final byte[] CVS = {'C','V','S','1',5,0,1,0,1,0,0,0,80,0,0,0};
    static final byte[] CVB = {'C','V','B','1',2,0,8,0,0,0,'C','V','S','1',9,0,1,0,
            8,0,0,0,'C','V','S','1',21,0,1,0};
    static final int CAP = 10000;
    static void check(boolean value) { if (!value) throw new AssertionError(); }
    interface Operation { void run() throws Exception; }
    static void rejects(Operation op) throws Exception {
        try { op.run(); throw new AssertionError("accepted malformed input"); }
        catch (IOException expected) {}
    }
    static void readAll(byte[] bytes) throws Exception {
        try (DriveLog.Reader reader = new DriveLog.Reader(new ByteArrayInputStream(bytes))) {
            while (reader.next() != null) {}
        }
    }
    static void format() throws Exception {
        ByteArrayOutputStream stream = new ByteArrayOutputStream();
        try (DriveLog.Writer w = new DriveLog.Writer(stream, "2.11", 9999, 800)) {
            w.write(0, DriveLog.PRIMARY, CVS);
            w.write(301, DriveLog.NAV, CVB);
            w.write(0xffffffffL, DriveLog.NAV_RESET, new byte[0]);
            rejects(() -> w.write(0x100000000L, 3, CVS));
        }
        byte[] encoded = stream.toByteArray();
        check(encoded[0] == 'T' && encoded[4] == 1 && encoded[6] == 34);
        check(encoded[24] == 67 && encoded[26] == 63 && encoded[28] == 4);
        check(encoded[38] == DriveLog.PRIMARY && encoded[39] == CVS.length);
        try (DriveLog.Reader r = new DriveLog.Reader(new ByteArrayInputStream(encoded))) {
            check(r.appVersion.equals("2.11") && r.wallStartMs == 9999 && r.monotonicStartMs == 800);
            DriveLog.Record a = r.next(), b = r.next(), reset = r.next();
            check(a.deltaMs == 0 && a.source == 1 && Arrays.equals(a.payload, CVS));
            check(b.deltaMs == 301 && b.source == 2 && Arrays.equals(b.payload, CVB));
            check(reset.deltaMs == 0xffffffffL && reset.payload.length == 0 && r.next() == null);
        }
        for (int size = 0; size < encoded.length; size++) {
            if (size == 34 || size == 34 + 9 + CVS.length || size == encoded.length - 9) continue;
            final byte[] truncated = Arrays.copyOf(encoded, size);
            rejects(() -> readAll(truncated));
        }
        byte[] invalid = encoded.clone();
        Arrays.fill(invalid,39,43,(byte)0xff);
        rejects(() -> readAll(invalid));
        invalid[6] = 99;
        rejects(() -> readAll(invalid));
        DriveLog.Writer w = new DriveLog.Writer(new ByteArrayOutputStream(), "v", Long.MAX_VALUE, 0);
        rejects(() -> w.write(1,1,CVS));
        rejects(() -> w.write(0,5,CVS));
        rejects(() -> w.write(0,1,new byte[DriveLog.MAX_PAYLOAD+1]));
    }

    static void inbox() throws Exception {
        DriveInbox q = new DriveInbox(2, 50);
        check(q.claimDeviceMetrics(100) == 0);
        q.enable(true);
        long oldPeriod = q.claimDeviceMetrics(100);
        check(oldPeriod != 0 && q.claimDeviceMetrics(60099) == 0 && q.claimDeviceMetrics(60100) == oldPeriod);
        check(q.claimDeviceMetrics(240100) == oldPeriod && q.claimDeviceMetrics(240101) == 0);
        q.enable(false);
        check(q.claimDeviceMetrics(300100) == 0);
        q.enable(true);
        long period = q.claimDeviceMetrics(300101);
        check(period != 0 && period != oldPeriod);
        q.poll(0); // queued boundary
        q.offerDeviceMetrics(oldPeriod, CVS);
        check(q.poll(0) == null);
        DriveCapture.Clock clock = DriveCapture.clock;
        try {
            DriveCapture.clock = () -> 300351;
            long before = System.currentTimeMillis();
            q.offerDeviceMetrics(period, CVS);
            DriveInbox.Event metrics = q.poll(0);
            check(metrics.source == DriveLog.DEVICE_METRICS && metrics.mono == 300351
                    && metrics.wall >= before && metrics.wall <= System.currentTimeMillis());
        } finally { DriveCapture.clock = clock; }
        q = new DriveInbox(2, 50);
        byte[] data = CVS.clone();
        q.offer(1, 1, 1, data);
        check(q.poll(0) == null);
        q.enable(true);
        check(q.poll(0).source == DriveInbox.GAP);
        q.offer(1, 1000, 1000, data);
        data[9] = 99;
        q.offer(2, 1100, 1100, CVB);
        q.offer(1, 1200, 1200, CVS);
        q.offer(1, 1300, 1300, CVS);
        check(q.poll(0).payload[9] == CVS[9]);
        check(q.poll(0).source == 2);
        check(q.poll(0).source == DriveInbox.GAP);
        check(q.poll(0) == null && q.dropped() == 2);
        q.offer(1, 1400, 1400, CVS);
        check(q.poll(0).mono == 1400);
        check(q.latestMinute(60999) < 0);
        check(q.latestMinute(61000) == CVS.length * 4 + CVB.length);
        q.save(false);
        check(q.saving() && q.poll(0).source == DriveInbox.SAVE);
        q.save(true);
        check(q.poll(0) == null && q.saving());
        q.saved();
        check(!q.saving());
        q.enable(false);
        check(q.poll(0).source == DriveInbox.GAP);
        q.offer(1, 62000, 62000, data);
        check(q.poll(0) == null);
    }

    static void toggleBoundary() throws Exception {
        final long[] receiptClock = {100};
        DriveCapture.Clock previous = DriveCapture.clock;
        DriveCapture.clock = () -> receiptClock[0];
        try {
            DriveInbox inbox = new DriveInbox(16, 1024);
            inbox.enable(true);
            inbox.offer(DriveLog.PRIMARY, 100, 100, CVS);
            receiptClock[0] = 151;
            inbox.enable(false);
            receiptClock[0] = 153;
            inbox.enable(true);
            // A callback waiting for the lock must not enter this new recording period.
            inbox.offer(DriveLog.PRIMARY, 150, 150, CVS);
            inbox.offer(DriveLog.PRIMARY, 152, 152, CVS);
            inbox.offer(DriveLog.PRIMARY, 155, 155, CVS);
            long last = -1;
            int accepted = 0;
            DriveInbox.Event event;
            while ((event = inbox.poll(0)) != null) {
                check(event.mono >= last);
                last = event.mono;
                if (event.source == DriveLog.PRIMARY) {
                    check(event.mono == 100 || event.mono == 155);
                    accepted++;
                }
            }
            check(accepted == 2 && last == 155);
        } finally { DriveCapture.clock = previous; }
    }

    static void ring(File tmp) throws Exception {
        File dir = new File(tmp, "ring");
        DriveRing r = new DriveRing(dir, "v", 0, 1000, CAP);
        byte[] payload = new byte[900];
        for (int i = 0; i < 45; i++) {
            payload[0] = (byte)i;
            r.append(i*1000L, 1000+i*1000L, 1, payload, CAP);
            check(r.bytes() <= CAP);
        }
        r.close();
        long stored = r.bytes();
        File[] files = DriveRing.segmentFiles(dir);
        try (java.io.FileOutputStream out = new java.io.FileOutputStream(files[files.length-1], true)) {
            out.write(new byte[]{2,0});
        }
        r = new DriveRing(dir, "v", 45000, 46000, CAP);
        check(r.bytes() == stored);
        r.trim(45000 + DriveRing.WINDOW, CAP);
        check(r.bytes() == 0 && DriveRing.segmentFiles(dir).length == 0);
        r.append(2000000, 2001000, 1, CVS, CAP);
        r.append(2015010, 2016010, 2, CVB, CAP);
        check(DriveRing.segmentFiles(dir).length == 2 && r.durationMs() == 15010);

        File saved = new File(tmp, "saved");
        DriveSaved archive = new DriveSaved(saved);
        archive.preserve(r);
        File first = archive.sessions()[0];
        File[] pinned = archive.acquire(first);
        check(pinned.length == 2 && archive.bytes() == r.bytes());
        byte[] original = Files.readAllBytes(pinned[1].toPath());
        r.append(2017000, 2018000, 1, CVS, CAP);
        final DriveRing active = r;
        rejects(() -> archive.preserve(active));
        check(first.equals(archive.sessions()[0]) && Arrays.equals(Files.readAllBytes(pinned[1].toPath()), original));
        DriveSaved.release(first);
        File obstruction = new File(saved, ".pending");
        check(obstruction.createNewFile());
        rejects(() -> archive.preserve(active));
        check(first.isDirectory());
        check(obstruction.delete());
        archive.preserve(r);
        check(!first.exists() && archive.sessions().length == 1 && archive.bytes() == r.bytes());
        try (DriveLog.Reader reader = new DriveLog.Reader(new FileInputStream(DriveRing.segmentFiles(archive.sessions()[0])[0]))) {
            check(Arrays.equals(reader.next().payload, CVS));
        }
        r.close();
        r = new DriveRing(dir, "v", 50, 2019000, CAP);
        check(r.bytes() == 0 && archive.sessions()[0].isDirectory());
        r.append(100, 100000, 1, CVS, CAP);
        r.append(110, 100011, DriveLog.GRT, "{}".getBytes("UTF-8"), CAP);
        File[] clocked = DriveRing.segmentFiles(dir);
        check(clocked.length == 2);
        try (DriveLog.Reader grt = new DriveLog.Reader(new FileInputStream(clocked[1]))) {
            DriveLog.Record obs = grt.next();
            check(grt.wallStartMs + obs.deltaMs == 100011 && grt.monotonicStartMs + obs.deltaMs == 110);
        }
        DriveCapture.Clock system = DriveCapture.clock;
        DriveCapture.clock = () -> DriveRing.WINDOW + 1000;
        try {
            r.trim(DriveInbox.now(), CAP);
            check(r.bytes() == 0); // includes head-unit suspend time in the injected elapsed clock
        } finally { DriveCapture.clock = system; }
        r.close();
    }

    static void interruptedRotation(File tmp) throws Exception {
        File dir = new File(tmp, "interrupted-rotation");
        try (DriveRing ring = new DriveRing(dir, "v", 0, 1000, CAP)) {
            ring.append(10, 1010, DriveLog.PRIMARY, CVS, CAP);
            ring.append(16000, 17000, DriveLog.NAV, CVB, CAP);
        }
        File[] complete = DriveRing.segmentFiles(dir);
        byte[] first = Files.readAllBytes(complete[0].toPath());
        byte[] second = Files.readAllBytes(complete[1].toPath());
        // Power can fail between creating the next segment and flushing its header.
        File torn = new File(dir, "segment-0000000000000003.tmr");
        for (int length : new int[]{0, 2, DriveLog.HEADER}) {
            Files.write(torn.toPath(), Arrays.copyOf(second, length));
            try (DriveRing ring = new DriveRing(dir, "v", 17000, 18000, CAP)) {
                if (ring.bytes() != first.length + second.length)
                    throw new AssertionError("Torn final header erased complete drive data (header bytes=" + length + ")");
                check(!torn.exists());
                check(Arrays.equals(first, Files.readAllBytes(complete[0].toPath())));
                check(Arrays.equals(second, Files.readAllBytes(complete[1].toPath())));
            }
        }
    }

    public static void main(String[] args) throws Exception {
        format();
        DriveCapture.Clock system = DriveCapture.clock;
        DriveCapture.clock = () -> 0;
        try { inbox(); } finally { DriveCapture.clock = system; }
        toggleBoundary();
        ring(new File(args[0]));
        interruptedRotation(new File(args[0]));
        System.out.println("TMR1 raw round trip, malformed/truncated lengths, queue overflow, 60 s ingress, retention, restore, immutable preserve and leases passed");
    }
}
