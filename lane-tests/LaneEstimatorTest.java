package kr.carrot.tmwidget;

public final class LaneEstimatorTest {
    private static final float W = 3.5f;
    private static final float[] X = {0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 26, 28, 30, 35};
    private static float[] line(float offset) {
        float[] y = new float[X.length];
        for (int i=0; i<X.length; i++) y[i] = .0006f*X[i]*X[i] + offset;
        return y;
    }
    private static RoadFrame frame(int left, int right) {
        RoadFrame f = new RoadFrame();
        f.laneX = new float[][] {X,X,X,X};
        f.laneY = new float[][] {line(1.5f*W),line(.5f*W),line(-.5f*W),line(-1.5f*W)};
        f.laneProb = new float[] {left == 0 ? .1f : .95f,.98f,.98f,right == 0 ? .1f : .95f};
        f.edgeX = new float[][] {X,X};
        f.edgeY = new float[][] {line((.5f+left)*W+.2f),line(-(.5f+right)*W-.2f)};
        f.edgeStd = new float[] {.2f,.22f};
        return f;
    }
    private static NavInfo nav(int count,int distance) {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.BRIDGE; b.guideCount=count; b.recommendedMask=1 << (count-1);
        b.laneM=distance; return b.build();
    }
    private static NavInfo run(LaneEstimator estimator,RoadFrame observed, NavInfo information) {
        NavInfo result=null;
        for(int i=0;i<5;i++) result=estimator.update(observed,information,1000+i*150,5000+i*150);
        return result;
    }
    private static void check(boolean ok,String message) { if(!ok) throw new AssertionError(message); }
    private static void fromSides(int left, int right, int expected) {
        NavInfo info = nav(left+right+1,25);
        NavInfo result=run(new LaneEstimator(),frame(left,right),info);
        check(result.egoLane==expected,"sides "+left+" "+right+" -> "+result.egoLane);
        check(result.roadCount==(expected==0?0:info.guideCount),"eligible group only");
    }
    public static void main(String[] args) {
        fromSides(0,0,1); fromSides(0,1,1); fromSides(1,0,2); fromSides(1,1,2);
        fromSides(1,2,2); fromSides(2,1,3); fromSides(0,3,1); fromSides(3,0,4);
        fromSides(0,4,1); fromSides(1,3,2); fromSides(2,2,0); fromSides(4,1,5); fromSides(2,3,0);
        RoadFrame f=frame(1,1);
        NavInfo guide=nav(3,30);
        LaneEstimator estimator=new LaneEstimator();
        for(int i=0;i<25;i++) {
            RoadFrame envelope = new RoadFrame(f);
            check(estimator.update(envelope,guide,2000+i*25,1000).egoLane == 0,"repeat same packet");
        }
        estimator.reset();
        for(int i=0;i<25;i++) check(estimator.update(new RoadFrame(f),guide,2000+i*25).egoLane==0,
                "speed-only envelope identity fallback");
        estimator.reset();
        for(int i=0;i<3;i++) check(estimator.update(f,guide,1000+i*150,2000+i*150).egoLane==0,"confirmation required");
        NavInfo estimated=estimator.update(f,guide,1450,2450);
        check(estimated.egoLane==2 && estimated.recommendedMask==4 && estimated.roadCount==3,"ego distinct from recommendation");
        check(estimator.update(f,guide,1550,2450)==estimated,"repeat without changes");
        check(estimator.update(f,guide,1850,2450).egoLane==0,"stale model");
        check(estimator.update(f,guide,2000,2000).egoLane==0,"clock rewind");
        check(run(new LaneEstimator(),f,nav(2,20)).egoLane==0,"opposing or mismatched corridor");
        check(run(new LaneEstimator(),f,nav(3,41)).egoLane==0,"upcoming group not current");
        check(run(new LaneEstimator(),f,NavInfo.EMPTY).roadCount==0,"geometry alone has no traffic direction");
        check(run(new LaneEstimator(),null,guide)==guide,"nav-only provides guidance and no ego");
        RoadFrame crossing=frame(1,1); crossing.laneY[1]=line(.3f); crossing.laneY[2]=line(.3f-W);
        check(run(new LaneEstimator(),crossing,guide).egoLane==0,"straddling lane line");
        RoadFrame broadShoulder=frame(0,3);
        broadShoulder.edgeY[1]=line(-3.5f*W-1.1f);
        check(run(new LaneEstimator(),broadShoulder,nav(4,30)).egoLane==0,"ambiguous shoulder on wide road");
        RoadFrame hidden=frame(0,3); hidden.laneProb[3]=.45f;
        check(run(new LaneEstimator(),hidden,nav(4,30)).egoLane==0,"lacks far-side divider");
        RoadFrame uncertain=frame(2,1); uncertain.edgeStd[1]=.6f;
        check(run(new LaneEstimator(),uncertain,nav(4,30)).egoLane==0,"wide-road edge uncertainty");
        RoadFrame fork=frame(1,1); fork.edgeY[0][13]+=2;
        check(run(new LaneEstimator(),fork,guide).egoLane==0,"fork disagreement by distance");
        RoadFrame noEdges=frame(1,1); noEdges.edgeY=null;
        check(run(new LaneEstimator(),noEdges,guide).egoLane==0,"absent bounds");
        RoadFrame bad=frame(1,1); bad.laneY[2][4]=Float.NaN;
        check(run(new LaneEstimator(),bad,guide).egoLane==0,"non-finite geometry");

        RoadFrame branch=SimFrames.at(8), unknown=SimFrames.at(22), red=SimFrames.at(32), green=SimFrames.at(38);
        check(branch.nav.source==NavInfo.SIM && branch.nav.egoLane==2 && branch.nav.recommendedMask==4
                && branch.nav.junctionM>0 && !branch.nav.signalPresent,"demo fork");
        check(SimFrames.at(12).nav.egoLane==0,"demo crossing");
        check(unknown.nav.signalPresent && !unknown.nav.lampKnown && unknown.nav.lampMask==0,"demo unknown phase");
        check(red.nav.lampMask==NavInfo.RED && red.speedKph==0 && red.nav.signalM>red.leadX,"red stops behind lead");
        check(red.nav.signalM==SimFrames.at(35).nav.signalM && red.leadX==SimFrames.at(35).leadX,"stop holds");
        check(green.nav.lampMask==NavInfo.GREEN && green.speedKph>0 && green.nav.signalM<red.nav.signalM,"green resumes");
        check(!SimFrames.at(44).nav.signalPresent && SimFrames.at(45.99).speedKph==SimFrames.at(0).speedKph,"passing and wrap");
        System.out.println("LaneEstimator and 46-second simulation regression scenarios passed");
    }
}
