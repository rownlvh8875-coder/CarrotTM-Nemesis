package kr.carrot.tmwidget;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.FileInputStream;
import java.io.IOException;

public final class EgoLightsTest {
    private static final int BRAKE = RoadFrame.BRAKE_LIGHTS, LEFT = RoadFrame.BLINK_LEFT, RIGHT = RoadFrame.BLINK_RIGHT;
    private static final int AMBER = 0xffffb321, RED = 0xffff3339;

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static void phase() {
        EgoLights lamps = new EgoLights();
        long start = 9381;
        check(lamps.sample(LEFT, start) == LEFT, "immediate first pulse");
        check(!lamps.needsRedraw(start + 332) && lamps.needsRedraw(start + 333), "cached pose needs off edge");
        check(lamps.sample(LEFT | BRAKE, start + 333) == BRAKE, "brake during dark half");
        check(!lamps.needsRedraw(start + 665) && lamps.needsRedraw(start + 666), "cached pose needs on edge");
        check(lamps.sample(LEFT | RIGHT | BRAKE, start + 670) == (LEFT | RIGHT | BRAKE), "hazards synchronized");
        check(lamps.sample(LEFT | RIGHT | BRAKE, start + 1010) == BRAKE, "hazards keep phase across packets");
        check(lamps.sample(RIGHT, start + 1090) == 0, "remaining indicator keeps phase");
        check(lamps.sample(LEFT, start + 1100) == LEFT, "opposite direction starts lit");
        check(lamps.sample(0, start + 1101) == 0 && !lamps.needsRedraw(start + 5000), "clear after expiry");
        check(lamps.sample(RoadFrame.BLIND_LEFT | RoadFrame.BLIND_RIGHT, start + 6000) == 0, "unrelated signals");
    }

    private static void asset(String path, int brakeCount, int rearPerSide) throws IOException {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(path)))) {
            check(in.readInt() == 0x544d5631, path);
            int vertices = in.readUnsignedShort(), faces = in.readUnsignedShort();
            float[] xyz = new float[vertices * 3];
            int[] indices = new int[faces * 3], colors = new int[faces];
            for (int i = 0; i < xyz.length; i++) xyz[i] = in.readShort() * .001f;
            for (int i = 0; i < faces; i++) {
                for (int j = 0; j < 3; j++) indices[3*i+j] = in.readUnsignedShort();
                colors[i] = in.readInt();
            }
            byte[] groups = EgoLights.classify(xyz, indices, colors);
            int brakes = 0, bar = 0;
            int[] front = new int[2], rear = new int[2];
            for (int i = 0; i < faces; i++) {
                int base = colors[i], group = groups[i];
                check(EgoLights.color(base, group, 0) == base, "inactive material");
                if ((group & BRAKE) != 0) {
                    check(base == 0xffb91c27 && EgoLights.color(base, group, BRAKE) == RED, "rear lamp");
                    brakes++;
                    // A triangle reaching the centre of the tailgate bar never flashes amber.
                    for (int j = 0; j < 3; j++) {
                        int v = 3 * indices[3*i+j];
                        if (Math.abs(xyz[v+1]) < .01f && xyz[v] < -2.3f) {
                            check(EgoLights.color(base, group, LEFT | RIGHT | BRAKE) == RED, "centre bar holds red");
                            bar++;
                            break;
                        }
                    }
                }
                int turn = group & (LEFT | RIGHT);
                if (turn == 0) {
                    check(EgoLights.color(base, group, LEFT | RIGHT) == base, "non-indicator material");
                    continue;
                }
                int side = turn == LEFT ? 0 : 1;
                check(turn == LEFT || turn == RIGHT, "one physical side per face");
                for (int j = 0; j < 3; j++) {
                    float y = xyz[3*indices[3*i+j]+1];
                    check(side == 0 ? y > 0 : y < 0, "correct side");
                }
                check(EgoLights.color(base, group, turn | BRAKE) == AMBER, "amber while braking");
                check(EgoLights.color(base, group, turn == LEFT ? RIGHT : LEFT) == base, "opposite side preserved");
                if ((group & BRAKE) != 0) rear[side]++;
                else {
                    check(base == 0xffeef3fa, "front lamp");
                    front[side]++;
                }
            }
            check(brakes == brakeCount && bar > 0, "all brake faces including rear bar: " + path);
            for (int side = 0; side < 2; side++) {
                check(front[side] == 12 && rear[side] == rearPerSide, "front and rear on side " + side + ": " + path);
            }
        }
    }

    private static void dedicatedIndicators() {
        float[] xyz = {2,.7f,1, 2,.8f,1, 2,.7f,1.1f, 2,-.7f,1, 2,-.8f,1, 2,-.7f,1.1f};
        int[] indices = {0,1,2, 3,4,5, 0,1,2, 3,4,5};
        int[] colors = {0xffda7f39, 0xffda7f39, 0xffb91c27, 0xffeef3fa};
        byte[] groups = EgoLights.classify(xyz, indices, colors);
        check(groups[0] == LEFT && groups[1] == RIGHT, "explicit amber materials");
        check(groups[2] == BRAKE && groups[3] == 0, "dedicated indicators take precedence over shared clusters");
    }

    public static void main(String[] args) throws IOException {
        phase();
        asset("app/src/main/assets/santafe.tm3", 84, 26);
        asset("app/src/main/assets/santafe-motion.tm3", 34, 11);
        dedicatedIndicators();
        System.out.println("PASS ego brake and indicator colours on both TM3 meshes, hazards and timed redraw");
    }
}
