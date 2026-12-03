package kr.carrot.tmwidget;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;

public final class NavParserTest {
    private final CompactParser parser = new CompactParser();
    private final Path folder;
    private NavParserTest(String folder) { this.folder = Paths.get(folder); }
    private static void check(boolean ok, String label) { if (!ok) throw new AssertionError(label); }
    private boolean accept(String name, long at) throws Exception {
        return parser.acceptNavigation(Files.readAllBytes(folder.resolve(name)), at);
    }
    private void run() throws Exception {
        long start = 20000;
        check(accept("first",start), "decode");
        NavInfo rich = parser.navigation(start);
        check(rich.source==NavInfo.COMMA && rich.position && rich.road.equals("시범로"), "vehicle");
        check(rich.positionSource==NavInfo.COMMA && rich.latitude==37.57 && rich.longitude==126.98 && rich.headingDeg==180f,
                "fresh compact pose");
        check(rich.guidance==NavInfo.ACTIVE_GUIDANCE && rich.turn.equals("좌회전") && rich.turnM==100
                && rich.junctionM==90, "guidance");
        check(rich.remainingM==420 && rich.remainingSec==40 && rich.hasRouteSummary(), "remaining distance and time");
        check(rich.guideCount==3 && rich.recommendedMask==6 && rich.laneM==82 && rich.egoLane==0, "recommended");
        check(rich.signalPresent && rich.lampKnown && rich.lampMask==(NavInfo.RED|NavInfo.LEFT), "lamps");
        check(parser.snapshot(start)==null, "navigation independent of geometry");
        check(!accept("first",start+700), "duplicate publication");
        check(accept("heartbeat",start+900), "source heartbeat");
        check(parser.navigation(start+1499)==rich, "identity until expiration");
        NavInfo noLamps = parser.navigation(start+1500);
        check(noLamps.source==NavInfo.COMMA && !noLamps.signalPresent && noLamps.guideCount==0
              && !noLamps.position && noLamps.junctionM<0 && !noLamps.hasRouteSummary(), "heartbeat does not extend observation");
        NavInfo.Builder stock = new NavInfo.Builder();
        stock.source = NavInfo.BRIDGE;
        stock.turn = "우회전";
        stock.turnM = 160;
        stock.roadLimitKph = 60;
        stock.sdiPresent = true;
        stock.sdiType = 1;
        stock.sdiM = 125;
        stock.sdiLimitKph = 30;
        NavInfo fallback = NavInfo.combine(noLamps, stock.build());
        check(fallback.turnM == 160 && fallback.roadLimitKph == 60 && fallback.sdiPresent
                        && fallback.sdiM == 125 && fallback.sdiLimitKph == 30,
                "a heartbeat alone must not hide current stock speed limits and camera guidance");
        check(parser.navigation(start+2400)==NavInfo.EMPTY, "heartbeat timeout");
        check(accept("next",start+2500), "new source generation");
        NavInfo next=parser.navigation(start+2500);
        check(next.signalPresent && next.lampMask==NavInfo.GREEN && next.recommendedMask==1, "next state, ahead lane");
        check(!accept("oldGeneration",start+2600), "replayed generation");
        check(!accept("oldTimestamp",start+2600), "replayed source publication");
        check(!accept("wrongSchema",start+2600), "unsupported schema");
        check(!accept("trailing",start+2600), "trailing bytes");
        check(!accept("malformedBatch",start+2600), "partially framed batch");
        check(!accept("wrongBool",start+2600), "invalid boolean");
        check(!accept("badText",start+2600), "oversize string");
        byte[] candidate = Files.readAllBytes(folder.resolve("offRoute"));
        for(int end=6;end<candidate.length;end++) {
            check(!parser.acceptNavigation(Arrays.copyOf(candidate,end),start+2600), "truncation at "+end);
        }
        check(parser.navigation(start+2600)==next,"malformed input leaves current valid display intact");
        check(accept("offRoute",start+3000), "off-route frame in full batch");
        NavInfo off=parser.navigation(start+3000);
        check(off.guidance==NavInfo.OFF_ROUTE && off.suppressManeuver && !off.signalPresent && off.guideCount==0 && off.junctionM<0
              && off.turn.isEmpty() && off.position && !off.hasRouteSummary(), "off-route hides guidance");
        check(accept("offHeartbeat",start+3900), "off-route heartbeat");
        NavInfo expiredOff=parser.navigation(start+4600);
        check(expiredOff.guidance==NavInfo.UNKNOWN_GUIDANCE && expiredOff.suppressManeuver
                        && expiredOff.source==NavInfo.COMMA && !expiredOff.hasDisplay(),
              "off-route heartbeat suppresses old fallback but does not report a fresh off-route status");
        NavInfo suppressed = NavInfo.combine(expiredOff, stock.build());
        check(suppressed.suppressManeuver && suppressed.turn.isEmpty() && !suppressed.sdiPresent,
                "an off-route heartbeat still suppresses stock maneuver and alert fallback");
        check(accept("unknown",start+4950), "all signal states absent");
        NavInfo unknown=parser.navigation(start+4950);
        check(unknown.signalPresent && !unknown.lampKnown && unknown.lampMask==0 && !unknown.position, "unknown signal, fix");
        check(accept("contradiction",start+5250) && !parser.navigation(start+5250).lampKnown, "red/green conflict");
        check(accept("offline",start+5450) && parser.navigation(start+5450)==NavInfo.EMPTY, "disconnect");
        check(accept("newSession",start+5700) && parser.navigation(start+5700).signalPresent, "new publisher");
        check(!accept("offRoute",start+5750), "old session timestamp");
        check(accept("delayed",start+7800) && parser.navigation(start+7800)==NavInfo.EMPTY, "delayed queue");
        parser.clear();
        check(!accept("delayed",start+9900), "reconnect does not revive previously delivered frame");
        check(!accept("oldGeneration",start+9910), "reconnect rejects retired session");
        check(accept("invalidLane",start+10000), "new device session may restart the monotonic clock");
        check(!accept("rebootReplay",start+10001), "retired pre-reboot session stays rejected");
        check(parser.navigation(start+10000).guideCount==0, "invalid lane recommendation");
        check(accept("partial",start+10250),"partial current guidance");
        NavInfo partial=parser.navigation(start+10250);
        check(partial.guideCount==3 && partial.laneM==-1 && partial.recommendedMask==6
                && partial.signalPresent && partial.signalM==-1 && partial.lampKnown && partial.turnM==-1
                && partial.turn.equals("좌회전"), "distance-independent current lane, maneuver and lamp");
        check(accept("poseZero",start+10800), "missing course");
        check(parser.navigation(start+10800).position && Float.isNaN(parser.navigation(start+10800).headingDeg),
                "zero default never becomes north");
        check(accept("poseNorth",start+11800) && parser.navigation(start+11800).headingDeg==0f,
                "true north verified by displacement");
        check(accept("poseParked",start+12000) && parser.navigation(start+12000).position
                && parser.navigation(start+12000).headingDeg==0, "brief stationary red light keeps verified orientation");
        check(accept("poseMissing",start+12600) && !parser.navigation(start+12600).position
                && Double.isNaN(parser.navigation(start+12600).longitude), "partial default coordinates clear whole pose");
        check(accept("poseEast",start+13200) && parser.navigation(start+13200).headingDeg==90f, "reported east");
        check(accept("poseJump",start+13600) && Float.isNaN(parser.navigation(start+13600).headingDeg),
                "implausible leap cannot create course");
        NavInfo expired=parser.navigation(start+15100);
        check(!expired.position && Double.isNaN(expired.latitude) && Double.isNaN(expired.longitude)
                && Float.isNaN(expired.headingDeg), "expiry removes entire pose");
        check(accept("routePayloadMissing",start+15400)
                && !parser.navigation(start+15400).hasRouteSummary(), "route payload flag required");
        check(accept("routeStatusMissing",start+15500)
                && !parser.navigation(start+15500).hasRouteSummary(), "route status flag required");
        check(accept("routeInactive",start+15600)
                && !parser.navigation(start+15600).hasRouteSummary(), "disabled route hides summary");
        check(accept("routeTimeOnly",start+15700)
                && parser.navigation(start+15700).remainingM < 0
                && parser.navigation(start+15700).remainingSec == 12345, "one valid metric is visible");
        check(accept("routeDistanceOnly",start+15800)
                && parser.navigation(start+15800).remainingM == 12400
                && parser.navigation(start+15800).remainingSec < 0, "zero is an unavailable time");
        check(accept("detailed",start+16000), "detailed active route");
        NavInfo detailed = parser.navigation(start+16000);
        check(detailed.turnPoint && detailed.turnLatitude==37.572 && detailed.turnLongitude==126.983
                && detailed.routePointCount==3, "latitude/longitude target, received route vertex count");
        check(detailed.nextTurn.equals("우회전") && detailed.nextTurnM==406,
                "following maneuver distance is reported after current turn, not from ego");
        check(detailed.roadLimitKph==80 && detailed.sdiPresent && detailed.sdiType==1 && detailed.sdiM==250
                && detailed.sdiLimitKph==50, "road limit and primary SDI retain separate units");
        String[] cases={"routeMismatch","offDetail","inactiveDetail","invalidDetail","duplicates","standardDeltas"};
        for(int i=0;i<cases.length;i++) {
            String name=cases[i];
            long at=start+16100+i*100;
            check(accept(name,at), name);
            NavInfo nav=parser.navigation(at);
            if(name.equals("standardDeltas")) {
                check(nav.routePointCount==3, "deltas are relative to FIRST point rather than previous");
            } else {
                check(!nav.turnPoint && Double.isNaN(nav.turnLatitude) && nav.routePointCount==0, name+" clears target/geometry");
                if(!name.equals("duplicates")) check(nav.nextTurn.isEmpty(), name+" no following direction");
            }
            if(name.equals("offDetail")) check(!nav.sdiPresent && nav.sdiM<0 && nav.roadLimitKph==80, "off-route alert hidden, current road independent");
            if(name.equals("inactiveDetail")) check(nav.guidance==NavInfo.INACTIVE_GUIDANCE, "explicit guidance end");
            if(name.equals("routeMismatch")) {
                NavInfo.Builder local=new NavInfo.Builder();
                local.source=NavInfo.BRIDGE;
                local.turn=nav.turn;
                local.turnM=nav.turnM;
                local.nextTurn="유턴";
                local.remainingM=1500;
                NavInfo merged=NavInfo.combine(nav,local.build());
                check(merged.nextTurn.isEmpty() && merged.remainingM<0 && merged.turn.equals(nav.turn),
                        "bridge cannot override contradictory compact route flags");
            }
            if(name.equals("invalidDetail")) check(!nav.sdiPresent && nav.roadLimitKph<0, "invalid speed fields rejected");
            if(name.equals("duplicates")) check(nav.sdiPresent && nav.sdiType==20 && nav.sdiM==70 && nav.sdiLimitKph<0 && nav.roadLimitKph<0,
                    "secondary SDI complete, no values mixed across alerts");
        }
        check(accept("publishedExample",start+16700), "upstream route service example");
        NavInfo example = parser.navigation(start+16700);
        check(example.turn.equals("우측 분기") && example.turnM==131 && example.nextTurn.equals("오른쪽 연결로")
                && example.nextTurnM==3339 && example.turnM+example.nextTurnM==3470 && example.sdiType==1
                && example.sdiLimitKph==60 && example.sdiM==420, "upstream SDI and nextTBT 104 distance origin");
        check(accept("destinationApproach",start+16800), "destination code");
        NavInfo destination=parser.navigation(start+16800);
        check(destination.destinationApproach && destination.turnM==240 && destination.turn.equals("목적지 접근"),
                "code 201 alone does not say the vehicle has arrived");
        NavInfo oldDetails=parser.navigation(start+18300);
        check(!oldDetails.turnPoint && oldDetails.routePointCount==0 && oldDetails.nextTurn.isEmpty()
                && !oldDetails.sdiPresent && oldDetails.sdiType<0 && oldDetails.roadLimitKph<0,"all compact details expire");
        String[] sections = {"sectionActive", "sectionSuspended", "sectionOffRoute", "sectionPending",
                "sectionAbsent", "sectionInvalidLimit", "sectionRouteLost"};
        for (int i = 0; i < sections.length; i++) {
            long at = start + 19000 + i * 100;
            check(accept(sections[i], at), sections[i]);
            check(parser.navigation(at).sectionLimitKph == (i == 0 ? 40 : -1), sections[i] + " limit");
        }
        check(parser.accept(Files.readAllBytes(folder.resolve("edges")),start+11000), "edges");
        RoadFrame f=parser.snapshot(start+11000);
        check(f.edgeX.length==2 && f.edgeY[0][1]==4f && f.edgeStd[1]==.25f, "edge decoding, positive-left");
        check(parser.modelSample(start+11000)==start+11000, "model sample");
        check(parser.accept(Files.readAllBytes(folder.resolve("edges")),start+11300), "repeat frame");
        check(parser.snapshot(start+11300)==f && parser.modelSample(start+11300)==start+11000, "old frame ID does not reconfirm");
        check(parser.accept(Files.readAllBytes(folder.resolve("newEdges")),start+11500), "new frame ID");
        check(parser.snapshot(start+11500)==f && parser.modelSample(start+11500)==start+11500, "independent receipts");
    }
    private void generationlessReconnect() throws Exception {
        check(accept("noGeneration", 1000) && parser.navigation(1000).turnM == 100,
                "initial navigation from a publisher without generation increments");
        parser.suspendNavigation();
        check(accept("sameAfterReconnect", 1200) && parser.navigation(1200).turn.isEmpty(),
                "a reconnect heartbeat cannot restore the previous maneuver");
        check(accept("changedAfterReconnect", 1400) && parser.navigation(1400).turn.equals("우회전")
                        && parser.navigation(1400).turnM == 70,
                "a changed generation-zero maneuver must recover after reconnect");
        check(accept("repeatedAfterChange", 2200) && parser.navigation(2900).turn.isEmpty(),
                "repeated generation-zero packets do not renew the recovered maneuver");
    }

    public static void main(String[] args) throws Exception {
        new NavParserTest(args[0]).run();
        new NavParserTest(args[0]).generationlessReconnect();
        System.out.println("PASS service21 observed guidance, lamps, lanes, dropouts, replay, strict truncation and model-edge receipts.");
    }
}
