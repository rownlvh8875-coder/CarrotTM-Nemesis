package kr.carrot.tmwidget;

public final class LiveTest {
    private static RoadFrame waitFrame(LiveClient c, int phase) throws Exception {
        long until=System.currentTimeMillis()+7000;
        while (System.currentTimeMillis()<until) {
            RoadFrame f=c.snapshot();
            if (f!=null && (phase==0 ? f.speedKph==54 : phase==1 ? f.pathY[0] == -1.5f : f.speedKph==(phase==2 ? 72 : phase==3 ? 0 : 1))) return f;
            Thread.sleep(25);
        }
        throw new AssertionError("Missing phase "+phase+", connection "+c.status());
    }
    private static void ok(boolean value) {if(!value) throw new AssertionError();}
    public static void main(String[] args) throws Exception {
        LiveClient c=new LiveClient("127.0.0.1",Integer.parseInt(args[0]));
        try {
            c.start();
            RoadFrame a=waitFrame(c,0);
            ok(a.speedKph==54 && a.limitKph==80);
            ok(Math.abs(a.pathX[0])<0.01 && a.pathY[0]==1f && a.pathY[1]==-1f);
            ok(a.laneX.length==2 && a.laneProb[0]>.89 && a.laneY[0][0]==1.75f);
            ok(a.leadX==37f && a.leadY==-1.25f);
            ok(c.connected() && c.modelSample()>0);
            boolean supported = "1".equals(args[1]);
            if (supported) {
                long until=System.currentTimeMillis()+800;
                while (c.navigation().source==0 && System.currentTimeMillis()<until) Thread.sleep(10);
                ok(c.navigation().lampMask==(NavInfo.RED|NavInfo.LEFT));
            } else ok(c.navigation()==NavInfo.EMPTY);
            Thread.sleep(1550);
            ok(c.navigation()==NavInfo.EMPTY);
            ok(c.snapshot()==null);
            ok("경로 수신 대기".equals(c.status()));
            RoadFrame b=waitFrame(c,1);
            ok(b.speedKph==-1 && b.limitKph==80);
            ok(Math.abs(b.leadX-30)<.01 && b.leadY==-0.75f);
            RoadFrame d=waitFrame(c,2);
            ok(d.limitKph==-1 && d.speedKph==72);
            RoadFrame stopped=waitFrame(c,3);
            Thread.sleep(320);
            ok(c.snapshot()==stopped);
            RoadFrame moving=waitFrame(c,4);
            ok(moving!=stopped && stopped.speedKph==0);
            c.close();
            ok(c.snapshot()==null && !c.connected() && c.navigation()==NavInfo.EMPTY);
            ok("연결 종료".equals(c.status()));
            System.out.println("PASS real WebSocket handshake, batched and single compact frames, received road/lane/lead geometry, staleness, reconnection, optional carrotNavi supported="+supported+"");
        } finally {
            c.close();
        }
        System.exit(0);
    }
}
