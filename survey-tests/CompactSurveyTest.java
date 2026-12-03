package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public final class CompactSurveyTest {
    private static final Map<String, byte[]> fixtures = new HashMap<>();

    private static void check(boolean pass, String description) {
        if (!pass) throw new AssertionError(description);
    }

    private static void loadFixtures() throws Exception {
        for (String row : Files.readAllLines(Paths.get("survey-tests/encoder-fixtures.txt"))) {
            String[] pair = row.split(" ");
            byte[] bytes = new byte[pair[1].length() / 2];
            for (int i = 0; i < bytes.length; i++) {
                bytes[i] = (byte) Integer.parseInt(pair[1].substring(i * 2, i * 2 + 2), 16);
            }
            fixtures.put(pair[0], bytes);
        }
    }

    private static byte[] batch(byte[]... records) {
        int size = 6;
        for (byte[] record : records) size += 4 + record.length;
        ByteBuffer out = ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN);
        out.put(new byte[]{'C', 'V', 'B', '1'}).putShort((short) records.length);
        for (byte[] record : records) out.putInt(record.length).put(record);
        return out.array();
    }

    private static String row(CompactParser parser, long now) {
        StringBuilder out = new StringBuilder("road");
        parser.appendSurveyCsv(out, now);
        return out.toString();
    }

    private static String line(CompactParser parser, String service, long now) {
        for (String line : parser.surveyStatus(now).split("\n")) {
            if (line.startsWith(service + " ")) return line;
        }
        throw new AssertionError("missing survey row " + service);
    }

    private static void statusAndReplay() {
        CompactParser p = new CompactParser();
        check(row(p, 0).equals("road,,,,,,,"), "empty survey CSV");
        check(p.acceptRecording(batch(fixtures.get("gps-fix"), fixtures.get("self-on"),
                fixtures.get("plan-mixed"), fixtures.get("pose")), 3000, false), "main recording");
        check(row(p, 3000).equals("road,1,1,2.25,-1.25,3,1,2"), "signed measurements and enum offsets");
        check(line(p, "selfdriveState", 3011).contains("enabled=1"), "selfdrive detail");
        check(line(p, "gpsLocationExternal", 3011).contains("hAcc=2.25m"), "GPS detail");
        check(line(p, "livePose", 3011).contains("11ms"), "elapsed time uses local receipt");
        check(!p.surveyStatus(3011).contains("fixture-only"), "no alert text in survey");
        check(p.snapshot(3000) == null && p.navigation(3000) == NavInfo.EMPTY, "no position or road fusion");
        check(!p.acceptRecording(fixtures.get("pose"), 3020, true), "navigation-only recording isolation");
        check(row(p, 3999).equals("road,1,1,2.25,-1.25,3,1,2"), "fresh before cutoff");
        check(row(p, 4000).equals("road,,1,2.25,,,,"), "independent cutoff for GPS");
        check(row(p, 5000).equals("road,,,,,,,"), "all stale");
        check(line(p, "livePose", 5000).contains("지연") && !line(p, "gpsLocationExternal", 5000).contains("hAcc"),
                "stale diagnostics show age without old values");
        check(p.accept(fixtures.get("self-off"), 6000), "disabled valid");
        check(p.accept(fixtures.get("plan-empty"), 6000), "empty planner lists valid");
        check(p.accept(fixtures.get("gps-no-fix"), 6000), "no-fix valid");
        check(row(p, 6000).equals("road,0,0,,,0,,0"), "explicit false or enum zero vs missing samples");
        check(line(p, "gpsLocationExternal", 6000).contains("2건"), "per-service accepted count");
        check(row(p, 5999).equals("road,,,,,,,"), "clock going backwards withholds future samples");
        p.clear();
        check(row(p, 6000).equals("road,,,,,,,") && line(p, "gpsLocationExternal", 6000).contains("미수신"),
                "disconnect resets timestamps and counts");
    }

    private static void rejected(CompactParser p, byte[] record, String why) {
        String before = p.surveyStatus(1050);
        check(!p.accept(record, 1050), why);
        check(before.equals(p.surveyStatus(1050)), "invalid record changed state: " + why);
    }

    private static void invalidByte(CompactParser p, String name, int offset, int value) {
        byte[] bytes = fixtures.get(name).clone();
        bytes[8 + offset] = (byte) value;
        rejected(p, bytes, name + " field at " + offset);
    }

    private static void checkRecordBounds() {
        CompactParser p = new CompactParser();
        for (String name : new String[]{"self-on", "self-off", "gps-fix", "gps-no-fix",
                "plan-empty", "plan-mixed", "plan-full", "pose"}) {
            byte[] bytes = fixtures.get(name);
            check(p.accept(bytes, 1000), "accept pinned sender record " + name);
            check(p.snapshot(1000) == null, "survey produces no road " + name);
            for (int i = 0; i < bytes.length; i++) rejected(p, Arrays.copyOf(bytes, i), name + " truncated " + i);
            rejected(p, Arrays.copyOf(bytes, bytes.length + 1), name + " trailing");
            byte[] reserved = bytes.clone();
            reserved[5] = 1;
            rejected(p, reserved, name + " reserved header byte");
            check(!p.acceptNavigation(bytes, 1050), "wrong source " + name);
            byte[] forgedCvr = bytes.clone();
            forgedCvr[2] = 'R';
            check(!p.acceptRecording(forgedCvr, 1050, false), "CVR navigation marker " + name);
        }
        for (int offset : new int[]{0, 1, 2, 3, 4, 20, 35}) invalidByte(p, "self-on", offset, 255);
        for (int offset : new int[]{0, 6, 12, 38}) invalidByte(p, "plan-full", offset, 5);
        invalidByte(p, "gps-fix", 32, 2);
        for (int offset : new int[]{24, 49, 74, 99, 100, 101, 102}) invalidByte(p, "pose", offset, 2);
        for (String name : new String[]{"gps-fix", "plan-full", "pose"}) {
            byte[] bytes = fixtures.get(name).clone();
            ByteBuffer b = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
            if (name.equals("gps-fix")) b.putDouble(8, Double.NaN);
            if (name.equals("plan-full")) b.putFloat(10, Float.POSITIVE_INFINITY);
            if (name.equals("pose")) b.putFloat(8, Float.NEGATIVE_INFINITY);
            rejected(p, bytes, "nonfinite " + name);
        }
        // Every Pinned-writer text length is a u16 byte count, including the maximum.
        byte[] large = new byte[8 + 10 + 65535];
        System.arraycopy(fixtures.get("self-off"), 0, large, 0, 12);
        large[12] = large[13] = (byte) 0xff;
        Arrays.fill(large, 14, 14 + 65535, (byte)'a');
        check(p.accept(large, 1000), "full u16 text span");
    }

    private static void mixedBatchesAndRoadFreshness() {
        CompactParser p = new CompactParser();
        byte[] gps = fixtures.get("gps-fix"), pose = fixtures.get("pose");
        byte[] mixed = batch(fixtures.get("model"), Arrays.copyOf(gps, 10), gps,
                Arrays.copyOf(fixtures.get("plan-full"), 10), pose);
        check(p.accept(mixed, 2500) && p.snapshot(2500) != null, "valid neighbors in mixed packet");
        check(p.modelSample(2500) == 2500 && row(p, 2500).equals("road,,1,2.25,,,1,"), "only valid records applied");
        RoadFrame original = p.snapshot(2500);
        check(p.accept(batch(gps, pose), 3000) && p.snapshot(3000) == original, "identity preserved");
        check(p.modelSample(3000) == 2500, "survey preserved receipt time of model");
        check(p.accept(pose, 3750) && p.snapshot(3750) == null && p.modelSample(3750) == 0,
                "survey cannot keep a model alive");
        CompactParser isolated = new CompactParser();
        check(isolated.accept(batch(Arrays.copyOf(gps, 6), Arrays.copyOf(fixtures.get("model"), 10), pose), 1000)
                && row(isolated, 1000).equals("road,,,,,,1,"), "framed short header and malformed model cannot mask pose");
        check(!p.accept(Arrays.copyOf(mixed, mixed.length - 1), 4000), "broken CVB length");
        check(!p.accept(Arrays.copyOf(mixed, mixed.length + 1), 4000), "trailing CVB data");
        check(p.snapshot(4000) == null && line(p, "livePose", 4000).contains("3건"), "envelope rejection is atomic");
    }

    private static void primaryConnectionWatchdog() {
        CompactParser p = new CompactParser();
        byte[] gps = fixtures.get("gps-fix"), pose = fixtures.get("pose"), model = fixtures.get("model");
        check(!p.acceptPrimary(pose, 1000), "survey alone cannot reset primary watchdog");
        check(!p.acceptPrimary(batch(gps, pose), 1010), "survey-only batch cannot reset primary watchdog");
        check(row(p, 1010).equals("road,,1,2.25,,,1,") && line(p, "livePose", 1010).contains("2건"),
                "watchdog routing still collects each survey once");
        check(p.acceptPrimary(batch(gps, model), 1020) && p.snapshot(1020) != null,
                "mixed survey and road refresh watchdog");
    }

    private static void nestedRecordings() {
        byte[] gps = fixtures.get("gps-fix"), noFix = fixtures.get("gps-no-fix");
        CompactParser p = new CompactParser();
        byte[] shorts = batch(new byte[0], Arrays.copyOf(gps, 4), Arrays.copyOf(gps, 7));
        byte[] nested = batch(noFix, batch(shorts, batch(batch(gps))), fixtures.get("pose"));
        check(p.acceptRecording(nested, 1000, false) && row(p, 1000).equals("road,,1,2.25,,,1,"),
                "four nested recording levels preserve order and valid siblings");
        check(line(p, "gpsLocationExternal", 1000).contains("2건"), "nested GPS counted once");
        check(!p.acceptRecording(nested, 1100, true), "navigation-only nested recording ignores survey");

        byte[][] leaves = new byte[255][];
        Arrays.fill(leaves, new byte[0]);
        check(p.acceptRecording(batch(batch(leaves), noFix), 1200, false),
                "256 total recorded leaves including zero-byte siblings");
        String before = p.surveyStatus(1300);
        byte[] extraLevel = batch(batch(batch(batch(batch(gps)))));
        byte[] incomplete = batch(gps);
        incomplete = Arrays.copyOf(incomplete, incomplete.length - 1);
        for (byte[] invalid : new byte[][]{batch(gps, batch(leaves), noFix), extraLevel, batch(gps, incomplete),
                batch(gps, batch()), batch(gps, new byte[]{'C', 'V', 'B', '1'}),
                batch(gps, Arrays.copyOf(batch(noFix), batch(noFix).length + 1))}) {
            check(!p.acceptRecording(invalid, 1300, false), "malformed nested envelope or bounds");
            check(p.surveyStatus(1300).equals(before), "no partial recording updates on bad nested envelope");
        }
    }

    private static void tunnelMotion() {
        CompactParser p = new CompactParser();
        byte[] car = ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN)
                .put(new byte[]{'C','V','S','1',1,0,1,0}).putFloat(15).putFloat(0).putFloat(12).array();
        check(p.accept(car, 300) && p.snapshot(300) == null, "speed without a road model");
        check(p.tunnelSpeedMps(1299) == 15 && Float.isNaN(p.tunnelSpeedMps(1300)), "raw fresh tunnel speed");

        byte[] record = new byte[119];
        ByteBuffer b = ByteBuffer.wrap(record).order(ByteOrder.LITTLE_ENDIAN);
        b.put(new byte[]{'C','V','S','1',20,0,1,0});
        int start = 8;
        b.putFloat(start, .2f).putFloat(start+4, .1f);
        b.putFloat(start+79, .1f).putFloat(start+83, .2f);
        for (int i : new int[]{24,99,100,101,102}) b.put(start+i, (byte)1);
        check(p.accept(record, 300), "livePose fixture");
        double expected = (.1*Math.sin(.2) + .2*Math.cos(.2)) / Math.cos(.1);
        check(Math.abs(p.tunnelYawRate(549)-expected) < 1e-6 && Float.isNaN(p.tunnelYawRate(550)),
                "clockwise NED yaw rate expires at 250 ms");
        for (int flag : new int[]{24,99,100,101,102}) {
            b.put(start+flag, (byte)0);
            check(p.accept(record, 560) && Float.isNaN(p.tunnelYawRate(560)), "quality flag "+flag);
            b.put(start+flag, (byte)1);
        }
        b.putFloat(start+95, .5f);
        check(p.accept(record, 600) && Float.isNaN(p.tunnelYawRate(600)), "high angular rate uncertainty");
        b.putFloat(start+95, .01f).putFloat(start+4, 1.5f);
        check(p.accept(record, 601) && Float.isNaN(p.tunnelYawRate(601)), "extreme pitch");
        b.putFloat(start+4, 0).putFloat(start, 0).putFloat(start+83, -.2f);
        check(p.accept(record, 650) && p.tunnelYawRate(650) == -.2f, "left turn yaw sign");
        p.clear();
        check(Float.isNaN(p.tunnelYawRate(650)) && Float.isNaN(p.tunnelSpeedMps(650)), "socket reset");
    }

    public static void main(String[] args) throws Exception {
        loadFixtures();
        tunnelMotion();
        checkRecordBounds();
        statusAndReplay();
        mixedBatchesAndRoadFreshness();
        nestedRecordings();
        primaryConnectionWatchdog();
        System.out.println("PASS pinned compact survey fixtures, bounds, status, CSV, batch isolation and road expiry");
    }
}
