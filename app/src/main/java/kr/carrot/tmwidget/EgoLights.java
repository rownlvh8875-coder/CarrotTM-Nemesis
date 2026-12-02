package kr.carrot.tmwidget;

/** The ego lamp phase is driven by elapsed display time, independent of packet rate. */
final class EgoLights {
    private static final int TURN = RoadFrame.BLINK_LEFT | RoadFrame.BLINK_RIGHT;
    private static final long HALF_PERIOD_MS = 333;
    // The TMV1 converters bake these lamp materials without directional shading.
    private static final int TAIL = 0xffb91c27, HEAD = 0xffeef3fa, INDICATOR = 0xffda7f39;
    private static final int LIT_AMBER = 0xffffb321, LIT_RED = 0xffff3339;
    private int signals, drawn;
    private long started;

    int sample(int next, long now) {
        int turn = next & TURN;
        if (turn != 0 && (signals & turn) == 0) started = now;
        signals = next;
        drawn = litAt(now);
        return drawn;
    }

    boolean needsRedraw(long now) {
        return drawn != litAt(now);
    }

    private int litAt(long now) {
        int brake = signals & RoadFrame.BRAKE_LIGHTS;
        return ((now - started) / HALF_PERIOD_MS & 1) == 0 ? brake | (signals & TURN) : brake;
    }

    /** Called once per mesh. +Y is vehicle left. TMV1 stores face colours, not material names. */
    static byte[] classify(float[] xyz, int[] indices, int[] colors) {
        boolean hasIndicator = false;
        for (int color : colors) {
            if (color == INDICATOR) { hasIndicator = true; break; }
        }
        byte[] faces = new byte[colors.length];
        for (int i = 0; i < colors.length; i++) {
            int color = colors[i];
            if (color == TAIL) faces[i] = RoadFrame.BRAKE_LIGHTS;
            if (color != INDICATOR && (hasIndicator || (color != HEAD && color != TAIL))) continue;
            int a = 3 * indices[3*i], b = 3 * indices[3*i+1], c = 3 * indices[3*i+2];
            // Both facelift LODs use white upper DRLs and red outer lamp clusters for signalling.
            // Keep the lower projectors, the cross-car bar and the high stop lamp in their own colours.
            if (color == HEAD && (xyz[a] <= 0 || xyz[b] <= 0 || xyz[c] <= 0
                    || Math.min(xyz[a+2], Math.min(xyz[b+2], xyz[c+2])) < .96f)) continue;
            float inner = color == INDICATOR ? 0f : .45f;
            float ay = xyz[a+1], by = xyz[b+1], cy = xyz[c+1];
            if (ay > inner && by > inner && cy > inner) faces[i] |= RoadFrame.BLINK_LEFT;
            if (ay < -inner && by < -inner && cy < -inner) faces[i] |= RoadFrame.BLINK_RIGHT;
        }
        return faces;
    }

    static int color(int base, int face, int lit) {
        int active = face & lit;
        if ((active & TURN) != 0) return LIT_AMBER;
        return (active & RoadFrame.BRAKE_LIGHTS) != 0 ? LIT_RED : base;
    }
}
