package kr.carrot.tmwidget;

import android.content.Context;
import android.content.ContextWrapper;
import android.content.SharedPreferences;
import java.io.*;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.util.*;
import java.util.zip.*;

/** Runs the real export writer and lease/redaction path against synthetic private and USB directories. */
public final class DiagnosticBundleTest {
    private static final String CAPTURE = "recordings/session-0000000000000001/segment-0000000000000001.tmr";
    private static final String SECRET = "PRIVATE_FIXTURE";

    private static void check(boolean ok, String label) { if (!ok) throw new AssertionError(label); }
    private static Context fixture(final File files) {
        final SharedPreferences prefs = (SharedPreferences) Proxy.newProxyInstance(
                DiagnosticBundleTest.class.getClassLoader(), new Class[]{SharedPreferences.class}, (p,m,args) -> {
            if (m.getName().equals("getString") && "screen_changes".equals(args[0]))
                return "2026-12-03 09:00:00 +0900 · 앱 내 조작 미확인 · com.mnsoft.navi";
            if (m.getName().equals("getString") && "mode".equals(args[0])) return SECRET + " host";
            if (m.getName().equals("getBoolean") || m.getName().equals("getInt")) return args[1];
            throw new AssertionError("Read unexpected private preference " + m.getName());
        });
        return new ContextWrapper(null) {
            @Override public File getFilesDir() { return files; }
            @Override public SharedPreferences getSharedPreferences(String name, int mode) { return prefs; }
        };
    }
    private static byte[] read(ZipFile archive, String name) throws IOException {
        ZipEntry entry = archive.getEntry(name);
        check(entry != null, "Missing " + name);
        byte[] buffer = new byte[(int)entry.getSize()];
        try (DataInputStream in = new DataInputStream(archive.getInputStream(entry))) { in.readFully(buffer); }
        return buffer;
    }

    public static void main(String[] args) throws Exception {
        String own = "kr.carrot.tmwidget";
        check(ScreenTransitions.observedPackage(own, own, OrbitActivity.class.getName()) == null,
                "outgoing task is inconclusive");
        check(ScreenTransitions.observedPackage(own, own, own + ".WheelShortcut") == null, "outgoing alias");
        check(own.equals(ScreenTransitions.observedPackage(own, own, MainActivity.class.getName())), "settings");
        check("com.mnsoft.navi".equals(ScreenTransitions.observedPackage(own, "com.mnsoft.navi", null)),
                "stock app package only");
        check(ScreenTransitions.observedPackage(own, "com.mnsoft.navi/private", "secret") == null, "bad identifier");
        String history = "";
        for (int i = 1; i <= 50; i++) {
            String prior = ScreenTransitions.preceding(history);
            history = i + (prior.isEmpty() ? "" : "\n" + prior);
        }
        check(history.split("\n").length == 30 && history.startsWith("50\n") && history.endsWith("\n21"),
                "latest 30 transitions survive");
        File work = new File(args[0]), files = new File(work,"app-files"), usb = new File(work,"test-stick");
        check(files.mkdir() && usb.mkdir(), "fixture directories");
        Context app = fixture(files);
        File session = new File(DriveRecorder.savedDirectory(app), "session-0000000000000123");
        File ring = new File(files, "drive-logs/ring");
        check(session.mkdirs() && ring.mkdirs(), "private stores");
        Files.write(new File(ring, "segment-0000000000000001.tmr").toPath(), "RING_PRIVATE_FIXTURE".getBytes("UTF-8"));
        Files.write(new File(session, "private.xml").toPath(), "EXTRA_PRIVATE_FIXTURE".getBytes("UTF-8"));
        File original = new File(session, "segment-0000000000000042.tmr");
        try (DriveLog.Writer w = new DriveLog.Writer(new FileOutputStream(original), SECRET, 1234, 1200)) {
            w.write(0, DriveLog.PRIMARY_RESET, new byte[0]);
            w.write(90, 99, SECRET.getBytes("UTF-8"));
        }
        byte[] before = Files.readAllBytes(original.toPath());
        CrashJournal crashes = new CrashJournal(files, "2.11.0 (28)", (thread,error) -> {});
        crashes.uncaughtException(Thread.currentThread(), new IOException("CRASH_PRIVATE_FIXTURE"));
        DeviceMetrics device = new DeviceMetrics(1024,600,160,1000,568,420,580,67108864,8388608,1048576,
                4096000,3000000,1096000,42,256,512,1024,2048);
        for (boolean safe : new boolean[]{true,false}) {
            DiagnosticBundle.Contents contents = new DiagnosticBundle.Contents(app,"2.11.0 (28)",19,safe,device);
            File result = DiagnosticsZip.save(usb, () -> {}, contents);
            try (ZipFile zip = new ZipFile(result)) {
                check(new String(read(zip,"screen-transitions.txt"),"UTF-8").contains("com.mnsoft.navi"),
                        "observed foreground in both export modes");
                check(zip.size() == 8 && zip.getEntry("hd-lanes.txt") != null && zip.getEntry("crashes/report-1.txt") != null
                        && zip.getEntry("rendering-metrics.txt") != null, "fixed entry set");
                String metrics = new String(read(zip,"device-metrics.txt"), "UTF-8");
                check(metrics.contains("widthPixels=1024\n") && metrics.contains("fullscreenWidthPixels=1000\n")
                        && metrics.contains("vehicleBitmapBytes=1024\n"), "actual device data in both USB modes");
                check(new String(read(zip,"summary.txt"),"UTF-8").contains("droppedRecords=" + (safe ? 1 : 0) + "\n"),
                        "truthful omission count");
                check(new String(read(zip,"settings.txt"),"UTF-8").contains("mode=auto\n"), "free-text mode excluded");
                Enumeration<? extends ZipEntry> names = zip.entries();
                while (names.hasMoreElements()) {
                    String name = names.nextElement().getName();
                    if (safe || !CAPTURE.equals(name))
                        check(!new String(read(zip,name),"ISO-8859-1").contains(SECRET), "private bytes leaked in " + name);
                }
                byte[] capture = read(zip, CAPTURE);
                if (safe) {
                    try (DriveLog.Reader r = new DriveLog.Reader(new ByteArrayInputStream(capture))) {
                        check(r.next().source == DriveLog.PRIMARY_RESET && r.next() == null, "safe stream replay");
                    }
                } else check(Arrays.equals(before,capture), "raw stream exactly matches preserved input");
            }
        }
        check(Arrays.equals(before,Files.readAllBytes(original.toPath())), "preserved source unmodified");
        Files.write(original.toPath(), new byte[]{0});
        try {
            DiagnosticsZip.save(usb, () -> {}, new DiagnosticBundle.Contents(app,"2.11.0",19,true,device));
            throw new AssertionError("Invalid capture exported");
        } catch (IOException expected) {}
        check(usb.list().length == 2, "failed redaction never publishes a partial archive or raw fallback");
        System.out.println("PASS USB bundles: preserved leases, raw bytes, redacted records, crash/perf/settings and fail-closed cleanup");
    }
}
