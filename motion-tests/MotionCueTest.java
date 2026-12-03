package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

public final class MotionCueTest {
    private final CompactParser parser = new CompactParser();

    private static ByteBuffer record(int service) {
        ByteBuffer b = ByteBuffer.allocate(160).order(ByteOrder.LITTLE_ENDIAN);
        return b.putInt(0x31535643).put((byte)service).put((byte)0).putShort((short)1);
    }

    private void send(ByteBuffer b,long now) {
        require(parser.accept(Arrays.copyOf(b.array(),b.position()),now),"accepted fixture");
    }

    private void model(long now) {
        ByteBuffer b=record(9).putInt((int)now).putInt(0);
        b.putShort((short)2).putShort((short)152).putShort((short)2152);
        b.putShort((short)2).putShort((short)0).putShort((short)0).putShort((short)0);
        send(b,now);
    }

    private void radar(long now,float v,boolean present,boolean confirmed,boolean hasSource) {
        ByteBuffer b=record(13).putFloat(24).putFloat(0).putFloat(v);
        for(int i=0;i<7;i++) b.putFloat(0);
        b.put((byte)0).put((byte)(present?1:0));
        if(hasSource)b.putFloat(0).putFloat(0).put((byte)(confirmed?1:0));
        send(b,now);
    }

    private static void require(boolean value,String reason) { if(!value)throw new AssertionError(reason); }

    private void physicalAcceleration() {
        model(0);
        MotionFilter filter = new MotionFilter();
        send(record(1).putFloat(10).putFloat(.25f), 10);
        RoadFrame first = filter.update(parser.snapshot(10), 10);
        require(first.motionAccelMps2 == .25f, "positive measured acceleration");
        send(record(1).putFloat(10).putFloat(.45f), 35);
        RoadFrame second = filter.update(parser.snapshot(35), 35);
        require(first.motionAccelMps2 == .25f && new RoadFrame(second).motionAccelMps2 == .45f,
                "aEgo changes independently with the same speed, path and deceleration band");
        require(parser.snapshot(634).motionAccelMps2 == .45f
                && Float.isNaN(parser.snapshot(635).motionAccelMps2), "aEgo expires in 600 ms");

        ByteBuffer braking = record(1).putFloat(10).putFloat(-1.2f);
        require(parser.acceptRecording(Arrays.copyOf(braking.array(), braking.position()), 700, false),
                "recorded car state");
        require(parser.snapshot(700).motionAccelMps2 == -1.2f, "replay retains signed acceleration");
        for (float invalid : new float[]{Float.NaN, Float.POSITIVE_INFINITY, 100, -100}) {
            send(record(1).putFloat(10).putFloat(invalid), 710);
            require(Float.isNaN(parser.snapshot(710).motionAccelMps2), "invalid acceleration clears");
        }
        send(record(1).putFloat(10), 720);
        require(Float.isNaN(parser.snapshot(720).motionAccelMps2), "legacy prefix without aEgo");
        send(record(1).putFloat(10).putFloat(1), 730);
        parser.clear();
        model(731);
        require(Float.isNaN(parser.snapshot(731).motionAccelMps2), "reset does not reuse acceleration");
        require(SimFrames.at(27).motionAccelMps2 == -2f && SimFrames.at(34).motionAccelMps2 == 0f
                && SimFrames.at(39).motionAccelMps2 == 1.25f, "demo brake, rest and launch");
        parser.clear();
    }

    private void verify() {
        model(0);
        send(record(1).putFloat(10).putFloat(-.9f),10);
        MotionFilter motion = new MotionFilter();
        RoadFrame first=motion.update(parser.snapshot(10),10,1);
        require(first.decelLevel==1,"gentle, without optional cluster speed");
        send(record(1).putFloat(10).putFloat(-2).putFloat(10),20);
        RoadFrame strong=motion.update(parser.snapshot(20),20,1);
        require(strong.decelLevel==2 && first.decelLevel==1,"independent immutable speed/geometry update");
        require(new RoadFrame(strong).decelLevel==2,"compose copies decel");
        require(motion.update(parser.snapshot(619),619,1).decelLevel==2,"before expiry");
        require(motion.update(parser.snapshot(620),620,1).decelLevel==0,"expires even when speed retained");
        for(float invalid:new float[]{Float.NaN,Float.NEGATIVE_INFINITY,-88,4,-.2f}) {
            send(record(1).putFloat(10).putFloat(invalid),630);
            require(parser.snapshot(630).decelLevel==0,"invalid or regular acceleration");
        }
        send(record(1).putFloat(0).putFloat(-2),635);
        require(parser.snapshot(635).decelLevel==0,"stopped");
        send(record(1).putFloat(10).putFloat(-2),636);
        send(record(1).putFloat(10),637);
        require(parser.snapshot(637).decelLevel==0,"legacy speed-only clears");
        send(record(1).putFloat(10).putFloat(-2).put((byte)0),638);
        require(parser.snapshot(638).decelLevel==0,"partial car-state prefix");
        model(800);
        radar(800,-8,true,true,true);
        require(motion.update(parser.snapshot(800),800,800).leadCue == 0,
                "legacy prefix keeps the lead position without warning metadata");
        parser.clear();require(parser.snapshot(1432)==null,"detached");
        require(SimFrames.at(24).decelLevel==1 && SimFrames.at(27).decelLevel==2,"demo acceleration profile");
        require(SimFrames.at(34).decelLevel==0 && SimFrames.at(42).decelLevel==0,"stop/restart");
        require(SimFrames.at(5).nav.sdiType==22 && SimFrames.at(5).nav.sdiM==20 && !SimFrames.at(7).nav.sdiPresent,
                "only show the scripted speed bump on approach");
        System.out.println("Motion cues verified");
    }
    public static void main(String[] args) {
        MotionCueTest tests = new MotionCueTest();
        tests.physicalAcceleration();
        tests.verify();
    }
}
