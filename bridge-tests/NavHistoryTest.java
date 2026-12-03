package kr.carrot.tmwidget;

import android.content.SharedPreferences;
import java.lang.reflect.Proxy;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;

/** A new SharedPreferences handle over the same backing map represents a process restart. */
public final class NavHistoryTest {
    private static final long START = 1741234567000L, TICK = 100_000L;
    private static final class Prefs {
        final Map<String, String> values = new HashMap<>();
        int writes;

        SharedPreferences open() {
            return (SharedPreferences) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class[]{SharedPreferences.class}, (p, method, args) -> {
                switch (method.getName()) {
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    case "getString":
                        String key = (String) args[0];
                        return values.containsKey(key) ? values.get(key) : (String) args[1];
                    case "edit": return editor();
                    default: throw new AssertionError(method);
                }
            });
        }

        SharedPreferences.Editor editor() {
            Map<String, String> pending = new HashMap<>();
            return (SharedPreferences.Editor) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class[]{SharedPreferences.Editor.class}, (p, method, args) -> {
                if (method.getName().equals("putString")) { pending.put((String) args[0], (String) args[1]); return p; }
                if (method.getName().equals("apply")) { values.putAll(pending); writes++; return null; }
                throw new AssertionError(method);
            });
        }
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static int field(String label) {
        int index = Arrays.asList(NavHistory.LABELS).indexOf(label);
        check(index >= 0, label);
        return index;
    }

    private static void observe(SharedPreferences p, NavInfo comma, NavInfo grt, long offset) {
        NavHistory.observeAt(p, NavInfo.combine(comma, grt), comma, grt, START + offset, TICK + offset);
    }

    public static void main(String[] args) throws Exception {
        Prefs store = new Prefs();
        // A 2.2.1 row contains only the eleven merged applicability timestamps.
        JSONArray row = new JSONArray().put(START - 1000).put(START - 500);
        for (int i = 0; i < 11; i++) row.put(i == 3 ? START - 500 : 0);
        store.values.put(NavHistory.KEY, new JSONArray().put(row).toString());
        SharedPreferences p = store.open();
        int oldDistance = field("회전 지점 거리"), next = field("다다음 회전 안내"), nextM = field("다다음 회전 거리");
        NavHistory.Snapshot old = NavHistory.snapshot(p, TICK);
        check(!old.live && old.sessions.length == 1, "legacy history is not current");
        check(!old.sessions[0].tracksSources, "legacy session has no expanded coverage");
        check(old.sessions[0].fieldSeen(NavHistory.MERGED, oldDistance) == START - 500, "legacy field");
        check(old.sessions[0].fieldSeen(NavHistory.GRT, oldDistance) == 0, "no fabricated legacy provenance");
        NavHistory.recordFrameAt(p, 30, 33_000_000L, TICK);
        check(old.sessions[0].frames30 == 0 && store.writes == 0, "no frame session from an old record");

        NavInfo.Builder rich = new NavInfo.Builder();
        rich.source = NavInfo.COMMA;
        rich.nextTurn = "private subsequent turn";
        rich.turnLatitude = 37.56715; rich.turnLongitude = 126.97711; rich.routePointCount = 17;
        rich.remainingM = 12345; rich.roadLimitKph = 53; rich.sdiPresent = true; rich.sdiType = 16; rich.sdiM = 980; rich.sdiLimitKph = 42;
        NavInfo.Builder bridge = new NavInfo.Builder();
        bridge.source = NavInfo.BRIDGE;
        bridge.road = "private road name"; bridge.turn = "private primary turn";
        bridge.nextTurn = "private secondary turn"; bridge.nextTurnM = 650; bridge.remainingSec = 4578;
        NavInfo comma = rich.build(), grt = bridge.build();
        observe(p, comma, grt, 0);
        NavHistory.Snapshot both = NavHistory.snapshot(p, TICK);
        check(both.live && both.sourcePresent(NavHistory.COMMA) && both.sourcePresent(NavHistory.GRT), "both raw sources");
        check(both.fieldPresent(NavHistory.COMMA, next) && !both.fieldPresent(NavHistory.COMMA, nextM), "near/following distance must not be invented");
        check(both.fieldPresent(NavHistory.GRT, nextM), "raw GRT follow-up distance retained");
        check(!both.fieldPresent(NavHistory.MERGED, nextM), "source field can be received and excluded by merge");
        for (String label : new String[]{"목적지 남은 거리", "회전 지점 좌표", "경로 좌표 목록", "도로 제한 속도",
                                          "안전운전 안내", "안전운전 안내 거리", "안전운전 안내 제한 속도", "안전운전 안내 종류"}) {
            check(both.fieldPresent(NavHistory.COMMA, field(label)), label);
            check(!both.fieldPresent(NavHistory.GRT, field(label)), "wrong source for " + label);
        }
        check(both.fieldPresent(NavHistory.GRT, field("목적지 남은 시간")), "GRT remaining time");
        for (int i = 1; i <= 40; i++) observe(p, comma, grt, i * 20);
        check(store.writes == 1, "frequent reads do not write repeatedly");
        NavInfo.Builder heartbeat = new NavInfo.Builder(); heartbeat.source = NavInfo.COMMA;
        observe(p, heartbeat.build(), NavInfo.EMPTY, 1000);
        NavHistory.Snapshot cleared = NavHistory.snapshot(p, TICK + 1000);
        check(cleared.sourcePresent(NavHistory.COMMA) && !cleared.sourcePresent(NavHistory.GRT), "heartbeat and missing input");
        check(!cleared.fieldPresent(NavHistory.COMMA, next) && !cleared.fieldPresent(NavHistory.GRT, nextM), "expired fields cleared");
        check(cleared.sessions[0].sourceSeen(NavHistory.COMMA) == START + 1000 &&
              cleared.sessions[0].sourceSeen(NavHistory.GRT) == START + 800, "source-specific last confirmation");

        NavHistory.recordTunnelLoss(p, TunnelSignalDiagnostics.CHECKPOINT, 8500);
        NavHistory.recordTunnelLoss(p, TunnelSignalDiagnostics.INTERRUPTED, 9000);
        NavHistory.recordFrameAt(p, 30, 0, TICK + 1001);
        NavHistory.recordFrameAt(p, 20, 50_000_000L, TICK + 1051);
        NavHistory.recordFrameAt(p, 15, 70_000_000L, TICK + 1121);
        NavHistory.recordFrameAt(p, 99, 123_000_000L, TICK + 1121);
        store.values.put("mode", "sim");
        NavHistory.recordFrameAt(p, 30, 99_000_000L, TICK + 1160);
        NavInfo.Builder sim = new NavInfo.Builder(comma); sim.source = NavInfo.SIM;
        NavHistory.observeAt(p, sim.build(), comma, grt, START + 1170, TICK + 1170);
        store.values.put("mode", "auto");
        NavHistory.observeAt(p, sim.build(), NavInfo.EMPTY, NavInfo.EMPTY, START + 1300, TICK + 1300);
        NavHistory.recordFrameAt(p, 15, 80_000_000L, TICK + 4100);
        NavHistory.Snapshot stale = NavHistory.snapshot(p, TICK + 4100);
        check(!stale.live && !stale.sourcePresent(NavHistory.COMMA), "stale source not reported current");
        check(stale.sessions[0].frames30 == 1 && stale.sessions[0].frames20 == 1 && stale.sessions[0].frames15 == 1, "draw targets");
        check(stale.sessions[0].gaps == 2 && stale.sessions[0].totalGapUs == 120000, "only active drawn intervals");
        NavHistory.flush(p);
        String encoded = store.values.get(NavHistory.KEY);
        for (String secret : new String[]{"private", "37.56715", "126.97711", "12345,", "4578,", "650,"}) {
            check(!encoded.contains(secret), "navigation value persisted: " + secret);
        }
        SharedPreferences restarted = store.open();
        NavHistory.Snapshot loaded = NavHistory.snapshot(restarted, TICK + 5000);
        check(loaded.sessions[0].tunnelState == TunnelSignalDiagnostics.INTERRUPTED
                && loaded.sessions[0].tunnelLossMs == 9000, "tunnel duration and interruption survive restart");
        check(old.sessions[0].tunnelState == 0, "old sessions have no tunnel measurement");
        check(loaded.sessions[0].tracksSources, "updated session supports expanded coverage");
        check(!loaded.live && loaded.sessions[0].gaps == 2 && loaded.sessions[0].totalGapUs == 120000, "counters survive restart");
        check(loaded.sessions[0].sourceSeen(NavHistory.GRT) == START + 800 &&
              loaded.sessions[0].fieldSeen(NavHistory.GRT, nextM) == START + 800, "source history survives restart");
        check(new JSONArray(encoded).getJSONArray(0).getLong(5) == START - 500, "2.2.1 can still read its old field prefix");
        for (int i = 1; i <= 6; i++) observe(restarted, NavInfo.EMPTY, NavInfo.EMPTY, i * 900_000L + 1100);
        NavHistory.Snapshot limited = NavHistory.snapshot(restarted, TICK + 6 * 900_000L + 1100);
        check(limited.sessions.length == 5 && limited.sessions[4].start == START + 2 * 900_000L + 1100, "five-session limit");
        check(limited.sessions[0].gaps == 0 && limited.sessions[0].fieldSeen(NavHistory.COMMA, next) == 0, "new sessions start empty");
        relayCoverage();
        System.out.println("PASS legacy migration, source attribution, field expiry, privacy, bounded writes, live-only cadence, retention and carrotMan relay coverage");
    }

    /** 2.6.0 appends the carrotMan relay after the frame counters; 2.5.x readers stop at index 3. */
    private static void relayCoverage() {
        Prefs store = new Prefs();
        SharedPreferences p = store.open();
        NavInfo.Builder relay = new NavInfo.Builder();
        relay.source = NavInfo.CARROTMAN;
        relay.turn = "우측 분기";
        relay.turnClass = NavInfo.TURN_EXIT_RIGHT;
        relay.turnM = 120;
        relay.roadLimitKph = 50;
        NavInfo man = relay.build();
        NavHistory.observeAt(p, man, NavInfo.EMPTY, NavInfo.EMPTY, man, START, TICK);
        int turn = field("회전 안내"), limit = field("도로 제한 속도");
        NavHistory.Snapshot live = NavHistory.snapshot(p, TICK);
        check(live.sourcePresent(NavHistory.CARROTMAN) && live.fieldPresent(NavHistory.CARROTMAN, turn)
                && live.fieldPresent(NavHistory.CARROTMAN, limit), "relay reported current");
        check(!live.sourcePresent(NavHistory.COMMA) && !live.sourcePresent(NavHistory.GRT), "relay attributed separately");
        NavHistory.flush(p);
        NavHistory.Snapshot loaded = NavHistory.snapshot(store.open(), TICK + 5000);
        check(loaded.sessions[0].sourceSeen(NavHistory.CARROTMAN) == START
                && loaded.sessions[0].fieldSeen(NavHistory.CARROTMAN, turn) == START, "relay history survives restart");
        try {
            JSONArray extra = new JSONArray(store.values.get(NavHistory.KEY)).getJSONArray(0).getJSONArray(NavHistory.LEGACY_FIELDS + 2);
            check(extra.length() == 5 && extra.getJSONArray(3).length() == 5, "frame counters stay at index 3");
        } catch (org.json.JSONException bad) {
            throw new AssertionError(bad);
        }
    }
}
