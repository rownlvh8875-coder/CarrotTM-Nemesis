package kr.carrot.tmwidget;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

public final class ReplayTest {
    private static final long WALL = 1_680_000_000_000L, MONO = 84_000L;
    private static final byte[] EMPTY = {};
    private static void check(boolean ok, String description) {
        if (!ok) throw new AssertionError(description);
    }

    private static byte[] fixture(Path file, String key) throws IOException {
        for (String line : Files.readAllLines(file)) {
            String[] pair = line.split(" ");
            if (key.equals(pair[0])) {
                byte[] bytes = new byte[pair[1].length() / 2];
                for (int i = 0; i < bytes.length; i++) {
                    bytes[i] = (byte) Integer.parseInt(pair[1].substring(2*i, 2*i+2), 16);
                }
                return bytes;
            }
        }
        throw new IOException("Missing fixture " + key);
    }

    private static void clock() {
        ReplayClock c = new ReplayClock(500, 1);
        check(c.position(625) == 125, "1x");
        c.setRate(625, 4);
        check(c.position(625) == 125 && c.position(700) == 425, "4x with continuity");
        c.setRate(700, 1);
        check(c.position(850) == 575, "restore 1x with continuity");
    }

    private static byte[] grt(int at, int turnM, boolean enabled) {
        String json = "{\"timestampMs\":" + (WALL + at) + ",\"commaTxEnabled\":" + enabled
                + ",\"commaAlive\":true,\"discoveredCarrotIp\":\"192.168.0.8\",\"lastPacket\":{"
                + "\"epochTime\":" + ((WALL + at) / 1000) + ",\"nTBTTurnType\":13,\"nTBTDist\":" + turnM
                + ",\"vpPosPointLat\":37.5,\"vpPosPointLon\":127.1,\"szPosRoadName\":\"PRIVATE_STREET\"}}";
        return json.getBytes(StandardCharsets.UTF_8);
    }

    private static DriveLog.Writer writer(File f, int start) throws IOException {
        return new DriveLog.Writer(new FileOutputStream(f), "test", WALL + start, MONO + start);
    }

    public static void main(String[] args) throws Exception {
        clock();
        Path repo = new File(args[0]).toPath(), scratch = new File(args[1]).toPath();
        File session = Files.createDirectory(scratch.resolve("saved")).toFile();
        byte[] model = fixture(repo.resolve("radar-tests/lead-cue-fixtures.txt"), "model");
        byte[] radar = fixture(repo.resolve("radar-tests/lead-cue-fixtures.txt"), "fcw");
        byte[] car = fixture(repo.resolve("car-state-tests/encoder-fixtures.txt"), "all");
        byte[] nav = Files.readAllBytes(scratch.resolve("route.bin"));
        // Create files in reverse order so directory enumeration cannot define playback order.
        File second = new File(session, "0002.tmr"), first = new File(session, "0001.tmr");
        try (DriveLog.Writer w = writer(second, 1200)) {
            w.write(0, DriveLog.PRIMARY, model);
            w.write(10, DriveLog.NAV_RESET, EMPTY);
            w.write(300, DriveLog.PRIMARY_RESET, EMPTY);
            w.write(400, DriveLog.GRT_FALLBACK, grt(1600, 233, true));
            w.write(4800, DriveLog.PRIMARY_RESET, EMPTY);
            w.write(5801, DriveLog.GRT, grt(7001, 0, false));
            w.write(5900, DriveLog.GRT, grt(7100, 222, true));
            w.write(5910, DriveLog.GRT_RESET, EMPTY);
        }
        try (DriveLog.Writer w = writer(first, 0)) {
            w.write(0, DriveLog.PRIMARY, model);
            w.write(0, DriveLog.PRIMARY, car);
            w.write(0, DriveLog.PRIMARY, radar);
            Path survey = repo.resolve("privacy-tests/encoder-fixtures.txt");
            for (String field : new String[]{"clean_selfdrive", "clean_gps", "plan", "clean_pose"}) {
                w.write(0, DriveLog.PRIMARY, fixture(survey, field));
            }
            w.write(20, DriveLog.GRT, grt(20, 333, true));
            w.write(30, DriveLog.NAV, nav);
        }
        try (ReplaySource reader = new ReplaySource(session)) {
            RoadFrame f = reader.frameAt(0);
            check(f.speedKph == 51 && f.carSignals == 31 && f.leadCue == RoadFrame.LEAD_FCW, "batch of simultaneous packets");
            check(reader.sampledRaw().freshVision && reader.sampledModelTime() == MONO, "recorded raw model receipt");
            check(reader.frameAt(19).nav == NavInfo.EMPTY, "future GRT unavailable");
            check(reader.sampledWallTime() == WALL + 19, "sample UTC between recorded packets");
            f = reader.frameAt(20);
            check(f.nav.turnM == 333 && f.nav.source == NavInfo.BRIDGE, "primary GRT with original wall clock");
            f = reader.frameAt(30);
            check(f.nav.source == NavInfo.COMMA && f.nav.turnM == 100 && f.nav.routePointCount == 2, "comma priority over GRT");
            check(reader.frameAt(599).leadCue == RoadFrame.LEAD_FCW && reader.frameAt(600).leadCue == 0, "virtual FCW expiry");
            check(reader.frameAt(999).carSignals == 31 && reader.frameAt(1000).carSignals == 0, "virtual signal expiry");
            check(reader.frameAt(1200).nav.routePointCount == 2, "state survives rotation");
            check(reader.frameAt(1210).nav.turnM == 333, "nav reset only");
            reader.frameAt(1250);
            check(!reader.sampledRaw().freshVision && reader.sampledModelTime() == 0,
                    "duplicate model frame IDs cannot corroborate an HD match on replay");
            f = reader.frameAt(1500);
            check(reader.sampledRaw() == null, "primary reset drops raw HD evidence");
            check(f.speedKph == -1 && f.pathX.length == 0 && f.nav.turnM == 333, "primary reset keeps GRT");
            check(reader.frameAt(1600).nav.turnM == 233, "fallback GRT");
            check(reader.frameAt(6999).nav.turnM == 233, "GRT valid just before expiry");
            check(reader.frameAt(7000).nav.turnM == -1, "GRT expires on recorded clock between records");
            check(reader.frameAt(7100).nav.turnM == 222, "fresh GRT reacquired");
            f = reader.frameAt(9000);
            check(reader.sampledWallTime() == WALL + 7110, "solar UTC clamps at final observation");
            check(reader.ended() && reader.sampledTime() == 7110 && f.nav.source == 0, "GRT reset clears cache and EOF clamps display clock");
        }

        ByteArrayOutputStream csv = new ByteArrayOutputStream();
        try (PrintStream out = new PrintStream(csv, true, "UTF-8")) { ReplayCsv.write(session, out); }
        String data = csv.toString("UTF-8");
        String[] lines = data.trim().split("\\r?\\n");
        check(lines.length == 12 && lines[1].startsWith("0,1,51,") && lines[4].startsWith("1200,"), "one CSV row per event time");
        List<String> columns = Arrays.asList(lines[0].split(","));
        int survey = columns.indexOf("selfdrive_enabled"), device = columns.indexOf("widthPixels");
        check(String.join(",", Arrays.copyOfRange(lines[1].split(",", -1), survey, device))
                .equals("1,1,3.25,-0.75,2,1,1,,"), "sanitized survey values usable in PC replay");
        for (String cell : Arrays.copyOfRange(lines[1].split(",", -1), device, columns.size()))
            check(cell.isEmpty(), "legacy recording leaves device columns empty");
        for (String cell : Arrays.copyOfRange(lines[lines.length-1].split(",", -1), survey, columns.size()))
            check(cell.isEmpty(), "no survey values after primary reset");
        check(!data.contains("PRIVATE_STREET") && !data.contains("127.1"), "diagnostic CSV excludes location text/coordinates");
        for (String line : lines) check(line.split(",", -1).length == lines[0].split(",").length, "CSV column count");
        ByteArrayOutputStream repeat = new ByteArrayOutputStream();
        ReplayCsv.write(session, new PrintStream(repeat, true, "UTF-8"));
        check(repeat.toString("UTF-8").equals(data), "deterministic playback");
        try (RandomAccessFile corrupt = new RandomAccessFile(second, "rw")) { corrupt.setLength(corrupt.length() - 1); }
        boolean rejected = false;
        try (ReplaySource source = new ReplaySource(session)) { source.frameAt(9000); }
        catch (IOException truncated) { rejected = true; }
        check(rejected, "truncated last segment rejected");
        try (RandomAccessFile changed = new RandomAccessFile(first, "rw")) {
            changed.seek(24);
            changed.write(66);
        }
        rejected = false;
        try (ReplaySource source = new ReplaySource(first)) { source.frameAt(0); }
        catch (IOException unsupported) { rejected = true; }
        check(rejected, "unknown recorded schema rejected by the shared source");
        System.out.println("PASS replay rates, timeouts, source priority and resets, rotation, EOF and CSV");
    }
}
