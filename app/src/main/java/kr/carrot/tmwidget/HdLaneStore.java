package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/** One cached cell (including misses), one most-recent request, serialized reads and pack replacement. */
final class HdLaneStore {
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private static final long NONE = Long.MIN_VALUE;
    private static long wanted = NONE, loaded = NONE;
    private static boolean loading, importing;
    private static HdLaneTile tile;
    private static final String ACTIVE = "hdlane_pack";
    private static final Pattern TILE = Pattern.compile("-?[0-9]{1,5}_-?[0-9]{1,5}\\.hlt");
    private static final int MAX_FILES = 2048, PACK_LIMIT = 24 * 1024 * 1024;
    private static volatile String message = "";

    static synchronized HdLaneTile at(Context context, double lat, double lon) {
        if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) return null;
        int row = HdLaneTile.cell(lat), col = HdLaneTile.cell(lon);
        wanted = ((long) row << 32) | (col & 0xffffffffL);
        if (loaded == wanted) return tile;
        if (!loading) {
            loading = true;
            final Context app = context.getApplicationContext();
            WORKER.execute(new Runnable() { public void run() { load(app); } });
        }
        return null;
    }

    private static void load(Context app) {
        while (true) {
            long key;
            synchronized (HdLaneStore.class) {
                key = wanted;
                if (key == NONE || key == loaded) { loading = false; return; }
            }
            String name = (int)(key >> 32) + "_" + (int)key + ".hlt";
            HdLaneTile next = null;
            try (InputStream input = open(app, name)) {
                next = HdLaneTile.read(input);
            } catch (IOException | SecurityException ignored) {
                // No verified data for this cell. Drawing falls back to the current Comma observations.
            }
            synchronized (HdLaneStore.class) {
                if (key == wanted) {
                    loaded = key;
                    tile = next;
                    loading = false;
                    return;
                }
            }
        }
    }

    private static SharedPreferences prefs(Context app) { return app.getSharedPreferences("widget", 0); }

    private static InputStream open(Context app, String name) throws IOException {
        String active = prefs(app).getString(ACTIVE, "");
        if ("hdlanes-a".equals(active) || "hdlanes-b".equals(active)) {
            File file = new File(new File(app.getFilesDir(), active), name);
            if (file.isFile()) return new FileInputStream(file);
        }
        return app.getAssets().open("hdlanes/" + name);
    }

    static synchronized void trim() { tile = null; loaded = wanted = NONE; }

    static String message() { return message; }

    static synchronized void importUsb(final Context context) {
        if (importing) return;
        importing = true;
        final Context app = context.getApplicationContext();
        message = "USB의 정밀차선 지도를 확인하고 있습니다.";
        WORKER.execute(new Runnable() { public void run() {
            try {
                int count = importFrom(app, usbDirectory());
                message = "정밀차선 지도 " + count + "개 타일을 저장했습니다.";
                trim();
            } catch (IOException | JSONException | SecurityException error) {
                message = "가져오기 실패 · USB의 HMGAPI/hdlanes 폴더와 변환된 지도 파일을 확인하세요.";
            } finally { synchronized (HdLaneStore.class) { importing = false; } }
        } });
    }

    private static File usbDirectory() throws IOException {
        for (int i = 0; i < 3; i++) {
            for (String base : new String[] {"/storage/usb", "/mnt/media_rw/usb"}) {
                File root = new File(base + i).getCanonicalFile();
                File dir = new File(root, "HMGAPI/hdlanes");
                if (dir.equals(dir.getCanonicalFile()) && new File(dir, "manifest.json").isFile()) return dir;
            }
        }
        throw new FileNotFoundException("HMGAPI/hdlanes");
    }

    static int importFrom(Context app, File source) throws IOException, JSONException {
        File manifest = checked(source, "manifest.json");
        byte[] data = bytes(manifest, 128 * 1024);
        JSONObject info = new JSONObject(new String(data, "UTF-8"));
        int expected = info.getInt("tileCount");
        if (!"HLT1".equals(info.getString("format")) || !info.getString("source").contains("국토지리정보원")
                || info.getString("version").trim().isEmpty() || expected < 1 || expected > MAX_FILES)
            throw new IOException("Pack metadata");
        JSONObject inventory = info.getJSONObject("tiles");
        if (inventory.length() != expected || info.getInt("tileSizeE7") != HdLaneTile.CELL_E7)
            throw new IOException("Pack index");
        String next = "hdlanes-a".equals(prefs(app).getString(ACTIVE, "")) ? "hdlanes-b" : "hdlanes-a";
        File dir = new File(app.getFilesDir(), next);
        if (!dir.isDirectory() && !dir.mkdir()) throw new IOException("Create pack directory");
        File[] previous = dir.listFiles();
        if (previous == null) throw new IOException("List pack");
        for (File old : previous) if (!old.delete()) throw new IOException("Clear inactive pack");

        int count = 0, used = data.length;
        String[] names = source.list();
        if (names == null || names.length > MAX_FILES + 8) throw new IOException("Pack file count");
        for (String name : names) {
            if (!TILE.matcher(name).matches()) continue;
            if (++count > expected) throw new IOException("Extra tiles");
            byte[] content = bytes(checked(source, name), HdLaneTile.MAX_BYTES);
            if (inventory.getInt(name) != content.length) throw new IOException("Tile size");
            used += content.length;
            if (used > PACK_LIMIT) throw new IOException("Pack size");
            HdLaneTile.read(new java.io.ByteArrayInputStream(content));
            write(new File(dir, name), content);
        }
        if (count != expected) throw new IOException("Missing tile");
        write(new File(dir, "manifest.json"), data);
        if (!prefs(app).edit().putString(ACTIVE, next).commit()) throw new IOException("Publish pack");
        return count;
    }

    private static File checked(File dir, String name) throws IOException {
        File f = new File(dir, name);
        if (!f.equals(f.getCanonicalFile()) || !f.isFile()) throw new IOException("Unexpected map file");
        return f;
    }

    private static byte[] bytes(File file, int limit) throws IOException {
        long length = file.length();
        if (length < 1 || length > limit) throw new IOException("File size");
        byte[] result = new byte[(int)length];
        try (java.io.DataInputStream in = new java.io.DataInputStream(new FileInputStream(file))) {
            in.readFully(result);
            if (in.read() != -1) throw new IOException("File changed");
        }
        return result;
    }

    private static void write(File file, byte[] data) throws IOException {
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(data);
            out.getFD().sync();
        }
    }

    private HdLaneStore() {}
}
