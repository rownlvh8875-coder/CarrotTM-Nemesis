package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Other radar vehicles. RADAR_* frames were produced by CarrotPilot's own
 * realtime/compact_state.encode_carrot_state_frame("radarState", ...); MODEL is the frame
 * live-tests/test-live.py builds, so the parser can publish a snapshot.
 */
public final class RadarTargetsTest {
    private static final String RADAR_FULL =
        "435653310d0003000000f041cdcc4c3e000080bf000000000000204100000000cdcc4c3e9a99993e000020410000000000010000c03f6666663f0105000000000000000000803f0000000000000000000080bf000000000000204100000000000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000803f0000c841666666c0000080bf000000000000204100000000666666c09a99993e000020410000000000010000c03f6666663f0109000000000000000000803f000040419a995940000080bf0000000000002041000000009a9959409a99993e000020410000000000010000c03f6666663f0107000000000000000000803f039a9941419a995940000080bf0000000000002041000000009a9959409a99993e000020410000000000010000c03f6666663f0107000000000000000000803f0000204200006040000080bf000000000000204100000000000060409a99993e000020410000000000010000c03f6666663f010b000000000000000000803f0000704100005841000080bf000000000000204100000000000058419a99993e000020410000000000010000c03f6666663f0115000000000000000000803f020000f041cdcc4c3e000080bf000000000000204100000000cdcc4c3e9a99993e000020410000000000010000c03f6666663f0105000000000000000000803f9a99f14100000000000080bf0000000000002041000000000000000000000000000020410000000000010000c03f6666663f01ffffffff000000000000803f050000c841666666c0000080bf000000000000204100000000666666c09a99993e000020410000000000010000c03f6666663f0109000000000000000000803f0000a0c0000060c0000080bf000000000000204100000000000060c09a99993e000020410000000000010000c03f6666663f010d000000000000000000803f00007042000060c0000080bf000000000000204100000000000060c09a99993e000020410000000000010000c03f6666663f0113000000000000000000803f00000243000060c0000080bf000000000000204100000000000060c09a99993e000020410000000000010000c03f6666663f0117000000000000000000803f00002041000060c0000080bf000000000000204100000000000060c09a99993e000020410000000000000000c03f6666663f0119000000000000000000803f010000a0413333e340000080bf0000000000002041000000003333e3409a99993e000020410000000000010000c03f6666663f010f000000000000000000803f0001000090416666e63f000080bf0000000000002041000000006666e63f9a99993e000020410000000000010000c03f6666663f0111000000000000000000803f";
    private static final String RADAR_LEAD_ONLY =
        "435653310d0003000000f041cdcc4c3e000080bf000000000000204100000000cdcc4c3e9a99993e000020410000000000010000c03f6666663f0105000000000000000000803f0000000000000000000080bf000000000000204100000000000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000803f0000000000000000000080bf000000000000204100000000000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000803f0000000000000000000080bf000000000000204100000000000000009a99993e000020410000000000000000c03f6666663f00ffffffff000000000000803f000000000000";
    private static final String MODEL =
        "43565331090001000100000001000000020098008004020000000000020000000000010078050202009800800402002af92af90200000000000200980080040200d606d60602000000000002006666663f6666663f000000019a99593f0100500c01000000403f010000002041";

    // modelV2 from compact_state.py at dee6cc5: 0..30 m, road edges ±5.5 m, camera Y right-positive.
    private static final String ROADSIDE_MODEL =
        "435653310900160016000000160000000400980080046808500c04000000000000000000040000000000000000000000"
        + "040400980080046808500c040078ec78ec78ec78ec040000000000000000000400980080046808500c0400f8f8f8f8f8"
        + "f8f8f8040000000000000000000400980080046808500c04000807080708070807040000000000000000000400980080"
        + "046808500c04008813881388138813040000000000000000000400ae47613f48e17a3f48e17a3fae47613f0204009800"
        + "80046808500c040084ea84ea84ea84ea040000000000000000000400980080046808500c04007c157c157c157c150400"
        + "000000000000000002000000803e0000803e000000000000000000000000000000";

    private static int failures;
    private static final RadarTargets.LeadInfo lead = new RadarTargets.LeadInfo();

    private static RadarTargets.Target target(float y, float dPath, float vLead, float vRel, float prob) {
        RadarTargets.Target t = new RadarTargets.Target();
        t.x = 30; t.y = y; t.dPath = dPath; t.vLead = vLead; t.relativeSpeed = vRel; t.modelProb = prob; t.status = true;
        return t;
    }

    private static void roadsideStill() {
        check("guardrail/pole beside us while driving is dropped", RadarTargets.roadsideStill(target(4, 4, .2f, -22, 0)));
        check("moving neighbour stays a car", !RadarTargets.roadsideStill(target(3.5f, 3.5f, 20, -2, 0)));
        check("stopped queue beside us while we are stopped stays", !RadarTargets.roadsideStill(target(3.5f, 3.5f, 0, 0, 0)));
        check("stopped car in our lane stays", !RadarTargets.roadsideStill(target(.3f, .3f, 0, -15, 0)));
        check("stopped car in our lane on a curve stays", !RadarTargets.roadsideStill(target(5, .4f, 0, -15, 0)));
        check("vision-confirmed stopped car beside us stays", !RadarTargets.roadsideStill(target(3.5f, 3.5f, 0, -15, .8f)));
        check("older layout without speed stays", !RadarTargets.roadsideStill(target(4, 4, Float.NaN, -22, 0)));
    }

    public static void main(String[] args) {
        roadsideStill();
        selectsAndOrders();
        leadOnlyRecord();
        rejectsOtherLayouts();
        parserPublishesOthers();
        CompactParser parser = new CompactParser();
        check("modelV2 + radarState on wire", parser.accept(batch(hex(ROADSIDE_MODEL), hex(RADAR_FULL)), 300));
        RoadFrame road = parser.snapshot(300);
        check("fused roadside return", road != null && road.others.length == 12
                && RoadsideTarget.outside(road, road.others[6], road.others[7]));
        check("adjacent radar stays a car", road != null && road.others.length == 12
                && !RoadsideTarget.outside(road, road.others[2], road.others[3]));
        simulationShowsOthers();
        if (failures > 0) throw new AssertionError(failures + " radar target checks failed");
        System.out.println("PASS radar side vehicles: layout check, lead/twin/track dedup, range, cap, freshness, parser and simulation");
    }

    private static void selectsAndOrders() {
        float[] o = RadarTargets.others(body(RADAR_FULL), 30f, .2f, lead);
        // Unique: tracks 13, 7, 17, 15, 9, 11, 19; capped at six, nearest first.
        float[] expected = {-5f, -3.5f, 12f, 3.4f, 18f, 1.8f, 20f, 7.1f, 25f, -3.6f, 40f, 3.5f};
        check("count", o.length == expected.length);
        for (int i = 0; i < Math.min(o.length, expected.length); i++) {
            check("value " + i, Math.abs(o[i] - expected[i]) < 1e-4f);
        }
        for (int i = 0; i + 1 < o.length; i += 2) {
            check("lead excluded " + i, !(Math.abs(o[i] - 30f) < 2.5f && Math.abs(o[i + 1] - .2f) < 1f));
            check("range " + i, o[i] <= 120f && Math.abs(o[i + 1]) <= 12f);
        }
        // Without a displayed lead the track-ID rule still drops leadOne's own entries.
        float[] noLead = RadarTargets.others(body(RADAR_FULL), Float.NaN, Float.NaN, lead);
        check("lead track id excluded", noLead.length == 12 && noLead[0] == -5f);
        // The synthetic on-path SCC copy (yRel, dPath, vLat all zero) must not appear on its own.
        check("synthetic copy skipped", java.util.Arrays.equals(noLead, expected));
    }

    private static void leadOnlyRecord() {
        check("lead only", RadarTargets.others(body(RADAR_LEAD_ONLY), 30f, .2f, lead) == RadarTargets.NONE);
    }

    private static void rejectsOtherLayouts() {
        byte[] whole = hex(RADAR_FULL);
        byte[] shorter = new byte[whole.length - 1];
        System.arraycopy(whole, 0, shorter, 0, shorter.length);
        check("truncated", RadarTargets.others(slice(shorter), 30f, .2f, lead) == RadarTargets.NONE);
        byte[] longer = new byte[whole.length + 1];
        System.arraycopy(whole, 0, longer, 0, whole.length);
        check("trailing byte", RadarTargets.others(slice(longer), 30f, .2f, lead) == RadarTargets.NONE);
        // A lead struct without the newer jLead/score tail (55 bytes) must not be misread.
        byte[] old = new byte[8 + 4 * 55 + 6];
        System.arraycopy(whole, 0, old, 0, 8);
        check("older struct", RadarTargets.others(slice(old), 30f, .2f, lead) == RadarTargets.NONE);
        ByteBuffer positioned = body(RADAR_FULL);
        int before = positioned.position();
        RadarTargets.others(positioned, 30f, .2f, lead);
        check("position preserved", positioned.position() == before);
    }

    private static void parserPublishesOthers() {
        CompactParser parser = new CompactParser();
        check("accepts", parser.accept(batch(hex(MODEL), hex(RADAR_FULL)), 1000));
        RoadFrame f = parser.snapshot(1000);
        check("snapshot", f != null);
        if (f == null) return;
        check("lead kept", f.leadSource == RoadFrame.RADAR && f.leadX == 30f);
        check("others published", f.others.length == 12 && f.others[0] == -5f);
        RoadFrame again = parser.snapshot(1100);
        check("unchanged snapshot reused", again == f);
        // Fresh model, radar older than one second: the side vehicles must disappear.
        parser.accept(batch(hex(MODEL)), 2000);
        RoadFrame stale = parser.snapshot(2100);
        check("stale radar hides others", stale != null && stale.others.length == 0);
        check("new model observation is current", f.freshVision);
        parser.accept(batch(hex(MODEL)), 2250);
        RoadFrame frozen = parser.snapshot(2250);
        check("repeated frame ID expires vision geometry", frozen != null && !frozen.freshVision);
        CompactParser leadOnly = new CompactParser();
        leadOnly.accept(batch(hex(MODEL), hex(RADAR_LEAD_ONLY)), 1000);
        RoadFrame single = leadOnly.snapshot(1000);
        check("lead only frame", single != null && single.others.length == 0 && single.leadX == 30f);
    }

    private static void simulationShowsOthers() {
        RoadFrame early = SimFrames.at(2);
        check("sim overtaken car", early.others.length == 4);
        RoadFrame gap = SimFrames.at(18);
        check("sim gap", gap.others.length == 0);
        RoadFrame queue = SimFrames.at(30);
        check("sim queue", queue.others.length == 4 && queue.others[1] > 0 && queue.others[3] < 0);
        check("copy keeps others", new RoadFrame(queue).others == queue.others);
    }

    private static byte[] batch(byte[]... frames) {
        int size = 6;
        for (byte[] f : frames) size += 4 + f.length;
        ByteBuffer b = ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN);
        b.put(new byte[] {'C', 'V', 'B', '1'}).putShort((short) frames.length);
        for (byte[] f : frames) b.putInt(f.length).put(f);
        return b.array();
    }

    private static ByteBuffer body(String frame) { return slice(hex(frame)); }

    private static ByteBuffer slice(byte[] bytes) {
        return ByteBuffer.wrap(bytes, 8, bytes.length - 8).slice().order(ByteOrder.LITTLE_ENDIAN);
    }

    private static byte[] hex(String text) {
        byte[] out = new byte[text.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(text.substring(2 * i, 2 * i + 2), 16);
        return out;
    }

    private static void check(String name, boolean ok) {
        if (ok) return;
        failures++;
        System.out.println("FAIL " + name);
    }
}
