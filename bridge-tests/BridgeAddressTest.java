package kr.carrot.tmwidget;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

public class BridgeAddressTest {
    private static final long START = 1770000000000L;
    private final File primary, fallback;
    private final BridgeAddress.Cache cache = new BridgeAddress.Cache();

    private BridgeAddressTest(File dir) {
        primary = new File(dir, "primary.json");
        fallback = new File(dir, "fallback.json");
    }

    private String record(long offset, String ip, boolean tx, boolean alive) {
        return "{\"timestampMs\":" + (START + offset) + ",\"discoveredCarrotIp\":\"" + ip
                + "\",\"commaTxEnabled\":" + tx + ",\"commaAlive\":" + alive
                + ",\"targets\":\"[192.168.1.99]\", \"lastPacket\":{\"commaAlive\":true}}";
    }

    private void write(File file, String data) throws IOException {
        Files.write(file.toPath(), data.getBytes(StandardCharsets.UTF_8));
    }

    private void poll(long wallOffset, long monotonic, String expected) {
        cache.update(BridgeAddress.read(primary), BridgeAddress.read(fallback), START + wallOffset, monotonic);
        String host = cache.host(START + wallOffset, monotonic);
        if (!host.equals(expected)) throw new AssertionError("expected [" + expected + "] got [" + host + "]");
    }

    private String report(long offset, long packetOffset, boolean tx, boolean alive, String fields) {
        return "{\"timestampMs\":" + (START + offset) + ",\"discoveredCarrotIp\":\"192.168.1.2\""
                + ",\"commaTxEnabled\":" + tx + ",\"commaAlive\":" + alive
                + ",\"lastPacket\":{\"epochTime\":" + ((START + packetOffset) / 1000) + "," + fields + "}}";
    }

    private NavInfo readNav(long offset, long elapsed) {
        cache.update(BridgeAddress.read(primary), BridgeAddress.read(fallback), START + offset, elapsed);
        return cache.navigation(START + offset, elapsed);
    }

    private static void check(boolean value, String label) {
        if (!value) throw new AssertionError(label);
    }

    private void runNavigation() throws IOException {
        Files.deleteIfExists(fallback.toPath());
        String turn = "\"nTBTTurnType\":13,\"nTBTDist\":280,\"szTBTMainText\":\"시청앞\"";
        String gps = "\"vpPosPointLat\":37.5,\"vpPosPointLon\":127.1,\"szPosRoadName\":\"시청로\"";
        // No comma connection is needed to read the OEM's local status.
        write(primary, report(100, 0, true, false, turn + "," + gps));
        NavInfo data = readNav(200, 1000);
        check(data.source == NavInfo.BRIDGE && data.position && "시청로".equals(data.road), "GPS and road");
        check(cache.positionValidUntil(START + 200, 1000) == 4800, "GRT position expires four seconds after original packet");
        check(data.turn.contains("우회전") && data.turn.contains("시청앞") && data.turnM == 280, "current TBT");
        check(data.junctionM == -1, "a TBT is not a mapped junction");
        write(primary, report(2200, 2000, true, false, gps + ",\"nTBTTurnType\":-1,\"nTBTDist\":280"));
        data = readNav(2300, 3200);
        check(data.position && data.turn.isEmpty() && data.turnM == -1, "route cancelled, GPS remains current");
        String fake = "\"vpPosPointLat\":0,\"vpPosPointLon\":0,\"szPosRoadName\":\"old\","
                + "\"nTBTTurnType\":999,\"nTBTDist\":120,\"nTBTNextRoadWidth\":9,\"nSdiType\":3";
        write(primary, report(3200, 3000, true, true, fake));
        check(readNav(3300, 4200) == NavInfo.EMPTY, "invalid GPS and unknown turn; camera/width ignored");
        write(primary, report(4400, 4000, true, true, turn));
        check(readNav(4500, 5000).turnM == 280, "TBT alone is valid");
        // Even if the status is updated, a frozen lastPacket must expire on both clock bases.
        write(primary, report(5500, 4000, true, true, turn));
        check(readNav(5600, 11000) == NavInfo.EMPTY, "monotonic packet expiry");
        write(primary, report(10500, 4000, true, true, turn));
        check(readNav(10500, 11200) == NavInfo.EMPTY, "wall packet expiry");
        write(primary, report(11300, 12000, true, true, turn));
        check(readNav(11300, 12100) == NavInfo.EMPTY, "future packet");
        write(fallback, report(12050, 12000, true, true, turn));
        check(readNav(12100, 13000).turnM == 280, "legacy location with newer timestamp");
        write(primary, report(12300, 12000, false, true, turn));
        check(readNav(12400, 13300) == NavInfo.EMPTY, "transmission disabled clears");
        write(primary, report(14050, 14000, true, true, turn.replace("280", "0")));
        check(readNav(14100, 14900).turnM == -1, "unknown maneuver distance never becomes zero metres");
        write(primary, report(16050, 16000, true, false, turn + "," + gps + ",\"nPosAngle\":90,\"nPosSpeed\":42"));
        data=readNav(16100, 17200);
        check(data.positionSource==NavInfo.BRIDGE && data.latitude==37.5 && data.longitude==127.1
                && data.headingDeg==90, "fresh bridge pose when Comma is offline");
        write(primary, report(18100, 18000, true, false, turn + "," + gps + ",\"nPosAngle\":0,\"nPosSpeed\":42"));
        data=readNav(18200, 19300);
        check(data.position && data.headingDeg==90, "an ambiguous zero cannot replace a recent measured bearing with north");
        write(primary, report(20100, 20000, true, false, turn + "," + gps.replace("37.5","37.50020")
                + ",\"nPosAngle\":0,\"nPosSpeed\":42"));
        data=readNav(20200, 21300);
        check(data.headingDeg==0, "moving north confirmed from GPS");
        write(primary, report(22200, 22000, true, false, turn + "," + gps + ",\"nPosAngle\":185,\"nPosSpeed\":0"));
        data=readNav(22300, 23400);
        check(data.position && Float.isNaN(data.headingDeg), "parked coordinates available without orientation");
        check(cache.positionValidUntil(START + 22300, 23400) == 27100,
                "missing heading leaves the independently timed stock position available");
        data=readNav(26100, 27200);
        check(cache.positionValidUntil(START + 26100, 27200) == 27200, "expired stock position supplies no more valid time");
        check(!data.position && Double.isNaN(data.latitude) && Double.isNaN(data.longitude)
                && Float.isNaN(data.headingDeg) && data.turnM==280, "freshness of pose independent of turn");
        // GRT can copy its last nonzero heading into new packets even after fresh GPS fixes turn north.
        String[] latitudes={"37.50","37.50016","37.50032","37.50032","37.50032"};
        for(int i=0;i<latitudes.length;i++) {
            int at=28000+i*2000;
            String position=gps.replace("37.5",latitudes[i]);
            if(i==4) position=position.replace("127.1","127.10025"); // movement aligns with east again
            write(primary,report(at+100,at,true,false,position+",\"nPosAngle\":90,\"nPosSpeed\":42"));
            data=readNav(at+200,at+1300);
            check(data.position && (i<2 || i==4 ? data.headingDeg==90 : Float.isNaN(data.headingDeg)),
                    "unchanged bridge course: two contradictory segments suppress, aligned segment recovers, step "+i);
        }
    }

    private void runRouteDetails() throws IOException {
        Files.deleteIfExists(fallback.toPath());
        String current = "\"nTBTTurnType\":13,\"nTBTDist\":280,\"szTBTMainText\":\"시청앞\"";
        String optional = ",\"szNearDirName\":\"시청 방면\",\"szFarDirName\":\"종로 방면\""
                + ",\"nGoPosDist\":12400,\"nGoPosTime\":1080,\"nTBTDistNext\":120";
        write(primary, report(100, 0, true, false, current + optional
                + ",\"nTBTTurnTypeNext\":51,\"szTBTMainTextNext\":\"시청앞\""));
        NavInfo unknown = readNav(200, 1000);
        check(unknown.nextTurnM == 120 && "다음 안내".equals(unknown.nextTurn),
                "direction-less follow-up retains relative distance and excludes copied intersection name");
        check("시청 방면".equals(unknown.nearDirection) && "종로 방면".equals(unknown.farDirection), "optional direction labels");
        check(unknown.remainingM == 12400 && unknown.remainingSec == 1080, "stock route totals use metres and seconds");
        write(primary, report(2200, 2000, true, false, current + optional
                + ",\"nTBTTurnTypeNext\":12,\"szTBTMainTextNext\":\"광화문\""));
        NavInfo known = readNav(2300, 3200);
        check("좌회전 · 광화문".equals(known.nextTurn) && !unknown.same(known), "follow-up change enters frame identity");
        NavInfo.Builder rich = new NavInfo.Builder();
        rich.source = NavInfo.COMMA;
        rich.turn = "우회전";
        rich.turnM = 275;
        NavInfo combined = NavInfo.combine(rich.build(), known);
        check(combined.remainingM == 12400 && combined.nextTurn.equals(known.nextTurn), "matching first maneuvers can share details");
        rich.turn = "좌회전";
        check(NavInfo.combine(rich.build(), known).nextTurn.isEmpty(), "conflicting maneuvers do not share a follow-up");
        rich.suppressManeuver = true;
        combined = NavInfo.combine(rich.build(), known);
        check(!combined.hasRouteSummary() && combined.nextTurn.isEmpty(), "off-route prevents supplemental guidance");
        write(primary, report(4100, 4000, true, false, "\"nTBTTurnType\":-1,\"nGoPosDist\":980,\"nGoPosTime\":180"));
        NavInfo totalsOnly = readNav(4200, 5200);
        check(totalsOnly.turn.isEmpty() && totalsOnly.nextTurn.isEmpty() && totalsOnly.remainingM == 980,
                "a recent stock summary can stand alone without a turn");
        write(primary, report(6100, 6000, true, false, "\"nTBTTurnType\":-1,\"nGoPosDist\":0,\"nGoPosTime\":0,"
                + "\"nTBTDistNext\":120,\"nTBTTurnTypeNext\":12"));
        check(readNav(6200, 7200) == NavInfo.EMPTY, "cancellation clears follow-up data and route totals");
        write(primary, report(8100, 8000, true, false, "\"nTBTTurnType\":201,\"nTBTDist\":260,"
                + "\"szTBTMainText\":\"인근 교차로\",\"szGoalName\":\"서울역\""));
        NavInfo approach = readNav(8200, 9200);
        check(approach.destinationApproach && "목적지 접근".equals(approach.turn)
                        && approach.turnM == 260 && "서울역".equals(approach.destinationName),
                "201 can arrive while the destination is still ahead");
        rich = new NavInfo.Builder(approach);
        rich.source = NavInfo.COMMA;
        rich.destinationName = "";
        check("서울역".equals(NavInfo.combine(rich.build(), approach).destinationName),
                "matching approach can use the stock destination name");
        rich.turnM = 900;
        check(NavInfo.combine(rich.build(), approach).destinationName.isEmpty(),
                "mismatched routes cannot reuse the stock destination name");

        String places = "\"nTBTTurnType\":13,\"nTBTDist\":280,\"szGoalName\":\"서울역\","
                + "\"vpPosPointLat\":37.5,\"vpPosPointLon\":127.0,\"szPosRoadName\":\"세종대로\","
                + "\"szTBTMainText\":\"시청교차로\"";
        write(primary, report(10100, 10000, true, false, places));
        NavInfo during = readNav(10200, 11200);
        check("서울역".equals(during.destinationName) && "세종대로".equals(during.road),
                "ordinary guidance carries the destination separately from current and upcoming place");
        check(during.withoutPose().road.isEmpty(), "a stale fix loses its current-place label");
        rich = new NavInfo.Builder(during);
        rich.source = NavInfo.COMMA;
        rich.destinationName = "";
        check("서울역".equals(NavInfo.combine(rich.build(), during).destinationName), "same ordinary maneuver shares destination");
        rich.turnM = 800;
        check(NavInfo.combine(rich.build(), during).destinationName.isEmpty(), "different ordinary maneuver cannot claim destination");
        rich.guidance = NavInfo.INACTIVE_GUIDANCE;
        rich.destinationName = "이전 목적지";
        check(rich.build().destinationName.isEmpty(), "explicit cancellation clears destination");
        write(primary, report(12100, 12000, true, false, "\"szGoalName\":\"낡은 이름\",\"nTBTTurnType\":-1"));
        check(readNav(12200, 13200).destinationName.isEmpty(), "name alone does not start a route");
        write(primary, report(14100, 14000, true, false, "\"szGoalName\":\"서울역\",\"nGoPosDist\":12300"));
        check("서울역".equals(readNav(14200, 15200).destinationName), "stock totals without a turn carry destination");
        write(primary, report(16100, 16000, true, false, places.replace("서울역", "용산역").replace("세종대로", "시청교차로")));
        NavInfo changed = readNav(16200, 17200);
        check(changed.position && changed.road.isEmpty() && "용산역".equals(changed.destinationName),
                "new destination replaces the previous one and the next intersection is not a current place");
        NavInfo.Builder far = new NavInfo.Builder(during);
        far.source = NavInfo.COMMA;
        far.road = "";
        far.setPose(35.18, 129.07, 1, 10);
        check(NavInfo.combine(far.build(), during).road.isEmpty(), "a separate fix cannot borrow the current street");
    }

    private void runCameraReports() throws IOException {
        String camera = "\"nRoadLimitSpeed\":60,\"nSdiType\":1,\"nSdiSpeedLimit\":30,\"nSdiDist\":800";
        write(primary, report(100, 0, true, true, camera));
        NavInfo raw = BridgeAddress.read(primary).navigation;
        check(raw.sdiM == 800 && raw.sdiLimitKph == 30 && raw.roadLimitKph == 60 && !raw.sdiControlTarget,
                "GRT status preserves posted speed, distance and road limit");
        write(primary, report(100, 0, true, true, "\"nRoadLimitSpeed\":60,\"nSdiType\":-1"));
        NavInfo roadOnly = BridgeAddress.read(primary).navigation;
        check(!roadOnly.sdiPresent && roadOnly.roadLimitKph == 60, "road sign survives camera clearance");
        String section = camera.replace("\"nSdiType\":1", "\"nSdiType\":4") + ",\"nSdiBlockType\":2";
        for (int avg : new int[]{0, 55, 255, -1}) {
            write(primary, report(100, 0, true, true, section + ",\"nSdiBlockAverageSpeed\":" + avg));
            NavInfo n = BridgeAddress.read(primary).navigation;
            check(n.sectionLimitKph == (avg == 55 ? 30 : -1), "GRT in-section average " + avg);
        }
        write(primary, report(10100, 0, true, true, section + ",\"nSdiBlockAverageSpeed\":55"));
        check(BridgeAddress.read(primary).navigation.sectionLimitKph < 0, "expired section observation");
    }

    private void run() throws IOException {
        String emulator = "10.0.2.2", car = "192.168.43.189";
        poll(0, 0, "");
        write(primary, record(0, emulator, true, true));
        poll(1000, 1000, emulator);
        write(primary, "{\"timestampMs\":" + (START + 1200));
        poll(2000, 2000, emulator);
        write(fallback, record(4000, car, true, true));
        poll(4200, 4200, car);
        write(primary, record(3500, emulator, true, true));
        poll(4400, 4400, car);
        write(primary, record(4500, car, true, false));
        poll(4600, 4600, "");
        write(primary, "");
        poll(4700, 4700, "");
        write(primary, record(5000, car, true, true));
        poll(5050, 5050, car);
        write(fallback, record(5000, emulator, false, true));
        poll(5100, 5100, "");
        write(fallback, record(6000, emulator, true, true));
        poll(6100, 6100, emulator);
        // Re-reading an unchanged status never extends either expiry deadline.
        poll(17500, 18500, emulator);
        poll(35100, 36101, "");
        poll(35200, 36200, "");
        write(primary, record(36000, car, true, true));
        poll(36500, 36500, car);
        poll(66001, 36550, "");
        write(primary, record(70000, car, true, true));
        write(fallback, record(99000, emulator, true, true));
        poll(70100, 37000, car);
        long next = 71000;
        for (String invalid : new String[]{"", "0.0.0.0", "127.0.0.1", "224.0.0.1", "255.255.255.255",
                "2.4.8.256", "10.00.2.2", "10.0.2.2:7000", "2.4.3", "example.org", "+10.0.2.2"}) {
            write(primary, record(next, invalid, true, true));
            poll(next, 38000 + (next - 71000), "");
            next += 150;
        }
        write(primary, record(next, car, true, true).replace("\"commaAlive\":true,", ""));
        poll(next, 40000, "");
        write(primary, record(next, car, true, true) + "garbage");
        poll(next, 40100, "");
        write(primary, record(next, car, true, true).replace("\"targets\"", "\"extra\":\"" +
                new String(new char[70000]).replace('\0', 'a') + "\", \"targets\""));
        poll(next, 40200, "");
        write(primary, record(next, car, true, true));
        poll(next, 40300, car);
        // A wall-clock correction cannot keep a formerly current status alive.
        poll(-86400000, 40400, "");
        write(primary, record(-86399000, car, true, true));
        poll(-86398900, 41400, car);
    }

    public static void main(String[] args) throws IOException {
        File dir = Files.createTempDirectory("tm-bridge-status-test").toFile();
        BridgeAddressTest tests = new BridgeAddressTest(dir);
        try {
            tests.run();
            new BridgeAddressTest(dir).runNavigation();
            new BridgeAddressTest(dir).runRouteDetails();
            tests.runCameraReports();
        } finally {
            Files.deleteIfExists(tests.primary.toPath());
            Files.deleteIfExists(tests.fallback.toPath());
            Files.deleteIfExists(dir.toPath());
        }
        System.out.println("PASS Android JSON bridge address, stock navigation, freshness and revocation");
    }
}
