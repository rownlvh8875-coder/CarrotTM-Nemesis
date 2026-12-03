package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Paths;

public final class TravelDistanceTest {
    private static void check(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }
    private static void near(double actual, double expected) {
        check(Math.abs(actual - expected) < .0001, actual + " expected " + expected);
    }

    private static byte[] speed(float ego, float cluster) {
        return ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN)
                .put(new byte[]{'C','V','S','1',1,0,1,0}).putFloat(ego).putFloat(0).putFloat(cluster).array();
    }

    public static void main(String[] args) throws Exception {
        for (int kph : new int[]{30,60,100}) {
            TravelDistance clock = new TravelDistance();
            float speed = kph / 3.6f;
            for (int i = 0; i <= 1000; i += 25) clock.sample(i, speed, 3);
            near(clock.metres(), speed);
            for (int i = 1000; i <= 1500; i += 50) clock.sample(i, .299f, 3);
            near(clock.metres(), speed);
            clock.sample(1550, 0, 3);
            near(clock.metres(), speed);
        }
        TravelDistance c = new TravelDistance();
        c.sample(0, 10, 0);
        c.sample(100, 20, 0);
        near(c.metres(), 1.5);
        c.sample(1100, 20, 0); // exact one-second display/seek gap
        near(c.metres(), 1.5);
        c.sample(1100, 20, 0); // paused replay
        near(c.metres(), 1.5);
        c.sample(10, 20, 0); // backward seek, no retroactive travel
        c.sample(60, Float.NaN, 0);
        c.sample(110, 20, 0);
        c.sample(150, 20, 1); // new carState stream between display ticks
        near(c.metres(), 1.5);
        c.sample(200, 20, 1);
        near(c.metres(), 2.5);
        c.reset();
        near(c.metres(), 0);
        c.sample(0, .3f, 0);
        c.sample(500, .3f, 0);
        near(c.metres(), .15);

        byte[] model = null;
        for (String line : Files.readAllLines(Paths.get("radar-tests/lead-cue-fixtures.txt"))) {
            if (!line.startsWith("model ")) continue;
            String hex = line.substring(6).trim();
            model = new byte[hex.length()/2];
            for (int i=0;i<model.length;i++) model[i]=(byte)Integer.parseInt(hex.substring(2*i,2*i+2),16);
        }
        CompactParser parser = new CompactParser();
        check(model != null && parser.accept(model,100), "real model fixture");
        parser.accept(speed(.295f, .8f),100);
        RoadFrame held = parser.snapshot(100);
        near(held.motionSpeedMps, .295);
        check(held.speedKph == 3, "cluster HUD independent from physical speed");
        parser.accept(speed(.305f, .8f),200);
        RoadFrame moving = parser.snapshot(200);
        near(moving.motionSpeedMps, .305);
        int epoch=moving.motionEpoch;
        check(Float.isNaN(parser.snapshot(1200).motionSpeedMps), "speed expires at 1000ms");
        parser.accept(speed(0, .8f),1200);
        check(parser.snapshot(1200).motionEpoch != epoch, "gap in carState detected between frames");
        System.out.println("PASS travel integration, speed thresholds, replay gaps, resets and raw vEgo freshness");
    }
}
