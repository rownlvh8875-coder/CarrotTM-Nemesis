package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * carrotMan relay decoding and merge. The hex frames were produced by CarrotPilot's own
 * realtime/compact_state.encode_carrot_state_frame("carrotMan", ...) so the field order is the
 * comma's, not a re-implementation of it.
 */
public final class CarrotManNavTest {
    private static final String FORK =
        "43565331050007000100000032000000160000001e000000460000000000000004000000780000000000000000000c00ec84b8eca285eb8c80eba19c0900eab491ed9994ebacb83200000019441642bcf4fd420000b44200001042010000000c300000740400000f00eab3bcec868debb0a9eca780ed84b13000312e30302c302e30302c312e30303b31302e30302c302e35302c31302e30313b32302e30302c312e30302c32302e30330000000000000000000000000000000000000000";
    private static final String NOTICE =
        "43565331050007000100000032000000ffffffff00000000000000000000000000000000f40100000000000000000c00ec84b8eca285eb8c80eba19c0900eab491ed9994ebacb83200000019441642bcf4fd420000b44200001042010000000c300000740400000f00eab3bcec868debb0a9eca780ed84b100000000000000000000000000000000000000000000";
    private static final String INVALID =
        "43565331050007000100000000000000ffffffff000000000000000000000000fffffffff401000000000000000000000900eab491ed9994ebacb83200000000000000000000000000b442000010420100000000000000000000000f00eab3bcec868debb0a9eca780ed84b100000000000000000000000000000000000000000000";
    private static final String ARRIVE =
        "43565331050007000100000032000000160000001e0000004600000000000000080000000c0000000000000000000c00ec84b8eca285eb8c80eba19c0900eab491ed9994ebacb83200000019441642bcf4fd420000b44200001042010000000c300000740400000f00eab3bcec868debb0a9eca780ed84b13000312e30302c302e30302c312e30303b31302e30302c302e35302c31302e30313b32302e30302c312e30302c32302e30330000000000000000000000000000000000000000";

    private static int failures;

    public static void main(String[] args) {
        NavInfo.Builder pose = new NavInfo.Builder();
        for (int source : new int[]{NavInfo.CARROTMAN, NavInfo.BRIDGE, NavInfo.COMMA}) {
            pose.source = source;
            pose.setPose(37, 127, 45, 36);
            NavInfo nav = pose.build();
            check("normal scenery from every known source", nav.usableSceneryPose(false));
            check("uncertain relay cannot recover an independent tunnel anchor",
                    nav.usableSceneryPose(true) == (source != NavInfo.CARROTMAN));
        }
        check("missing position cannot end tunnel gap", !NavInfo.EMPTY.usableSceneryPose(true));
        decodesGuidance();
        staleDistanceIgnoredForNotices();
        emptyRelayIsEmpty();
        arrival();
        shortAndTruncatedRecords();
        freshness();
        parserRoutesServiceFive();
        relayRefreshesMatchingTurn();
        relayKeepsStatusFileOnDisagreement();
        relayEdgeCases();
        turnClassTable();
        if (failures > 0) throw new AssertionError(failures + " carrotMan checks failed");
        System.out.println("PASS carrotMan relay decoding, freshness, truncation, parser routing and status-file refresh");
    }

    private static void decodesGuidance() {
        CarrotManNav relay = new CarrotManNav();
        check("fork limit", relay.read(body(FORK), 1000) == 50);
        NavInfo n = relay.get(1000);
        check("fork source", n.source == NavInfo.CARROTMAN);
        check("fork turn", n.turn.equals("우측 분기 · 광화문"));
        check("fork class", n.turnClass == NavInfo.TURN_EXIT_RIGHT);
        check("fork distance", n.turnM == 120);
        check("fork road", n.road.equals("세종대로"));
        check("fork limit field", n.roadLimitKph == 50);
        check("fork sdi", n.sdiPresent && n.sdiType == 22 && n.sdiControlTarget && n.sdiM == 70 && n.sdiLimitKph == 30);
        check("fork totals", n.remainingM == 12300 && n.remainingSec == 1140);
        check("fork route points", n.routePointCount == 3);
        check("fork pose", n.position && Math.abs(n.latitude - 37.5665) < 1e-4 && Math.abs(n.longitude - 126.978) < 1e-4);
        check("fork heading", n.headingDeg == 90f);
    }

    private static void staleDistanceIgnoredForNotices() {
        CarrotManNav relay = new CarrotManNav();
        relay.read(body(NOTICE), 1000);
        NavInfo n = relay.get(1000);
        check("notice label", n.turn.equals("도로 안내 · 광화문") && n.turnClass == NavInfo.TURN_NOTICE);
        // carrot_serv leaves xDistToTurn untouched while xTurnInfo <= 0.
        check("notice stale distance", n.turnM == -1);
        check("notice no sdi", !n.sdiPresent && n.routePointCount == 0);
    }

    private static void emptyRelayIsEmpty() {
        CarrotManNav relay = new CarrotManNav();
        check("invalid limit", relay.read(body(INVALID), 1000) == -1);
        check("invalid empty", relay.get(1000) == NavInfo.EMPTY);
    }

    private static void arrival() {
        CarrotManNav relay = new CarrotManNav();
        relay.read(body(ARRIVE), 1000);
        NavInfo n = relay.get(1000);
        check("arrive label", n.turn.equals("목적지 접근") && n.destinationApproach && n.turnM == 12);
    }

    private static void shortAndTruncatedRecords() {
        CarrotManNav relay = new CarrotManNav();
        ByteBuffer legacy = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN);
        legacy.putInt(1).putInt(60).flip();
        check("legacy limit", relay.read(legacy, 1000) == 60);
        check("legacy nav", relay.get(1000) == NavInfo.EMPTY);

        byte[] whole = hex(FORK);
        byte[] cut = new byte[60];
        System.arraycopy(whole, 0, cut, 0, cut.length);
        ByteBuffer truncated = ByteBuffer.wrap(cut, 8, cut.length - 8).slice().order(ByteOrder.LITTLE_ENDIAN);
        check("truncated limit", relay.read(truncated, 2000) == 50);
        check("truncated nav", relay.get(2000) == NavInfo.EMPTY);
    }

    private static void freshness() {
        CarrotManNav relay = new CarrotManNav();
        relay.read(body(FORK), 1000);
        NavInfo first = relay.get(1000);
        relay.read(body(FORK), 1100);
        check("unchanged identity", relay.get(1100) == first);
        check("fresh", relay.get(2499) == first);
        check("expired", relay.get(2600) == NavInfo.EMPTY);
        check("clock rollback", relay.get(900) == NavInfo.EMPTY);
        relay.clear();
        check("cleared", relay.get(2000) == NavInfo.EMPTY);
    }

    private static void parserRoutesServiceFive() {
        CompactParser parser = new CompactParser();
        byte[] frame = hex(FORK);
        ByteBuffer batch = ByteBuffer.allocate(6 + 4 + frame.length).order(ByteOrder.LITTLE_ENDIAN);
        batch.put(new byte[] {'C', 'V', 'B', '1'}).putShort((short) 1).putInt(frame.length).put(frame);
        check("parser accepts", parser.accept(batch.array(), 5000));
        NavInfo n = parser.carrotMan(5000);
        check("parser relay", n.turnM == 120 && n.turnClass == NavInfo.TURN_EXIT_RIGHT);
        check("carrotNavi untouched", parser.navigation(5000) == NavInfo.EMPTY);
        check("navigation socket ignores service 5", !parser.acceptNavigation(batch.array(), 5100));
        parser.clear();
        check("parser clear", parser.carrotMan(5000) == NavInfo.EMPTY);
    }

    private static NavInfo bridge(String turn, int turnClass, int metres) {
        NavInfo.Builder b = new NavInfo.Builder();
        b.source = NavInfo.BRIDGE;
        b.setPose(37.5665, 126.978, 90f, 36f);
        b.turn = turn;
        b.turnClass = turnClass;
        b.turnM = metres;
        b.remainingM = 12500;
        b.remainingSec = 1150;
        return b.build();
    }

    private static NavInfo man() {
        CarrotManNav relay = new CarrotManNav();
        relay.read(body(FORK), 1000);
        return relay.get(1000);
    }

    private static void relayRefreshesMatchingTurn() {
        NavInfo status = bridge("고속도로 우측 분기 · 광화문", NavInfo.TURN_EXIT_RIGHT, 160);
        NavInfo merged = NavInfo.relay(status, man());
        check("keeps detailed label", merged.turn.equals("고속도로 우측 분기 · 광화문"));
        check("keeps bridge source", merged.source == NavInfo.BRIDGE);
        check("fresher distance", merged.turnM == 120);
        check("fresher totals", merged.remainingM == 12300 && merged.remainingSec == 1140);
        check("fills limit", merged.roadLimitKph == 50);
        check("fills sdi", merged.sdiPresent && merged.sdiType == 22 && merged.sdiControlTarget);
        check("fills route", merged.routePointCount == 3);
        check("combine passthrough", NavInfo.combine(NavInfo.EMPTY, merged) == merged);
    }

    private static void relayKeepsStatusFileOnDisagreement() {
        NavInfo left = bridge("좌회전 · 광화문", NavInfo.TURN_LEFT, 160);
        NavInfo merged = NavInfo.relay(left, man());
        check("class mismatch distance", merged.turnM == 160 && merged.turn.equals("좌회전 · 광화문"));
        check("class mismatch totals", merged.remainingM == 12500);
        check("class mismatch still fills limit", merged.roadLimitKph == 50);

        NavInfo behind = bridge("우측 분기 · 광화문", NavInfo.TURN_EXIT_RIGHT, 100);
        check("relay farther than status", NavInfo.relay(behind, man()).turnM == 100);

        NavInfo far = bridge("우측 분기 · 광화문", NavInfo.TURN_EXIT_RIGHT, 900);
        check("implausible jump", NavInfo.relay(far, man()).turnM == 900);
    }

    private static void relayEdgeCases() {
        NavInfo relayed = man();
        check("no status file", NavInfo.relay(NavInfo.EMPTY, relayed) == relayed);
        NavInfo unlabeled = bridge("", -1, -1);
        NavInfo filled = NavInfo.relay(unlabeled, relayed);
        check("unlabeled status turn filled", filled.turn.equals("우측 분기 · 광화문") && filled.turnM == 120
                && filled.turnClass == NavInfo.TURN_EXIT_RIGHT && filled.source == NavInfo.BRIDGE);
        NavInfo status = bridge("우측 분기", NavInfo.TURN_EXIT_RIGHT, 160);
        check("no relay", NavInfo.relay(status, NavInfo.EMPTY) == status);
        NavInfo.Builder off = new NavInfo.Builder(status);
        off.suppressManeuver = true;
        NavInfo offRoute = off.build();
        check("off route kept", NavInfo.relay(offRoute, relayed) == offRoute);
    }

    private static void turnClassTable() {
        check("class 13", NavInfo.turnClass(13) == NavInfo.TURN_RIGHT);
        check("class 12", NavInfo.turnClass(12) == NavInfo.TURN_LEFT);
        check("class 104", NavInfo.turnClass(104) == NavInfo.TURN_EXIT_RIGHT);
        check("class 105", NavInfo.turnClass(105) == NavInfo.TURN_EXIT_LEFT);
        check("class 153", NavInfo.turnClass(153) == NavInfo.TURN_TOLL);
        check("class 14", NavInfo.turnClass(14) == NavInfo.TURN_UTURN);
        check("class 201", NavInfo.turnClass(201) == NavInfo.TURN_ARRIVE);
        check("class 51", NavInfo.turnClass(51) == NavInfo.TURN_NOTICE);
        check("class 11 unmapped", NavInfo.turnClass(11) == -1);
    }

    private static ByteBuffer body(String frame) {
        byte[] bytes = hex(frame);
        return ByteBuffer.wrap(bytes, 8, bytes.length - 8).slice().order(ByteOrder.LITTLE_ENDIAN);
    }

    private static byte[] hex(String text) {
        byte[] out = new byte[text.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(text.substring(2 * i, 2 * i + 2), 16);
        return out;
    }

    private static void check(String name, boolean ok) {
        if (ok) return;
        failures++;
        System.out.println("FAIL " + name);
    }
}
