package kr.carrot.tmwidget;

import java.nio.file.Files;
import java.nio.file.Paths;

public final class BlindSpotCueTest {
    private static void check(boolean condition, String what) {
        if (!condition) throw new AssertionError(what);
    }

    private static void sideColors() {
        int left = RoadFrame.BLIND_LEFT, right = RoadFrame.BLIND_RIGHT;
        int blinkLeft = RoadFrame.BLINK_LEFT, blinkRight = RoadFrame.BLINK_RIGHT;
        int normal = BlindSpotCue.floorColor(left, true);
        int strong = BlindSpotCue.floorColor(left | blinkLeft, true);
        int red = (normal >> 16) & 255;
        check(red > ((normal >> 8) & 255) && red > (normal & 255), "red flank");
        check((normal >>> 24) > 0 && (strong >>> 24) > (normal >>> 24)
                && (strong >>> 24) < 255, "same-side indicator increases translucent tint");
        check(BlindSpotCue.floorColor(left, false) == 0, "left warning leaves right clear");
        check(BlindSpotCue.floorColor(right, true) == 0, "right warning leaves left clear");
        check(BlindSpotCue.floorColor(right, false) == normal, "right warning on its own");
        check(BlindSpotCue.floorColor(right | blinkLeft, false) == normal, "opposite blinker");
        check(BlindSpotCue.floorColor(blinkLeft | blinkRight, true) == 0, "hazards alone");
        check(BlindSpotCue.floorColor(left | right | blinkRight, true) == normal
                && BlindSpotCue.floorColor(left | right | blinkRight, false) == strong,
                "simultaneous warnings with one signaling side");
    }

    private static void radarPositions() {
        RoadFrame f = new RoadFrame();
        f.carSignals = RoadFrame.BLIND_LEFT | RoadFrame.BLIND_RIGHT | RoadFrame.BLINK_LEFT;
        int normal = BlindSpotCue.floorColor(f.carSignals, false);
        int strong = BlindSpotCue.floorColor(f.carSignals, true);
        check(BlindSpotCue.vehicleColor(f, -4f, 3.55f) == strong, "left radar alongside");
        check(BlindSpotCue.vehicleColor(f, 4f, -3.55f) == normal, "right radar ahead");
        check(BlindSpotCue.vehicleColor(f, 4f, .35f) == 0, "center lane");
        check(BlindSpotCue.vehicleColor(f, 4f, 7f) == 0, "two lanes over");
        check(BlindSpotCue.vehicleColor(f, 40f, 3.55f) == 0, "distant forward traffic");
        check(BlindSpotCue.vehicleColor(f, -25f, -3.55f) == 0, "distant rear traffic");
        check(BlindSpotCue.vehicleColor(f, Float.NaN, 3.55f) == 0, "invalid range");
        check(BlindSpotCue.vehicleColor(f, 0f, Float.NaN) == 0, "invalid lateral position");

        f.carSignals = RoadFrame.BLIND_LEFT;
        check(BlindSpotCue.vehicleColor(f, -1f, -3.55f) == 0, "unwarned right vehicle");
        // At 10 m the path has curved 2 m to the right. Y alone would place these cars
        // in the center, right and left lanes respectively.
        f.pathX = new float[] {0f, 5f, 10f, 15f};
        f.pathY = new float[] {0f, -.5f, -2f, -4.5f};
        check(BlindSpotCue.vehicleColor(f, 10f, 1.4f) == normal, "left of curved path");
        check(BlindSpotCue.vehicleColor(f, 10f, -2f) == 0, "center of curved path");
        check(BlindSpotCue.vehicleColor(f, 10f, 4.1f) == 0, "beyond adjacent lane on curve");
    }

    private static byte[] hex(String text) {
        byte[] bytes = new byte[text.length()/2];
        for (int i = 0; i < bytes.length; i++)
            bytes[i] = (byte) Integer.parseInt(text.substring(2*i, 2*i+2), 16);
        return bytes;
    }

    private static void expiresWithCarState() throws Exception {
        CompactParser parser = new CompactParser();
        // Keep model geometry available while the independent carState record expires.
        byte[] model = hex("43565331090001000100000001000000020098008004020000000000020000000000");
        parser.accept(model, 1000);
        for (String row : Files.readAllLines(Paths.get("car-state-tests/encoder-fixtures.txt"))) {
            if (row.startsWith("all ")) parser.accept(hex(row.substring(4)), 1000);
        }
        RoadFrame active = parser.snapshot(1999);
        check(active != null && (BlindSpotCue.floorColor(active.carSignals, true) >>> 24) > 0
                && BlindSpotCue.vehicleColor(active, -3f, -3.55f) != 0, "fresh warning at 999 ms");
        RoadFrame stale = parser.snapshot(2000);
        check(stale != null && BlindSpotCue.floorColor(stale.carSignals, true) == 0
                && BlindSpotCue.floorColor(stale.carSignals, false) == 0
                && BlindSpotCue.vehicleColor(stale, -3f, -3.55f) == 0, "expired warning at 1000 ms");
    }

    public static void main(String[] args) throws Exception {
        expiresWithCarState();
        sideColors();
        radarPositions();
        System.out.println("PASS blind-spot sides, turn signals, radar geometry and cleared warnings");
    }
}
