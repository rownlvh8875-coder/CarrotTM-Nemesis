package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** All disk work runs in the process-owned worker after a user confirms the destination and mode. */
final class DiagnosticBundle {
    private static volatile boolean busy;
    private static volatile String message = "";

    static boolean busy() { return busy; }
    static String message() { return message; }

    static synchronized void start(final TmRoadApplication app, final MountedUsb usb, final boolean removeLocation) {
        if (busy) return;
        busy = true;
        message = "USB에 진단 묶음을 쓰는 중…";
        // Sample here on the UI thread; the figures are tiny and not private.
        final String device = DeviceReport.exportText(DeviceStats.sample(app.getResources()));
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    final Contents contents = new Contents(app, app.version(), Build.VERSION.SDK_INT, removeLocation, device);
                    File saved = DiagnosticsZip.save(usb.root, new DiagnosticsZip.MountCheck() {
                        @Override public void check() throws IOException { usb.requireMounted(); }
                    }, contents);
                    message = "저장 완료 · " + saved.getPath() + "\n보존 기록 " + contents.sessions
                            + "개 · 조각 " + contents.segments + "개 · "
                            + (removeLocation ? "위치 제거 · 제외한 패킷 " + contents.dropped + "개" : "원본 위치 포함");
                } catch (IOException | RuntimeException problem) {
                    // Exception text can contain the offending private packet or filesystem path.
                    message = "내보내기를 완료하지 못했습니다. USB 연결·쓰기 권한·남은 공간과 보존 기록을 확인하세요.";
                } finally { busy = false; }
            }
        }, "tm-usb-diagnostics").start();
    }

    static final class Contents implements DiagnosticsZip.Entries {
        final Context app;
        final String version;
        final int androidApi;
        final boolean removeLocation;
        final String device;
        int sessions, segments;
        long dropped;

        Contents(Context app, String version, int androidApi, boolean removeLocation) {
            this(app, version, androidApi, removeLocation, "unavailable\n");
        }

        Contents(Context app, String version, int androidApi, boolean removeLocation, String device) {
            this.device = device;
            this.app = app;
            this.version = version;
            this.androidApi = androidApi;
            this.removeLocation = removeLocation;
        }

        @Override public void write(ZipOutputStream zip) throws IOException {
            DriveLogPrivacy privacy = new DriveLogPrivacy();
            File saved = DriveRecorder.savedDirectory(app);
            if (!new File(app.getFilesDir().getCanonicalFile(), "drive-logs/saved").equals(saved.getCanonicalFile()))
                throw new IOException("Unexpected recordings directory");
            for (File session : DriveRecorder.savedSessions(app)) {
                if (!session.isDirectory() || !session.getCanonicalFile().equals(new File(saved.getCanonicalFile(), session.getName())))
                    throw new IOException("Unexpected preserved session");
                try (DriveRecorder.Lease lease = DriveRecorder.openSaved(app, session)) {
                    if (lease == null) throw new IOException("Preserved session changed");
                    sessions++;
                    int part = 0;
                    for (File source : lease.segments) {
                        DiagnosticsZip.requireDirectFile(session, source);
                        String entry = String.format(Locale.US, "recordings/session-%016d/segment-%016d.tmr", sessions, ++part);
                        zip.putNextEntry(new ZipEntry(entry));
                        if (removeLocation) dropped += privacy.writeSegment(source, zip);
                        else DiagnosticsZip.copy(source, zip);
                        zip.closeEntry();
                        segments++;
                    }
                }
            }
            DiagnosticsZip.text(zip, "rendering-metrics.txt", RenderDiagnostics.exportText());
            DiagnosticsZip.text(zip, "device.txt", device);
            List<String> crashes = CrashJournal.reports(app.getFilesDir());
            for (int i = 0; i < crashes.size(); i++)
                DiagnosticsZip.text(zip, "crashes/report-" + (i+1) + ".txt", crashes.get(i));
            DiagnosticsZip.text(zip, "settings.txt", settings(app.getSharedPreferences("widget", Context.MODE_PRIVATE)));
            DiagnosticsZip.text(zip, "summary.txt", "appVersion=" + version + "\nandroidApi=" + androidApi
                    + "\nlocationRemoved=" + removeLocation + "\npreservedSessions=" + sessions + "\nsegments=" + segments
                    + "\ndroppedRecords=" + dropped + "\ncrashReports=" + crashes.size() + "\n");
        }
    }

    // Copy only these typed flags. Preferences also include network addresses and navigation history.
    private static String settings(SharedPreferences prefs) {
        String[] keys = {SceneTheme.MINIMAL_SETTING, AutoCamera.SETTING, OrbitActivity.DAYLIGHT_SETTING,
                VehicleReadings.DISPLAY_SETTING, "scenery_enabled", SceneryRefreshService.OPT_IN, DriveRecorder.ENABLE};
        StringBuilder text = new StringBuilder();
        for (String key : keys) {
            boolean defaultValue = key.equals(AutoCamera.SETTING) || key.equals("scenery_enabled");
            text.append(key).append('=').append(prefs.getBoolean(key, defaultValue)).append('\n');
        }
        int mib = prefs.getInt(DriveRecorder.LIMIT, DriveRecorder.DEFAULT_MIB);
        text.append("recordingLimitMiB=").append(Math.max(10, Math.min(400, mib))).append('\n');
        String mode = prefs.getString("mode", "auto");
        text.append("mode=").append("sim".equals(mode) || "manual".equals(mode) ? mode : "auto").append('\n');
        return text.toString();
    }

    private DiagnosticBundle() {}
}
