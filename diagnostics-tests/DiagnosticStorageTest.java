package kr.carrot.tmwidget;

import java.io.*;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipFile;

public final class DiagnosticStorageTest {
    private static final String PUBLIC = "/storage/usb0", MEDIA = "/mnt/media_rw/usb0";

    static void check(boolean yes, String label) {
        if (!yes) throw new AssertionError(label);
    }

    static String mount(String source, String path, String fs, String permission, int id) {
        return id + " 1 8:1 / " + path + " " + permission + " - " + fs + " " + source + " " + permission + "\n";
    }

    static String identify(String table) throws IOException {
        Map<String,String[]> rows = MountedUsb.read(new StringReader(table));
        return MountedUsb.identify(rows, PUBLIC, MEDIA);
    }

    static void mounts() throws Exception {
        String physical = mount("/dev/block/vold/8:1", MEDIA, "vfat", "rw", 72);
        String fuse = mount("/dev/fuse", PUBLIC, "fuse", "rw", 89);
        check("89/72".equals(identify(physical + fuse)), "HMG FUSE view plus removable vold backing");
        check("42".equals(identify(mount("/dev/block/sda1", PUBLIC, "exfat", "rw", 42))), "direct removable mount");
        check(identify(fuse) == null && identify(physical) == null, "missing view or backing");
        check(identify(physical + fuse + mount("tmpfs", PUBLIC, "tmpfs", "rw", 101)) == null, "top mount wins");
        check(identify(mount("/dev/block/sda1", PUBLIC, "vfat", "ro", 10)) == null, "read-only mount");
        check(identify(mount("/dev/block/sda1", PUBLIC, "vfat", "rw", 10).replace(" / /storage", " /subdir /storage")) == null,
                "bind to a subdirectory");
        for (String root : new String[]{"/storage/emulated/0", "/sdcard", "/storage/usb01", "/storage/usb0/subfolder"}) {
            check(identify(mount("/dev/block/sda1", root, "vfat", "rw", 10)) == null, "non-slot mount " + root);
        }
        for (String source : new String[]{"/dev/block/mmcblk0p1", "/dev/block/loop2", "/dev/block/ram7",
                "/dev/block/vold/179:0", "/dev/block/vold/7:0", "tmpfs", "/data/private"}) {
            check(identify(mount(source, PUBLIC, "ext4", "rw", 10)) == null, "not removable " + source);
        }
    }

    interface Attempt { void run() throws Exception; }

    static void fails(Attempt action) throws Exception {
        try { action.run(); throw new AssertionError("Unexpected success"); }
        catch (IOException expected) {}
    }

    static void zip(File tmp) throws Exception {
        File usb = new File(tmp, "usb"), session = new File(tmp, "preserved");
        check(usb.mkdir() && session.mkdir(), "fixture folders");
        File capture = new File(session, "arbitrary-drive.tmr");
        byte[] payload = new byte[345678];
        new java.util.Random(34).nextBytes(payload);
        Files.write(capture.toPath(), payload);
        DiagnosticsZip.MountCheck mounted = () -> {};
        File archive = DiagnosticsZip.save(usb, mounted, out -> {
            DiagnosticsZip.requireDirectFile(session, capture);
            out.putNextEntry(new java.util.zip.ZipEntry("recordings/session-001/segment-000001.tmr"));
            DiagnosticsZip.copy(capture, out);
            out.closeEntry();
            DiagnosticsZip.text(out, "summary.txt", "locationRemoved=false\n");
        });
        try (ZipFile zip = new ZipFile(archive)) {
            check(zip.size() == 2, "complete archive and CRC");
            java.util.zip.ZipEntry entry = zip.getEntry("recordings/session-001/segment-000001.tmr");
            byte[] read = new byte[(int) entry.getSize()];
            try (DataInputStream data = new DataInputStream(zip.getInputStream(entry))) { data.readFully(read); }
            check(Arrays.equals(read, payload), "larger-than-buffer binary payload");
        }
        fails(() -> DiagnosticsZip.save(usb, mounted, out -> {
            DiagnosticsZip.text(out, "safe.txt", "partial");
            throw new IOException("injected disk failure");
        }));
        check(usb.list().length == 1 && archive.isFile(), "failed write cleans partial and preserves prior ZIP");
        File replacement = new File(tmp, "missing");
        fails(() -> DiagnosticsZip.save(replacement, () -> { throw new IOException("unmounted"); },
                out -> { throw new AssertionError("unexpected write"); }));
        check(!replacement.exists(), "no fallback or creation of missing mount");
        File swapped = new File(tmp, "replaced-stick");
        check(swapped.mkdir(), "mount swap fixture");
        int[] checks = {0};
        fails(() -> DiagnosticsZip.save(swapped, () -> {
            if (++checks[0] >= 3) throw new IOException("mount changed during open");
        }, out -> { throw new AssertionError("write after mount changed"); }));
        File[] leftovers = swapped.listFiles();
        check(leftovers.length == 1 && leftovers[0].getName().endsWith(".part") && leftovers[0].length() == 0,
                "no header or payload on replacement; never delete via changed path");
        File secret = new File(tmp, "private.txt");
        Files.write(secret.toPath(), new byte[]{1});
        File attack = new File(session, "redirect.tmr");
        Files.createSymbolicLink(attack.toPath(), secret.toPath());
        fails(() -> DiagnosticsZip.requireDirectFile(session, attack));
        fails(() -> DiagnosticsZip.requireDirectFile(session, new File(session, "../private.txt")));
        fails(() -> DiagnosticsZip.requireDirectFile(session, secret));
    }

    static void crashes(File tmp) throws Exception {
        final int[] calls = {0};
        final Throwable[] received = {null};
        Thread.UncaughtExceptionHandler android = (thread, error) -> { calls[0]++; received[0] = error; };
        CrashJournal journal = new CrashJournal(tmp, "2.11.0 (28)", android);
        Exception error = new IOException("SECRET place and GPS", new RuntimeException("SECRET token"));
        error.setStackTrace(new StackTraceElement[]{
                new StackTraceElement("kr.carrot.tmwidget.Road", "draw", "/SECRET/local/file", 77),
                new StackTraceElement("/SECRET/bad class", "SECRET invalid", "/SECRET/unsafe", 28)});
        for (int i = 0; i < 5; i++) journal.uncaughtException(new Thread("SECRET thread"), error);
        List<String> reports = CrashJournal.reports(tmp);
        check(calls[0] == 5 && received[0] == error, "prior handler receives original throwable");
        check(reports.size() == 3 && reports.get(0).contains("2.11.0 (28)"), "bounded ring/version");
        for (String s : reports) {
            check(s.contains("Z  2.11.0") && s.contains("kr.carrot.tmwidget.Road.draw (77)")
                    && s.contains("Cause java.lang.RuntimeException") && !s.contains("SECRET"), "safe timestamp and stack");
        }
        File blocked = new File(tmp, "not-a-directory");
        Files.write(blocked.toPath(), new byte[]{1});
        new CrashJournal(blocked, "2.11.0", android).uncaughtException(Thread.currentThread(), error);
        check(calls[0] == 6, "logging failure still delegates");
    }

    public static void main(String[] args) throws Exception {
        File dir = new File(args[0]);
        mounts();
        zip(dir);
        crashes(dir);
        System.out.println("PASS HMG mount identities, ZIP streaming/cleanup/path confinement, bounded private crashes and delegation");
    }
}
