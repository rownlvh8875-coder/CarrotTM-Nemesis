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

    static byte[] gpsWithShortSiblings() {
        byte[] gps = fixture.get("gps");
        byte[][] children = new byte[9][];
        for (int i = 0; i < 8; i++) children[i] = Arrays.copyOf(gps, i);
        children[8] = gps;
        return batch(children);
    }

    static void compact() {
        for (String name : new String[]{"car", "model", "radar", "man", "nav", "selfdrive", "gps", "plan", "pose"}) {
            byte[] raw = fixture.get(name), saved = raw.clone();
            int source = name.equals("nav") ? 2 : 1;
            byte[] expected = fixture.containsKey("clean_"+name) ? fixture.get("clean_"+name) : raw;
            equal(expected, RecordingRedactor.redact(source, raw), "actual encoder "+name);
            equal(saved, raw, "original "+name);
            equal(expected, RecordingRedactor.redact(source, expected), "repeated redaction "+name);
            for (int i = 0; i < raw.length; i++) {
                check(RecordingRedactor.redact(source, Arrays.copyOf(raw, i)) == null, name+" prefix "+i);
            }
            check(RecordingRedactor.redact(source, concat(raw, new byte[]{37, 126})) == null, name+" tail");
        }
        byte[] nav = fixture.get("nav"), car = fixture.get("car"), radar = fixture.get("radar");
        byte[] future = nav.clone(); future[8] = 2;
        byte[] unknown = nav.clone(); unknown[4] = (byte)250;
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
        RecordingRedactor shortSiblings = new RecordingRedactor();
        equal(batch(fixture.get("clean_gps")), shortSiblings.packet(DriveLog.PRIMARY, batch(gpsWithShortSiblings())),
                "nested GPS survives individually framed 0–7 byte siblings");
        check(shortSiblings.dropped == 8, "each short leaf is counted");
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
        byte[][] empty = new byte[256][];
        Arrays.fill(empty, new byte[0]);
        RecordingRedactor overflow = new RecordingRedactor();
        check(overflow.packet(1, batch(car, batch(empty))) == null && overflow.dropped == 1,
                "nested short leaves still count toward the 256-leaf limit");
        RecordingRedactor allShort = new RecordingRedactor();
        check(allShort.packet(1, batch(empty)) == null && allShort.dropped == 256, "all short leaves omitted");
        byte[] negative = batch(new byte[0]);
        ByteBuffer.wrap(negative).order(ByteOrder.LITTLE_ENDIAN).putInt(6, -1);
        check(RecordingRedactor.redact(1, batch(car, negative)) == null, "negative nested length is unframed");
        CompactParser parser = new CompactParser();
        byte[] all = batch(fixture.get("model"), car, radar, fixture.get("man"), nav);
        check(parser.acceptRecording(RecordingRedactor.redact(1, all), 5000, false), "replay parser");
        NavInfo n = parser.navigation(5000);
        check(!n.position && !n.turnPoint && n.routePointCount == 3 && n.destinationName.isEmpty()
                && n.road.isEmpty() && n.turnM == 150 && n.guideCount == 3 && n.roadLimitKph == 80, "navigation");
        n = parser.carrotMan(5000);
        check(!n.position && n.road.isEmpty() && n.routePointCount == 2 && n.remainingM == 8000, "carrotMan");
        RoadFrame road = parser.snapshot(5000);
        check(road != null && road.speedKph == 56 && road.leadTrackId == 3 && road.pathX.length == 3,
                "speed, radar and model survive");
    }

    static void invalidSurveyField(String name, int offset, int value) {
        byte[] bad = fixture.get(name).clone();
        bad[offset] = (byte)value;
        check(RecordingRedactor.redact(DriveLog.PRIMARY, bad) == null, name + " invalid field at " + offset);
    }

    static void survey() {
        for (String name : new String[]{"selfdrive", "gps", "plan", "pose"}) {
            check(RecordingRedactor.redact(DriveLog.NAV, fixture.get(name)) == null, name + " on nav-only input");
            invalidSurveyField(name, 5, 1); // reserved header byte
            invalidSurveyField(name, 2, 'R'); // CVR1 is reserved for navigation count metadata
        }
        invalidSurveyField("selfdrive", 8, 2); // enabled
        invalidSurveyField("selfdrive", 9, 4); // personality
        invalidSurveyField("selfdrive", 10, 3); // alertStatus
        invalidSurveyField("selfdrive", 11, 4); // alertSize
        invalidSurveyField("selfdrive", 13, 255); // alertType length
        invalidSurveyField("gps", 40, 2); // hasFix
        invalidSurveyField("plan", 8, 2); // f32_first_list count > 1
        invalidSurveyField("plan", fixture.get("plan").length - 5, 5); // longitudinalPlanSource
        for (int offset : new int[]{32, 57, 82, 107, 108, 109, 110})
            invalidSurveyField("pose", offset, 5); // four measurement-valid and three health flags
        byte[] badGps = fixture.get("gps").clone(), badPose = fixture.get("pose").clone();
        ByteBuffer.wrap(badGps).order(ByteOrder.LITTLE_ENDIAN).putDouble(8, Double.NaN);
        ByteBuffer.wrap(badPose).order(ByteOrder.LITTLE_ENDIAN).putFloat(33, Float.POSITIVE_INFINITY);
        check(RecordingRedactor.redact(DriveLog.PRIMARY, badGps) == null, "malformed scrubbed GPS coordinate");
        check(RecordingRedactor.redact(DriveLog.PRIMARY, badPose) == null, "malformed retained pose velocity");

        byte[] noFix = fixture.get("gps").clone(), cleanNoFix = fixture.get("clean_gps").clone();
        noFix[40] = cleanNoFix[40] = 0;
        equal(cleanNoFix, RecordingRedactor.redact(DriveLog.PRIMARY, noFix), "GPS no-fix and accuracy survive");
    }

    static byte[] route(int count) {
        byte[] legacy = fixture.get("legacy_nav");
        // Fixture ends with three service-21 points followed by the three navigation status flags.
        int at = legacy.length - (1 + 16 + 2 * 8 + 3);
        ByteBuffer out = ByteBuffer.allocate(at + 1 + (count == 0 ? 0 : 16 + (count - 1) * 8) + 3)
                .order(ByteOrder.LITTLE_ENDIAN);
        out.put(legacy, 0, at).put((byte)count);
        if (count > 0) out.putDouble(36.42).putDouble(127.25);
        for (int i = 1; i < count; i++) out.putFloat(i * .001f).putFloat(-i * .002f);
        out.put(legacy, legacy.length - 3, 3);
        return out.array();
    }

    static byte[] paths(String paths) {
        byte[] legacy = fixture.get("legacy_man");
        byte[] text = paths.getBytes(StandardCharsets.UTF_8);
        // Empty naviPaths and desiredSource strings precede the pinned 18-byte vehicleNavi tail.
        int at = legacy.length - 22;
        ByteBuffer out = ByteBuffer.allocate(legacy.length + text.length).order(ByteOrder.LITTLE_ENDIAN);
        out.put(legacy, 0, at).putShort((short)text.length).put(text).put(legacy, at+2, legacy.length-at-2);
        return out.array();
    }

    static void count(byte[] raw, int source, int expected) {
        byte[] clean = RecordingRedactor.redact(source, raw);
        check(clean != null && clean[2] == 'R' && (clean[5] & 255) == expected, "record count " + expected);
        equal(clean, RecordingRedactor.redact(source, clean), "repeat count " + expected);
        CompactParser replay = new CompactParser();
        check(replay.acceptRecording(clean, 5000, source == DriveLog.NAV), "count replay");
        NavInfo n = clean[4] == 21 ? replay.navigation(5000) : replay.carrotMan(5000);
        check(n.routePointCount == expected && !n.position && !n.turnPoint && Float.isNaN(n.headingDeg)
                && n.road.isEmpty() && n.destinationName.isEmpty(), "count only " + expected);
        check(!new CompactParser().accept(clean, 5000), "export metadata ignored by live socket");
    }

    static void routeCounts() {
        for (int size : new int[]{0, 1, 2, 17, 64}) count(route(size), DriveLog.NAV, size >= 2 ? size : 0);
        check(RecordingRedactor.redact(DriveLog.NAV, route(65)) == null, "unknown oversized route");
        byte[] emptyGeometry = route(3);
        Arrays.fill(emptyGeometry, emptyGeometry.length - 35, emptyGeometry.length - 3, (byte)0);
        count(emptyGeometry, DriveLog.NAV, 0);
        byte[] duplicate = route(3);
        Arrays.fill(duplicate, duplicate.length - 19, duplicate.length - 3, (byte)0);
        count(duplicate, DriveLog.PRIMARY, 0);
        for (float bad : new float[]{Float.NaN, Float.POSITIVE_INFINITY, 210}) {
            byte[] malformed = route(3);
            ByteBuffer.wrap(malformed).order(ByteOrder.LITTLE_ENDIAN).putFloat(malformed.length - 7, bad);
            count(malformed, DriveLog.NAV, 0);
        }
        for (int back : new int[]{1, 2, 3, 53}) { // routePresent, offRoute, guidance, route-indicated
            byte[] inactive = route(3);
            inactive[inactive.length - back] = (byte)(back == 2 ? 1 : 0);
            count(inactive, DriveLog.NAV, 0);
        }
        for (String invalid : new String[]{"", "1,0,1", ";;", "PRIVATE-TEXT;PRIVATE-TURN",
                "1,0,1;2,3", "1,0,1;2,3,4;", "1,0,1;NaN,0,3", "1,0,1;1e309,0,2", "1-2,0,1;2,3,4",
                "1,0,1;1..2,3,4", "1,0,1;+.,3,4", "1,0,1;1e+,3,4"})
            count(paths(invalid), DriveLog.PRIMARY, 0);
        count(paths("-.25,+0.00,1.00;2.50e1,-1.40,25.02"), DriveLog.PRIMARY, 2);
        StringBuilder many = new StringBuilder();
        for (int i = 1; i <= 256; i++) {
            if (i > 1) many.append(';');
            many.append(i).append(",0,").append(i);
            if (i == 2 || i == 17 || i >= 255) count(paths(many.toString()), DriveLog.PRIMARY, Math.min(i, 255));
        }
        count(fixture.get("legacy_nav"), DriveLog.NAV, 0);
        count(fixture.get("legacy_man"), DriveLog.PRIMARY, 0);
        for (String name : new String[]{"clean_nav", "clean_man"}) {
            byte[] record = fixture.get(name);
            CompactParser replay = new CompactParser();
            for (int i = 0; i < record.length; i++) {
                byte[] cut = Arrays.copyOf(record, i);
                check(!replay.acceptRecording(cut, 0, false) && RecordingRedactor.redact(1, cut) == null,
                        name + " rejects truncated metadata " + i);
            }
            for (int field : new int[]{2, 3, 4, 5}) {
                byte[] bad = record.clone();
                bad[field] = (byte)(field == 5 ? 1 : '?');
                check(!replay.acceptRecording(bad, 0, false) && RecordingRedactor.redact(1, bad) == null,
                        name + " unknown metadata");
            }
            byte[] forged = fixture.get(name.substring(6)).clone();
            forged[2] = 'R'; forged[5] = 2;
            check(!replay.acceptRecording(forged, 0, false) && RecordingRedactor.redact(1, forged) == null,
                    "metadata combined with raw geometry/text rejected");
        }
        byte[] over = fixture.get("clean_nav").clone(); over[5] = 65;
        check(!new CompactParser().acceptRecording(over, 0, true) && RecordingRedactor.redact(2, over) == null,
                "diagnostic count obeys pinned route limit");
    }

    static void csv(File dir) throws Exception {
        File raw = new File(dir, "raw-navigation.tmr"), clean = new File(dir, "export-navigation.tmr");
        try (DriveLog.Writer writer = new DriveLog.Writer(new FileOutputStream(raw), "2.11.1", 10000, 50)) {
            writer.write(0, DriveLog.PRIMARY, batch(fixture.get("model"), fixture.get("man"),
                    fixture.get("selfdrive"), gpsWithShortSiblings(), fixture.get("plan"), fixture.get("pose")));
            writer.write(0, DriveLog.TUNNEL_SIGNAL, new byte[]{1,0,0,0,0});
            writer.write(100, DriveLog.NAV, fixture.get("nav"));
            writer.write(100, 10, deviceSample());
            writer.write(100, DriveLog.TUNNEL_SIGNAL, new byte[]{2,87,0,0,0});
            writer.write(200, DriveLog.NAV_RESET, new byte[0]);
            writer.write(300, DriveLog.PRIMARY_RESET, new byte[0]);
        }
        try (OutputStream out = new FileOutputStream(clean)) {
            check(DriveLogPrivacy.write(raw, out) == 8, "TMR/count export omits only the eight short leaves");
        }
        ByteArrayOutputStream second = new ByteArrayOutputStream();
        check(DriveLogPrivacy.write(clean, second) == 0, "repeat TMR export");
        equal(Files.readAllBytes(clean.toPath()), second.toByteArray(), "idempotent counted segment");
        for (File file : new File[]{raw, clean}) {
            ByteArrayOutputStream csv = new ByteArrayOutputStream();
            try (PrintStream out = new PrintStream(csv, true, "UTF-8")) { ReplayCsv.write(file, out); }
            String[] rows = csv.toString("UTF-8").trim().split("\\r?\\n");
            List<String> columns = Arrays.asList(rows[0].split(","));
            int index = columns.indexOf("route_points");
            int[] expected = {2, 3, 2, 0};
            check(index >= 0 && rows.length == 5, "CSV route_points");
            for (int i = 0; i < expected.length; i++)
                check(Integer.parseInt(rows[i+1].split(",", -1)[index]) == expected[i], "CSV count/reset " + i);
            int state = columns.indexOf("tunnel_loss_state"), loss = columns.indexOf("tunnel_loss_ms");
            check(state >= 0 && loss >= 0, "CSV tunnel measurement columns");
            check("checkpoint".equals(rows[1].split(",", -1)[state]) && "0".equals(rows[1].split(",", -1)[loss]),
                    "raw/exported zero is measured");
            check("complete".equals(rows[2].split(",", -1)[state]) && "87".equals(rows[2].split(",", -1)[loss]),
                    "raw/exported duration matches");
            check(rows[3].split(",", -1)[state].isEmpty() && rows[3].split(",", -1)[loss].isEmpty(),
                    "events do not repeat on unrelated rows");
            int full = columns.indexOf("fullscreenWidthPixels"), heap = columns.indexOf("maxMemory");
            int tile = columns.indexOf("vehicleBitmapBytes");
            check(full >= 0 && heap >= 0 && tile >= 0, "resource columns in replay CSV");
            String[] withMetrics = rows[2].split(",", -1);
            check("1000".equals(withMetrics[full]) && "67108864".equals(withMetrics[heap])
                    && "1024".equals(withMetrics[tile]), "raw and location-free resource sample");
            check(rows[3].split(",", -1)[heap].isEmpty(), "unrelated row does not repeat sample");
            String[] first = rows[1].split(",", -1);
            for (String[] pair : new String[][]{{"selfdrive_enabled", "1"}, {"selfdrive_alert_status", "1"},
                    {"gps_has_fix", "1"}, {"gps_horizontal_accuracy_m", "3.25"}, {"plan_accel_mps2", "-0.75"},
                    {"plan_source", "2"}, {"live_pose_received", "1"}}) {
                check(columns.contains(pair[0]) && first[columns.indexOf(pair[0])].equals(pair[1]),
                        "raw/exported CSV " + pair[0]);
            }
        }
    }

    static byte[] grt() throws Exception {
        String status = "{\"bridgeVersion\":\"1.3.7\",\"timestampMs\":1700000001000,"
                + "\"discoveredCarrotIp\":\"192.168.42.77\",\"targets\":\"[192.168.42.77]\","
                + "\"routePoints\":17,\"routeStatus\":\"Private road\",\"commaAlive\":true,\"commaTxEnabled\":true,"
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
            check(object.getInt("routePoints") == 17, "separate GRT route synchronization count");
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

    // Wire-format fixture is independent of the app encoder. Version 1 + 18 little-endian i64s.
    static byte[] deviceSample() {
        ByteBuffer b = ByteBuffer.allocate(145).order(ByteOrder.LITTLE_ENDIAN);
        b.put((byte)1);
        for (long value : new long[]{1024,600,160,1000,568,420,580,67108864,8388608,1048576,
                4096000,3000000,1096000,42,256,512,1024,2048}) b.putLong(value);
        return b.array();
    }

    static void performance() {
        byte[] device = deviceSample();
        equal(device, RecordingRedactor.redact(10, device), "safe device sample survives redaction");
        check(RecordingRedactor.redact(10, Arrays.copyOf(device,144)) == null, "short device sample");
        check(RecordingRedactor.redact(10, concat(device, new byte[]{'X'})) == null, "unrecognized data appended");
        byte[] unsupported = device.clone(); unsupported[0] = 2;
        check(RecordingRedactor.redact(10, unsupported) == null, "unknown layout omitted");
        byte[] impossible = device.clone();
        ByteBuffer.wrap(impossible).order(ByteOrder.LITTLE_ENDIAN).putLong(1, Long.MAX_VALUE);
        check(RecordingRedactor.redact(10, impossible) == null, "out-of-range display omitted");

        ByteBuffer buf = ByteBuffer.allocate(88).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(1).putInt(100).putInt(99).putInt(60000);
        for (int i = 0; i < 6; i++) buf.putInt(200).putInt(400).putInt(600);
        byte[] good = buf.array();
        equal(good, RecordingRedactor.redact(3, good), "timing telemetry");
        for (int source : new int[]{11,12}) {
            equal(good, RecordingRedactor.redact(source, good), "safe timing survives for view " + source);
            check(RecordingRedactor.redact(source, concat(good, new byte[]{1})) == null, "timing tail");
        }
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
        byte[] interrupted = {3, 4, 3, 2, 1};
        equal(interrupted, RecordingRedactor.redact(DriveLog.TUNNEL_SIGNAL, interrupted), "duration-only tunnel status");
        for (byte[] bad : new byte[][]{new byte[4], new byte[5], new byte[]{4,0,0,0,0},
                concat(interrupted, "PRIVATE".getBytes(StandardCharsets.UTF_8))}) {
            check(RecordingRedactor.redact(DriveLog.TUNNEL_SIGNAL, bad) == null, "reject unknown status or trailing data");
        }
    }

    static void segment(File dir, byte[] grt) throws Exception {
        File source = new File(dir,"original.tmr");
        try (DriveLog.Writer writer = new DriveLog.Writer(new FileOutputStream(source), "PRIVATE-HEADER", 10000, 50)) {
            writer.write(0,1,fixture.get("car"));
            writer.write(1,2,fixture.get("nav"));
            writer.write(2,6,grt);
            writer.write(3,1,new byte[]{'n','o'});
            writer.write(4,4,new byte[0]);
            byte[] futureGps = concat(fixture.get("gps"), "PRIVATE_SUFFIX".getBytes(StandardCharsets.UTF_8));
            writer.write(15, DriveLog.PRIMARY, batch(fixture.get("selfdrive"), batch(fixture.get("gps"), futureGps),
                    fixture.get("plan"), fixture.get("pose")));
        }
        byte[] original = Files.readAllBytes(source.toPath());
        final boolean[] closed = {false};
        ByteArrayOutputStream safe = new ByteArrayOutputStream() {
            @Override public void close() { closed[0] = true; }
        };
        check(DriveLogPrivacy.write(source,safe) == 2 && !closed[0], "stream ownership and omissions");
        check(!new String(safe.toByteArray(),StandardCharsets.ISO_8859_1).contains("PRIVATE"), "source isolation");
        equal(original,Files.readAllBytes(source.toPath()),"preserved original");
        try (DriveLog.Reader r = new DriveLog.Reader(new ByteArrayInputStream(safe.toByteArray()))) {
            check(!r.appVersion.equals("PRIVATE-HEADER") && r.wallStartMs == 10000 && r.monotonicStartMs == 50,
                    "safe header and replay clocks");
            equal(fixture.get("car"),r.next().payload,"container car");
            DriveLog.Record nav = r.next(); check(nav.source == 2 && nav.deltaMs == 1, "nav timing");
            equal(fixture.get("clean_nav"),nav.payload,"container nav");
            check(r.next().source == 6 && r.next().source == 4, "GRT and reset");
            DriveLog.Record survey = r.next();
            check(survey.source == DriveLog.PRIMARY && survey.deltaMs == 15, "survey status timing");
            equal(batch(fixture.get("clean_selfdrive"), fixture.get("clean_gps"), fixture.get("plan"),
                    fixture.get("clean_pose")), survey.payload, "known nested survey frames flattened and scrubbed");
            check(r.next() == null, "closure");
        }
        File exported = new File(dir, "export-survey.tmr");
        Files.write(exported.toPath(), safe.toByteArray());
        ByteArrayOutputStream repeated = new ByteArrayOutputStream();
        check(DriveLogPrivacy.write(exported, repeated) == 0, "re-export survey segment");
        equal(safe.toByteArray(), repeated.toByteArray(), "idempotent survey segment");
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
        compact(); survey(); routeCounts(); performance(); byte[] grt = grt(); segment(new File(args[1]),grt);
        csv(new File(args[1]));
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
        System.out.println("Privacy: pinned binary fixtures, route counts, resets and CSV, GRT, rejected forms and segment copy passed");
    }
}
