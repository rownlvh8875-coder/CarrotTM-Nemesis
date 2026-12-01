package kr.carrot.tmwidget;

import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilenameFilter;
import java.io.IOException;
import java.io.InputStream;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Locale;

/** User-initiated map work. The process owns the job, so rotating or leaving settings is safe. */
final class SceneryFiles {
    private static volatile String message = "";
    private static volatile boolean busy;

    static String message() { return message; }
    static boolean busy() { return busy; }

    private interface Work { void run(Context context) throws IOException; }

    static void download(Context context, final double lat, final double lon) {
        start(context, "풍경 지도를 받는 중…", "선택한 구역을 저장했습니다.", new Work() {
            @Override public void run(Context app) throws IOException { SceneryStore.download(app, lat, lon); }
        });
    }

    static void read(Context context, final Uri uri, final File local) {
        start(context, "지도 파일을 읽는 중…", "지도 파일을 저장했습니다.", new Work() {
            @Override public void run(Context app) throws IOException {
                try (InputStream input = local != null ? new FileInputStream(local)
                        : app.getContentResolver().openInputStream(uri)) {
                    if (input == null) throw new IOException("파일을 열 수 없습니다.");
                    SceneryStore.importJson(app, input);
                }
            }
        });
    }

    private static synchronized void start(Context context, String pending, final String done, final Work work) {
        if (busy) return;
        busy = true;
        message = pending;
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    work.run(app);
                    message = done;
                } catch (SocketTimeoutException e) {
                    message = "응답 시간이 초과됐습니다. 잠시 후 다시 시도하세요.";
                } catch (UnknownHostException e) {
                    message = "지도 서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.";
                } catch (SecurityException e) {
                    message = "파일 읽기 권한이 없습니다.";
                } catch (IOException | RuntimeException e) {
                    String reason = e.getMessage();
                    if (reason == null) reason = "";
                    reason = reason.replace('\n', ' ').replace('\r', ' ');
                    if (reason.length() > 140) reason = reason.substring(0, 140);
                    message = "지도 저장 실패" + (reason.isEmpty() ? "" : " · " + reason);
                } finally {
                    busy = false;
                }
            }
        }, "tm-scenery-file").start();
    }

    /** Look only in map folders on mounted volumes. The scan never creates USB directories. */
    static ArrayList<File> usbMaps(Context app) {
        LinkedHashSet<File> folders = new LinkedHashSet<File>();
        LinkedHashSet<File> volumes = new LinkedHashSet<File>();
        for (int i = 0; i < 3; i++) volumes.add(new File("/storage/usb" + i));
        volumes.add(Environment.getExternalStorageDirectory());
        File[] mounted = new File("/storage").listFiles();
        if (mounted != null) volumes.addAll(Arrays.asList(mounted));
        for (File volume : volumes) {
            folders.add(new File(volume, "HMGAPI/maps"));
            folders.add(new File(volume, "Android/data/" + app.getPackageName() + "/files/maps"));
        }
        LinkedHashSet<File> matches = new LinkedHashSet<File>();
        for (File folder : folders) {
            File[] files = folder.listFiles(new FilenameFilter() {
                @Override public boolean accept(File dir, String name) {
                    String lower = name.toLowerCase(Locale.US);
                    return lower.endsWith(".json");
                }
            });
            if (files == null) continue;
            Arrays.sort(files);
            for (File file : files) {
                if (file.isFile() && file.canRead()) {
                    try { matches.add(file.getCanonicalFile()); }
                    catch (IOException unresolved) { matches.add(file); }
                }
            }
        }
        return new ArrayList<File>(matches);
    }

    private SceneryFiles() {}
}
