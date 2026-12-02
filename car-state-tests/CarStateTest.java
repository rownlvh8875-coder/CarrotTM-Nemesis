package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;

public final class CarStateTest {
    private static byte[] hex(String text) {
        byte[] out = new byte[text.length()/2];
        for (int i = 0; i < out.length; i++)
            out[i] = (byte) Integer.parseInt(text.substring(i*2, i*2+2), 16);
        return out;
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static int expected(String name) {
        switch (name) {
            case "off": return 0;
            case "brakeLights": return RoadFrame.BRAKE_LIGHTS;
            case "leftBlindspot": return RoadFrame.BLIND_LEFT;
            case "rightBlindspot": return RoadFrame.BLIND_RIGHT;
            case "leftBlinker": return RoadFrame.BLINK_LEFT;
            case "rightBlinker": return RoadFrame.BLINK_RIGHT;
            case "all": return RoadFrame.BRAKE_LIGHTS | RoadFrame.BLINK_LEFT | RoadFrame.BLINK_RIGHT
                    | RoadFrame.BLIND_LEFT | RoadFrame.BLIND_RIGHT;
            default: throw new AssertionError(name);
        }
    }

    private static byte[] batch(byte[] model, byte[] car) {
        ByteBuffer b = ByteBuffer.allocate(14 + model.length + car.length).order(ByteOrder.LITTLE_ENDIAN);
        b.put(new byte[]{'C','V','B','1'}).putShort((short)2).putInt(model.length).put(model);
        return b.putInt(car.length).put(car).array();
    }

    public static void main(String[] args) throws Exception {
        CompactParser parser = new CompactParser();
        // A model observation with two path points, so snapshot can publish display frames.
        byte[] model = hex("43565331090001000100000001000000020098008004020000000000020000000000");
        MotionFilter motion = new MotionFilter();
        check(parser.carSignalStatus(1) == CompactParser.SIGNALS_WAITING, "no record");
        long now = 2000;
        byte[] all = null;
        for (String row : Files.readAllLines(Paths.get("car-state-tests/encoder-fixtures.txt"))) {
            String[] pair = row.split(" ");
            byte[] car = hex(pair[1]);
            int mask = expected(pair[0]);
            check(parser.accept(batch(model, car), now), "CVB1 " + pair[0]);
            check(parser.carSignalStatus(now) == mask, "diagnostics " + pair[0]);
            RoadFrame frame = parser.snapshot(now);
            check(frame != null && frame.carSignals == mask, "snapshot " + pair[0]);
            check(new RoadFrame(frame).carSignals == mask, "copy");
            check(motion.update(frame, now).carSignals == mask, "motion identity " + pair[0]);
            if ("all".equals(pair[0])) all = car;
            now += 10;
        }
        check(all != null, "all signals fixture");
        parser.accept(all, now);
        check(parser.carSignalStatus(now+999) == expected("all"), "999ms");
        check(parser.snapshot(now+1000).carSignals == 0, "expiry at 1s");
        check(parser.carSignalStatus(now+1000) == CompactParser.SIGNALS_STALE, "stale diagnostic");
        for (int length : new int[]{20, 49, 74, 76, 102}) {
            parser.accept(all, now);
            byte[] mismatch = Arrays.copyOf(all, length);
            check(parser.accept(mismatch, now), "recognize legacy prefix");
            RoadFrame frame = parser.snapshot(now);
            check(frame.carSignals == 0 && parser.carSignalStatus(now) == CompactParser.SIGNALS_UNSUPPORTED,
                    "reject extension length " + length);
            check(frame.speedKph == 51 && frame.decelLevel == 2, "keep speed and acceleration");
        }
        for (int index : new int[]{31, 32, 33, 39, 40}) {
            byte[] invalid = all.clone();
            invalid[8 + index] = (byte) 255;
            parser.accept(invalid, now);
            check(parser.carSignalStatus(now) == CompactParser.SIGNALS_UNSUPPORTED, "invalid bool " + index);
        }
        parser.clear();
        check(parser.carSignalStatus(now) == CompactParser.SIGNALS_WAITING, "disconnect");
        check(parser.accept(all, now) && parser.snapshot(now) == null
                && parser.carSignalStatus(now) == expected("all"), "carState before modelV2");
        check((SimFrames.at(8).carSignals & RoadFrame.BLINK_RIGHT) != 0, "right indicator in demo");
        check((SimFrames.at(20).carSignals & RoadFrame.BLINK_LEFT) != 0, "left indicator in demo");
        check((SimFrames.at(29).carSignals & RoadFrame.BRAKE_LIGHTS) != 0, "braking in demo");
        RoadFrame flank = SimFrames.at(9.5);
        check((flank.carSignals & RoadFrame.BLIND_RIGHT) != 0
                && (flank.carSignals & RoadFrame.BLINK_RIGHT) != 0 && flank.others.length == 6
                && flank.others[2] < 12 && flank.others[3] < 0 && flank.others[5] < flank.others[3],
                "right radar car, side warning and indicator in demo");
        check((SimFrames.at(29).carSignals & RoadFrame.BLIND_LEFT) != 0, "left warning during demo stop");
        System.out.println("PASS carState encoder fixtures, legacy fallback, cache, expiry and reconnect");
    }
}
