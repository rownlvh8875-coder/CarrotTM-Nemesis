package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

/** Deterministic monotonic-time tests for the frames consumed by both live views. */
public final class FrameIdentityTest {
    private final CompactParser parser = new CompactParser();

    private static ByteBuffer record(int service) {
        ByteBuffer b = ByteBuffer.allocate(256).order(ByteOrder.LITTLE_ENDIAN);
        b.put((byte)'C').put((byte)'V').put((byte)'S').put((byte)'1');
        return b.put((byte)service).put((byte)0).putShort((short)1);
    }

    private void accept(ByteBuffer b, long at) {
        if (!parser.accept(Arrays.copyOf(b.array(), b.position()), at)) throw new AssertionError("record");
    }

    private static void shorts(ByteBuffer b, int... values) {
        b.putShort((short)values.length);
        for (int v : values) b.putShort((short)v);
    }

    private static void line(ByteBuffer b, int x, int y) {
        shorts(b, 152, x);
        shorts(b, 0, y);
        shorts(b, 0, 0);
    }

    private void model(long at, int x, int y, int laneX, int laneY, float confidence, float leadY) {
        ByteBuffer b = record(9);
        b.putInt((int)at).putInt(0);
        line(b, x, y);
        shorts(b); // velocity
        b.put((byte)1);
        line(b, laneX, laneY);
        b.putShort((short)1).putFloat(confidence).put((byte)0).putShort((short)0); // confidence, no road edges
        b.put((byte)1).putFloat(.9f);
        shorts(b, 3152);
        b.putShort((short)1).putFloat(-leadY);
        accept(b, at);
    }

    private void standard(long at) { model(at, 1152, 700, 1352, 1700, .8f, .5f); }

    private void radar(long at, boolean present) {
        ByteBuffer b = record(13).putFloat(30f).putFloat(.5f);
        for (int i = 0; i < 8; i++) b.putFloat(0);
        accept(b.put((byte)0).put((byte)(present ? 1 : 0)), at);
    }

    private static void ok(boolean test, String message) {
        if (!test) throw new AssertionError(message);
    }

    private void run() {
        standard(0);
        RoadFrame initial = parser.snapshot(0);
        ok(initial.leadSource == RoadFrame.MODEL, "model source");
        model(1, 1152, 701, 1352, 1700, .8f, .5f);
        standard(2);
        ok(parser.snapshot(2) == initial, "intermediate change restored before next display sample");
        model(10, 1153, 700, 1352, 1700, .8f, .5f);
        RoadFrame path = parser.snapshot(10);
        ok(path != initial && path.pathX[1] != initial.pathX[1], "copy-on-write X");
        model(11, 1153, 701, 1352, 1700, .8f, .5f);
        RoadFrame shifted = parser.snapshot(11);
        ok(shifted != path && path.pathY[1] == -.7f && shifted.pathX == path.pathX, "path Y");
        model(12, 1153, 701, 1353, 1700, .8f, .5f);
        RoadFrame laneX = parser.snapshot(12);
        ok(laneX != shifted && laneX.laneX[0] != shifted.laneX[0], "lane X");
        model(13, 1153, 701, 1353, 1701, .8f, .5f);
        RoadFrame laneY = parser.snapshot(13);
        ok(laneY != laneX && laneY.laneY[0] != laneX.laneY[0], "lane Y");
        model(14, 1153, 701, 1353, 1701, .4f, .5f);
        RoadFrame lessCertain = parser.snapshot(14);
        ok(lessCertain != laneY && laneY.laneProb[0] == .8f, "confidence");
        model(15, 1153, 701, 1353, 1701, .4f, 1f);
        ok(parser.snapshot(15).leadY == 1f && lessCertain.leadY == .5f, "model lead Y");
        standard(20);
        radar(20, true);
        RoadFrame tracked = parser.snapshot(20);
        ok(tracked.leadX == initial.leadX && tracked.leadY == initial.leadY
                && tracked.leadSource == RoadFrame.RADAR && tracked != initial, "source switch at same location");
        model(100, 1152, 700, 1352, 1700, .8f, 1f);
        ok(parser.snapshot(110) == tracked, "radar hides model lead updates");
        ok(parser.snapshot(1020).leadSource == RoadFrame.MODEL && parser.snapshot(1020).leadY == 1f, "radar expiry");
        radar(1030, false);
        RoadFrame empty = parser.snapshot(1030);
        radar(1040, false);
        ok(empty.leadSource == RoadFrame.NONE && empty == parser.snapshot(1040), "identical empty lead");
        standard(1100);
        accept(record(1).putFloat(10f), 1100);
        accept(record(5).putInt(1).putInt(80), 1100);
        RoadFrame moving = parser.snapshot(1100);
        ok(moving.speedKph == 36 && moving.limitKph == 80, "speed and limit");
        standard(2130);
        RoadFrame speedReady = parser.snapshot(2130);
        standard(3050);
        ok(parser.snapshot(3099) == speedReady && parser.snapshot(3100).speedKph == -1, "speed expiry");
        standard(4100);
        standard(5100);
        standard(6000);
        ok(parser.snapshot(6099).limitKph == 80 && parser.snapshot(6100).limitKph == -1, "limit expiry");
        RoadFrame beforeGap = parser.snapshot(6200);
        standard(7400);
        ok(parser.snapshot(7400) != beforeGap, "recover after unobserved model timeout");
        ok(parser.snapshot(8800) == null, "stale road");
        standard(8900);
        RoadFrame recovered = parser.snapshot(8900);
        parser.clear();
        ok(parser.snapshot(8901) == null && recovered != null, "disconnect clears model");
        standard(9000);
        ok(parser.snapshot(9000) != recovered, "reconnect after clear");
    }

    public static void main(String[] args) {
        new FrameIdentityTest().run();
        System.out.println("PASS live identity, immutable geometry, lead source, independent expiry and reconnect");
    }
}
