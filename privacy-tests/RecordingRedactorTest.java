package kr.carrot.tmwidget;

import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import org.json.JSONObject;

public class RecordingRedactorTest {
    static final Map<String, byte[]> fixture = new HashMap<String, byte[]>();
    static void check(boolean ok, String label) { if (!ok) throw new AssertionError(label); }
    static void equal(byte[] expect, byte[] got, String label) { check(Arrays.equals(expect, got), label); }
    static byte[] concat(byte[] a, byte[] b) {
        byte[] result = Arrays.copyOf(a, a.length+b.length);
        System.arraycopy(b, 0, result, a.length, b.length);
        return result;
    }
    static byte[] batch(byte[]... records) {
        int size = 6;
        for (byte[] record : records) size += 4 + record.length;
        ByteBuffer out = ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN);
        out.put(new byte[]{'C','V','B','1'}).putShort((short)records.length);
        for (byte[] record : records) out.putInt(record.length).put(record);
        return out.array();
    }

    static void compact() {
        for (String name : new String[]{"car", "model", "radar", "man", "nav"}) {
            byte[] raw = fixture.get(name), saved = raw.clone();
            int source = name.equals("nav") ? 2 : 1;
            byte[] expected = fixture.containsKey("clean_"+name) ? fixture.get("clean_"+name) : raw;
            equal(expected, RecordingRedactor.redact(source, raw), "actual encoder "+name);
            equal(saved, raw, "original "+name);
            for (int i = 0; i < raw.length; i++) {
                check(RecordingRedactor.redact(source, Arrays.copyOf(raw, i)) == null, name+" prefix "+i);
            }
            check(RecordingRedactor.redact(source, concat(raw, new byte[]{37, 126})) == null, name+" tail");
        }
        byte[] nav = fixture.get("nav"), car = fixture.get("car"), radar = fixture.get("radar");
        byte[] future = nav.clone(); future[8] = 2;
        byte[] unknown = nav.clone(); unknown[4] = 7;
        byte[] badCar = car.clone(); badCar[8+32] = 2;
        byte[] flags = car.clone(); flags[5] = 8;
        byte[] huge = nav.clone(); huge[18] = -1; huge[19] = -1;
        byte[] badRadar = radar.clone(); badRadar[8+41] = 7;
        byte[] badModel = fixture.get("model").clone(); badModel[16] = -1; badModel[17] = -1;
        for (byte[] item : new byte[][]{future, unknown, flags, badCar, huge, badRadar, badModel}) {
            check(RecordingRedactor.redact(1, item) == null, "unknown/invalid field");
        }
        check(RecordingRedactor.redact(2, car) == null, "wrong channel");
        byte[] good = batch(car, fixture.get("clean_nav"), radar);
        RecordingRedactor redactor = new RecordingRedactor();
        equal(good, redactor.packet(1, batch(car, batch(future, nav, unknown), badCar, radar)), "mixed nested");
        check(redactor.dropped == 3, "omitted batch children");
        check(RecordingRedactor.redact(1, batch(future, unknown)) == null, "all unsupported");
        check(RecordingRedactor.redact(1, batch(car, batch(car, batch(car, batch(car, batch(car)))))) == null,
                "depth bound");
        check(RecordingRedactor.redact(1, concat(batch(nav), new byte[]{1})) == null, "outer trailing");
        byte[] brokenEnvelope = batch(car, nav); brokenEnvelope[7] = -1;
        check(RecordingRedactor.redact(1, brokenEnvelope) == null, "envelope size");
        check(RecordingRedactor.redact(1, new byte[524289]) == null, "outer byte bound");
        byte[][] many = new byte[257][];
        Arrays.fill(many, car);
        check(RecordingRedactor.redact(1, batch(many)) == null, "batch count");
        CompactParser parser = new CompactParser();
        byte[] all = batch(fixture.get("model"), car, radar, fixture.get("man"), nav);
        check(parser.accept(RecordingRedactor.redact(1, all), 5000), "replay parser");
        NavInfo n = parser.navigation(5000);
        check(!n.position && !n.turnPoint && n.routePointCount == 0 && n.destinationName.isEmpty()
                && n.road.isEmpty() && n.turnM == 150 && n.guideCount == 3 && n.roadLimitKph == 80, "navigation");
        n = parser.carrotMan(5000);
        check(!n.position && n.road.isEmpty() && n.routePointCount == 0 && n.remainingM == 8000, "carrotMan");
        RoadFrame road = parser.snapshot(5000);
        check(road != null && road.speedKph == 56 && road.leadTrackId == 3 && road.pathX.length == 3,
                "speed, radar and model survive");
    }

    static byte[] grt() throws Exception {
        String status = "{\"bridgeVersion\":\"1.3.7\",\"timestampMs\":1700000001000,"
                + "\"discoveredCarrotIp\":\"192.168.42.77\",\"targets\":\"[192.168.42.77]\","
                + "\"routeStatus\":\"Private road\",\"commaAlive\":true,\"commaTxEnabled\":true,"
                + "\"lastPacket\":{\"epochTime\":1700000001,\"szGoalName\":\"PRIVATE-CENTER\","
                + "\"szTBTMainText\":\"PRIVATE-TURN\",\"szNearDirName\":\"PRIVATE-DIR\","
                + "\"szPosRoadName\":\"PRIVATE-ROAD\",\"nTBTTurnType\":13,\"nTBTDist\":160,"
                + "\"goalPosX\":127.07,\"goalPosY\":37.57,\"vpPosPointLat\":37.57,"
                + "\"vpPosPointLon\":127.07,\"nPosAngle\":130.25,\"nPosSpeed\":54.75}}";
        byte[] raw = status.getBytes(StandardCharsets.UTF_8);
        for (int source : new int[]{6, 7}) {
            byte[] clean = RecordingRedactor.redact(source, raw);
            check(clean != null, "known GRT");
            String text = new String(clean, StandardCharsets.UTF_8);
            for (String secret : new String[]{"192.168.", "Private", "PRIVATE-", "127.07", "37.57", "130.25"}) {
                check(!text.contains(secret), "GRT secret "+secret);
            }
            JSONObject object = new JSONObject(text);
            JSONObject pkt = object.getJSONObject("lastPacket");
            for (String key : new String[]{"goalPosX","goalPosY","vpPosPointLat","vpPosPointLon","nPosAngle"}) {
                check(pkt.getDouble(key) == 0, "GRT zero "+key);
            }
            check(pkt.getInt("nTBTDist") == 160 && pkt.getDouble("nPosSpeed") == 54.75, "GRT metrics");
            // Reject unknown schema, trailing bytes, truncated JSON, duplicate names and wrong types.
            for (String bad : new String[]{status+"x", status+"\u0000hidden", status.substring(0, status.length()-1),
                    status.replace("1.3.7","1.4.0"), status.replace("54.75","\"PRIVATE\""),
                    status.replace("szGoalName","unmapped"), status.replace("nPosAngle","nPosSpeed"),
                    "[]", "{}", "{\"debug\":\"127.07\"}"}) {
                check(RecordingRedactor.redact(source, bad.getBytes(StandardCharsets.UTF_8)) == null, "invalid GRT");
            }
        }
        return raw;
    }

    static void performance() {
        ByteBuffer buf = ByteBuffer.allocate(88).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(1).putInt(100).putInt(99).putInt(60000);
        for (int i = 0; i < 6; i++) buf.putInt(200).putInt(400).putInt(600);
        byte[] good = buf.array();
        equal(good, RecordingRedactor.redact(3, good), "timing telemetry");
        for (int index : new int[]{0,1,2,3,4,5,6}) {
            byte[] bad = good.clone(); ByteBuffer.wrap(bad).order(ByteOrder.LITTLE_ENDIAN).putInt(index*4,-1);
            check(RecordingRedactor.redact(3,bad) == null,"bad perf");
        }
        check(RecordingRedactor.redact(3, concat(good, new byte[1])) == null, "perf tail");
        for (int channel : new int[]{4,5,8}) {
            equal(new byte[0], RecordingRedactor.redact(channel, new byte[0]), "reset");
            check(RecordingRedactor.redact(channel,good) == null, "reset payload");
        }
        check(RecordingRedactor.redact(999,good) == null, "unknown source");
    }

    static void segment(File dir, byte[] grt) throws Exception {
        File source = new File(dir,"original.tmr");
        try (DriveLog.Writer writer = new DriveLog.Writer(new FileOutputStream(source), "PRIVATE-HEADER", 10000, 50)) {
            writer.write(0,1,fixture.get("car"));
            writer.write(1,2,fixture.get("nav"));
            writer.write(2,6,grt);
            writer.write(3,1,new byte[]{'n','o'});
            writer.write(4,4,new byte[0]);
        }
        byte[] original = Files.readAllBytes(source.toPath());
        final boolean[] closed = {false};
        ByteArrayOutputStream safe = new ByteArrayOutputStream() {
            @Override public void close() { closed[0] = true; }
        };
        check(DriveLogPrivacy.write(source,safe) == 1 && !closed[0], "stream ownership and omissions");
        check(!new String(safe.toByteArray(),StandardCharsets.ISO_8859_1).contains("PRIVATE"), "source isolation");
        equal(original,Files.readAllBytes(source.toPath()),"preserved original");
        try (DriveLog.Reader r = new DriveLog.Reader(new ByteArrayInputStream(safe.toByteArray()))) {
            check(!r.appVersion.equals("PRIVATE-HEADER") && r.wallStartMs == 10000 && r.monotonicStartMs == 50,
                    "safe header and replay clocks");
            equal(fixture.get("car"),r.next().payload,"container car");
            DriveLog.Record nav = r.next(); check(nav.source == 2 && nav.deltaMs == 1, "nav timing");
            equal(fixture.get("clean_nav"),nav.payload,"container nav");
            check(r.next().source == 6 && r.next().source == 4 && r.next() == null, "closure");
        }
        for (int fieldOffset : new int[]{24, 26}) {
            byte[] changed = original.clone();
            changed[fieldOffset]++;
            Files.write(source.toPath(), changed);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            try { DriveLogPrivacy.write(source, output); throw new AssertionError("unexpected header schema"); }
            catch (IOException expected) { check(output.size() == 0, "reject unknown schema before writing"); }
        }
        for (int use : new int[]{original.length-1,original.length+1}) {
            Files.write(source.toPath(),Arrays.copyOf(original,use));
            try { DriveLogPrivacy.write(source, new ByteArrayOutputStream()); throw new AssertionError("bad TMR"); }
            catch (IOException expected) {}
        }
    }

    public static void main(String[] args) throws Exception {
        for (String line : Files.readAllLines(new File(args[0]).toPath(), StandardCharsets.UTF_8)) {
            String[] parts = line.split(" ");
            byte[] bytes = new byte[parts[1].length()/2];
            for (int i=0;i<bytes.length;i++) bytes[i] = (byte)Integer.parseInt(parts[1].substring(i*2,i*2+2),16);
            fixture.put(parts[0],bytes);
        }
        compact(); performance(); byte[] grt = grt(); segment(new File(args[1]),grt);
        // Captured directly from GRT 41d7936 CarrotPacket.toJson() + buildStatusJsonString
        // with synthetic fields. Only the wall timestamp was frozen for this fixture.
        byte[] complete = Files.readAllBytes(new File(args[2]).toPath());
        byte[] clean = RecordingRedactor.redact(DriveLog.GRT, complete);
        check(clean != null, "full GRT producer status");
        File local = new File(args[1], "clean-grt.json");
        Files.write(local.toPath(), clean);
        BridgeAddress.Status parsed = BridgeAddress.read(local);
        check(parsed != null && !parsed.navigation.position && parsed.navigation.turnM == 160
                && parsed.address.isEmpty() && parsed.navigation.nearDirection.isEmpty(),
                "production reader consumes full sanitized GRT status");
        System.out.println("Privacy: pinned binary fixtures, replay parser, GRT, nested batches, rejected forms and segment copy passed");
    }
}
