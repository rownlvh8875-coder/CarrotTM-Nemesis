package kr.carrot.tmwidget;

import android.content.ContextWrapper;
import android.content.SharedPreferences;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Proxy;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import org.json.JSONObject;

public final class HdLaneStorageTest {
    private static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }

    private static byte[] fixtureTile() throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (DataOutputStream out = new DataOutputStream(bytes)) {
            out.writeBytes("HLT1");
            out.writeInt(1);
            out.writeInt(42);
            out.writeInt(17);
            out.writeInt(0);
            out.writeShort(211);
            out.writeShort(503);
            out.writeShort(2);
            out.writeInt(900000000);
            out.writeInt(-1800000000);
            out.writeInt(-900000000);
            out.writeInt(1800000000);
        }
        return bytes.toByteArray();
    }

    private static void rejected(byte[] bytes, String reason) {
        try {
            HdLaneTile.read(new ByteArrayInputStream(bytes));
            throw new AssertionError("Accepted " + reason);
        } catch (IOException expected) {}
    }

    private static void tile() throws IOException {
        check(HdLaneTile.cell(37.3749999) == 7474 && HdLaneTile.cell(37.375) == 7475, "north cell edge");
        check(HdLaneTile.cell(-.0050001) == -2 && HdLaneTile.cell(-.005) == -1, "negative cell floor");
        check(HdLaneTile.cell(-.0000001) == -1 && HdLaneTile.cell(0) == 0, "zero cell boundary");
        check(HdLaneTile.cell(.00499996) == 1 && HdLaneTile.cell(.00499994) == 0, "round to E7 before cell");
        byte[] data = fixtureTile();
        HdLaneTile.Line line = HdLaneTile.read(new ByteArrayInputStream(data)).lines[0];
        check(line.id == 42 && line.rightLink == 17 && line.leftLink == 0 && line.type == 211 && line.kind == 503,
                "line identity and codes in network order");
        check(line.latE7[0] == 900000000 && line.lonE7[0] == -1800000000
                && line.latE7[1] == -900000000 && line.lonE7[1] == 1800000000,
                "signed WGS84 limits and axis order");
        check(line.minLatE7 == -900000000 && line.maxLatE7 == 900000000
                && line.minLonE7 == -1800000000 && line.maxLonE7 == 1800000000, "line bounds");

        rejected(Arrays.copyOf(data, data.length - 1), "truncated point");
        rejected(Arrays.copyOf(data, data.length + 1), "trailing byte");
        for (int[] field : new int[][]{{0, 0}, {4, 0}, {4, 2049}, {8, 0}, {12, -1}, {16, -1},
                {26, 900000001}, {26, -900000001}, {30, 1800000001}, {30, -1800000001}}) {
            byte[] invalid = data.clone();
            ByteBuffer.wrap(invalid).putInt(field[0], field[1]);
            rejected(invalid, "invalid integer at " + field[0] + " with value " + field[1]);
        }
        byte[] invalid = data.clone();
        ByteBuffer.wrap(invalid).putShort(24, (short)1);
        rejected(invalid, "single-point geometry");
        // The first line exhausts the decoder byte budget even if all advertised points are present.
        byte[] oversize = Arrays.copyOf(data, 26 + 65535 * 8);
        ByteBuffer.wrap(oversize).putShort(24, (short)65535);
        rejected(oversize, "tile over 512 KiB");
    }

    private static final class App extends ContextWrapper {
        final File files;
        String active = "";
        App(Path files) { super(null); this.files = files.toFile(); }
        @Override public File getFilesDir() { return files; }
        @Override public SharedPreferences getSharedPreferences(String name, int mode) {
            check("widget".equals(name), "widget preferences");
            return (SharedPreferences) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class[]{SharedPreferences.class}, (p, method, args) -> {
                switch (method.getName()) {
                    case "getString":
                        check("hdlane_pack".equals(args[0]), "active pack key");
                        return active.isEmpty() ? args[1] : active;
                    case "edit": return editor();
                    default: throw new AssertionError(method);
                }
            });
        }
        private SharedPreferences.Editor editor() {
            String[] pending = new String[1];
            return (SharedPreferences.Editor) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class[]{SharedPreferences.Editor.class}, (p, method, args) -> {
                switch (method.getName()) {
                    case "putString":
                        check("hdlane_pack".equals(args[0]), "write active pack key");
                        pending[0] = (String) args[1];
                        return p;
                    case "commit":
                        active = pending[0];
                        return true;
                    default: throw new AssertionError(method);
                }
            });
        }
    }

    private static void imported(Path pack, Path installed, String[] names) throws IOException {
        for (String name : names) {
            check(Arrays.equals(Files.readAllBytes(pack.resolve(name)), Files.readAllBytes(installed.resolve(name))),
                    "published bytes of " + name);
        }
    }

    private static void usb(Path work, Path assets) throws Exception {
        App app = new App(Files.createDirectory(work.resolve("app-files")));
        Path usb = Files.createDirectories(work.resolve("usb/HMGAPI/hdlanes"));
        String[] names = assets.toFile().list((dir, name) -> name.endsWith(".hlt") || name.equals("manifest.json"));
        check(names != null && names.length > 1, "packaged tiles and manifest");
        Arrays.sort(names);
        for (String name : names) Files.copy(assets.resolve(name), usb.resolve(name));
        int expected = new JSONObject(new String(Files.readAllBytes(usb.resolve("manifest.json")),
                StandardCharsets.UTF_8)).getInt("tileCount");
        check(expected == names.length - 1, "manifest inventory size");
        check(HdLaneStore.importFrom(app, usb.toFile()) == expected, "import complete pack");
        String first = app.active;
        check(!first.isEmpty(), "active pack selected");
        Path installed = app.files.toPath().resolve(first);
        imported(assets, installed, names);

        Path victim = usb.resolve(names[0]);
        check(victim.toString().endsWith(".hlt"), "tile chosen for corruption");
        byte[] damaged = Files.readAllBytes(victim);
        damaged[0] ^= 1;
        Files.write(victim, damaged); // Same size still matches the manifest.
        try {
            HdLaneStore.importFrom(app, usb.toFile());
            throw new AssertionError("Published malformed USB pack");
        } catch (IOException expectedFailure) {}
        check(first.equals(app.active), "failed replacement kept active pack");
        imported(assets, installed, names);

        Files.write(victim, Files.readAllBytes(assets.resolve(names[0])));
        check(HdLaneStore.importFrom(app, usb.toFile()) == expected && !app.active.equals(first),
                "repaired pack can replace the previous generation");
        imported(assets, app.files.toPath().resolve(app.active), names);
    }

    private static void next(DriveLog.Reader reader, int delta, int status, int residual) throws IOException {
        DriveLog.Record record = reader.next();
        byte[] bytes = {1, (byte)status, (byte)(residual >> 8), (byte)residual};
        check(record != null && record.source == 15 && record.deltaMs == delta
                && Arrays.equals(record.payload, bytes), "type 15 schema and time at " + delta);
    }

    private static void recording(Path work) throws IOException {
        final long start = 10000;
        long[] time = {start};
        DriveCapture.Clock previous = DriveCapture.clock;
        Path file = work.resolve("hd.tmr");
        byte[] extra = {1, 1, 0, 50, 37, 127};
        byte[] badVersion = {2, 1, 0, 50};
        byte[] badStatus = {1, (byte)255, 0, 50};
        try (DriveLog.Writer writer = new DriveLog.Writer(new FileOutputStream(file.toFile()),
                "PRIVATE_ROUTE", 1700000000, start)) {
            DriveCapture.clock = () -> time[0];
            DriveCapture.setSink((source, mono, wall, data) -> {
                try { writer.write(mono - start, source, data); }
                catch (IOException failure) { throw new AssertionError(failure); }
            });
            HdLaneDiagnostics.sample("matched", .123f);
            time[0] += 999;
            HdLaneDiagnostics.sample("matched", .22f);
            time[0]++;
            HdLaneDiagnostics.sample("matched", 3.14f);
            time[0]++;
            HdLaneDiagnostics.sample("no_tile", Float.NaN);
            time[0]++;
            HdLaneDiagnostics.sample("PRIVATE_LINK_22", Float.NaN);
            for (byte[] malformed : new byte[][]{extra, badVersion, badStatus, {1, 1, 0}}) {
                writer.write(1003, DriveLog.HD_LANES, malformed);
            }
        } finally {
            DriveCapture.setSink(null);
            DriveCapture.clock = previous;
        }
        try (DriveLog.Reader raw = new DriveLog.Reader(Files.newInputStream(file))) {
            next(raw, 0, 1, 12);
            next(raw, 1000, 1, 314);
            next(raw, 1001, 3, 65535);
            next(raw, 1002, 0, 65535);
        }
        ByteArrayOutputStream exported = new ByteArrayOutputStream();
        check(DriveLogPrivacy.write(file.toFile(), exported) == 4, "drop malformed type 15 records");
        try (DriveLog.Reader clean = new DriveLog.Reader(new ByteArrayInputStream(exported.toByteArray()))) {
            check(clean.appVersion.equals("redacted"), "header privacy");
            next(clean, 0, 1, 12);
            next(clean, 1000, 1, 314);
            next(clean, 1001, 3, 65535);
            next(clean, 1002, 0, 65535);
            check(clean.next() == null, "only four allowlisted fixed-width records exported");
        }
        String diagnostics = HdLaneDiagnostics.exportText();
        check(diagnostics.contains("lastStatus=unknown") && !diagnostics.contains("PRIVATE_LINK"),
                "diagnostics use allowlisted status codes");
    }

    public static void main(String[] args) throws Exception {
        Path work = new File(args[0]).getCanonicalFile().toPath();
        tile();
        usb(work, new File(args[1]).getCanonicalFile().toPath());
        recording(work);
        System.out.println("PASS HLT1 bounds, packaged tile import and atomic replacement, TMR type 15 timing and privacy");
    }
}
