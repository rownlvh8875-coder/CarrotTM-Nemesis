package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/** Fixtures from dee6cc5 compact_state.py encode_carrot_state_frame for modelV2/radarState. */
public final class LeadCueTest {
    private static final Map<String, byte[]> fixtures = new HashMap<>();

    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    private static void thresholds() {
        check(RoadFrame.approachCue(5f,-3f) == 0, "strict closing speed");
        check(RoadFrame.approachCue(20f,-5f) == 0, "four seconds");
        check(RoadFrame.approachCue(19.99f,-5f) == RoadFrame.LEAD_YELLOW, "under four seconds");
        check(RoadFrame.approachCue(10f,-5f) == RoadFrame.LEAD_YELLOW, "two seconds");
        check(RoadFrame.approachCue(9.99f,-5f) == RoadFrame.LEAD_RED, "under two seconds");
        for (float v : new float[]{0, 4, -101, Float.NaN, Float.NEGATIVE_INFINITY})
            check(RoadFrame.approachCue(4f,v) == 0, "invalid or receding velocity");
        check(RoadFrame.approachCue(0,-4) == 0, "zero range");
    }

    private static void parser() {
        CompactParser parser = new CompactParser();
        MotionFilter motion = new MotionFilter();
        parser.accept(fixtures.get("model"), 1000);
        RoadFrame model = parser.snapshot(1000);
        check(model.leadSource == RoadFrame.MODEL && model.leadCue == 0, "model fallback is neutral");
        long now = 1000;
        for (String key : new String[]{"fcw","yellow","red","clear","absent"}) {
            now += 10;
            parser.accept(fixtures.get(key), now);
            RoadFrame f = motion.update(parser.snapshot(now), now);
            int want = "fcw".equals(key) ? RoadFrame.LEAD_FCW : "yellow".equals(key) ? RoadFrame.LEAD_YELLOW
                    : "red".equals(key) ? RoadFrame.LEAD_RED : 0;
            check(f.leadCue == want && new RoadFrame(f).leadCue == want, key);
        }
        parser.accept(fixtures.get("fcw"), 1100);
        RoadFrame warning = motion.update(parser.snapshot(1100),1100);
        check(warning.leadTrackId == 5, "sender track");
        parser.accept(fixtures.get("swap"), 1150);
        RoadFrame swap = motion.update(parser.snapshot(1150),1150);
        check(swap.leadTrackId == 10 && swap.leadX == 16.5f && swap.leadCue == RoadFrame.LEAD_YELLOW,
                "new track takes effect without blending through its predecessor");
        parser.accept(fixtures.get("fcw"), 1200);
        check(parser.snapshot(1799).leadCue == RoadFrame.LEAD_FCW && parser.snapshot(1800).leadCue == 0,
                "warning expires while position is still fresh");
        check(parser.snapshot(2200).leadSource == RoadFrame.MODEL && parser.snapshot(2200).leadCue == 0,
                "model after radar expiry");
        for (int length : new int[]{5, 7, 12, 50, 59, 71, fixtures.get("fcw").length-1, fixtures.get("fcw").length+1}) {
            parser.accept(fixtures.get("fcw"), 2210);
            parser.accept(Arrays.copyOf(fixtures.get("fcw"), length), 2211);
            check(parser.snapshot(2211).leadCue == 0, "legacy/invalid layout clears " + length);
        }
        parser.accept(fixtures.get("fcw"), 2220);
        byte[] invalid = fixtures.get("fcw").clone();
        invalid[8 + 40] = 2;
        parser.accept(invalid, 2221);
        check(parser.snapshot(2221).leadCue == 0, "invalid fcw flag");
        byte[] noClosing = fixtures.get("fcw").clone();
        ByteBuffer fields = ByteBuffer.wrap(noClosing).order(ByteOrder.LITTLE_ENDIAN);
        fields.putFloat(8 + 8, 3f);
        parser.accept(noClosing, 2222);
        check(parser.snapshot(2222).leadCue == RoadFrame.LEAD_FCW, "explicit FCW independent of vRel");
        fields.putFloat(8, Float.NaN);
        parser.accept(noClosing, 2223);
        check(parser.snapshot(2223).leadCue == 0, "invalid observed range releases FCW");
        parser.clear();
        check(parser.snapshot(2224) == null, "disconnect clears warning");
    }

    private static void flashAndGround() {
        LeadCollisionCue cue = new LeadCollisionCue();
        RoadFrame f = new RoadFrame();
        f.leadSource = RoadFrame.RADAR; f.leadX = 10; f.leadY = 2; f.leadCue = RoadFrame.LEAD_FCW;
        f.pathX = new float[]{0,5,10,15}; f.pathY = new float[]{0,.25f,1f,2f};
        check(cue.sample(f,1000) == RoadFrame.LEAD_FCW && !cue.needsRedraw(1249), "immediate FCW");
        check(cue.needsRedraw(1250) && cue.sample(f,1250) == 0, "off half on idle frame");
        check(cue.needsRedraw(1500) && cue.sample(f,1500) == RoadFrame.LEAD_FCW, "500 ms cycle");
        cue.ground(f);
        check(cue.count == 3 && cue.x[0] == 0 && cue.y[0] == 0 && cue.x[2] == 10 && cue.y[2] == 2,
                "ground joins ego and current lead, stopping at the measured range");
        check(Math.abs(cue.y[1]-.75f)<.001f, "observed curve with endpoint correction");
        f.pathX = new float[0]; cue.ground(f);
        check(cue.count == 2 && cue.y[1] == 2, "measured endpoints without model path");
        f.leadCue = RoadFrame.LEAD_YELLOW;
        check(cue.sample(f,1501) == RoadFrame.LEAD_YELLOW && !cue.needsRedraw(1800), "immediate FCW release");
        f.leadCue = RoadFrame.LEAD_FCW; f.leadX = 151;
        check(cue.sample(f,1502) == 0, "a fading previous glyph cannot inherit FCW");
        f.leadX = 10; f.leadSource = RoadFrame.MODEL;
        check(cue.sample(f,1503) == 0 && cue.sample(null,1504) == 0, "model and disconnect");
    }

    public static void main(String[] args) throws Exception {
        for (String line : Files.readAllLines(Paths.get("radar-tests/lead-cue-fixtures.txt"))) {
            String[] p = line.split(" ");
            byte[] data = new byte[p[1].length()/2];
            for (int i=0;i<data.length;i++) data[i]=(byte)Integer.parseInt(p[1].substring(2*i,2*i+2),16);
            fixtures.put(p[0],data);
        }
        thresholds(); parser(); flashAndGround();
        check(SimFrames.at(24).leadCue == RoadFrame.LEAD_YELLOW && SimFrames.at(25.5).leadCue == RoadFrame.LEAD_RED
                && SimFrames.at(26).leadCue == RoadFrame.LEAD_FCW && SimFrames.at(28).leadCue == 0,
                "simulated yellow, red, FCW and released");
        System.out.println("PASS radarState sender fixtures, strict TTC thresholds, FCW 500 ms, geometry, expiry and track replacement");
    }
}
