package kr.carrot.tmwidget;

import android.content.SharedPreferences;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONException;
import java.util.ArrayList;
import java.util.WeakHashMap;

/** Stores capability timestamps and aggregate draw intervals, without navigation field values. */
final class NavHistory {
    // The first eleven field positions are shared with records through 2.2.1. Append new fields.
    static final String[] LABELS = {
        "차량 위치", "도로명", "회전 안내", "회전 지점 거리", "교차로·분기점 거리",
        "신호등 안내", "신호등 거리", "신호 색상", "안내 차로 수", "추천 차로", "차로 안내 거리",
        "근거리 방면", "원거리 방면", "다다음 회전 안내", "다다음 회전 거리", "목적지 남은 거리",
        "목적지 남은 시간", "회전 지점 좌표", "경로 좌표 목록", "도로 제한 속도", "안전운전 안내",
        "안전운전 안내 거리", "안전운전 안내 제한 속도", "안전운전 안내 종류"
    };
    static final String KEY = "nav.history.v1";
    // CARROTMAN was appended in 2.6.0; older records simply have no entry for it.
    static final int MERGED = 0, COMMA = 1, GRT = 2, CARROTMAN = 3;
    private static final int SOURCES = 4;
    static final int LEGACY_FIELDS = 11;
    private static final int LIMIT = 5;
    private static final long SESSION_GAP = 15 * 60000L, CHECKPOINT = 60000L, LIVE_TIMEOUT = 3000L;
    private static final WeakHashMap<SharedPreferences, State> states = new WeakHashMap<SharedPreferences, State>();

    private NavHistory() {}

    static synchronized void observe(SharedPreferences prefs, NavInfo nav, NavInfo comma, NavInfo grt, NavInfo man) {
        observeAt(prefs, nav, comma, grt, man, System.currentTimeMillis(), SystemClock.elapsedRealtime());
    }

    static synchronized void observeAt(SharedPreferences prefs, NavInfo nav, NavInfo comma, NavInfo grt,
                                       long wall, long elapsed) {
        observeAt(prefs, nav, comma, grt, null, wall, elapsed);
    }

    static synchronized void observeAt(SharedPreferences prefs, NavInfo nav, NavInfo comma, NavInfo grt,
                                       NavInfo man, long wall, long elapsed) {
        if (nav == null || nav.source == NavInfo.SIM || "sim".equals(prefs.getString("mode", "auto"))) return;
        State state = get(prefs);
        Session latest = state.sessions.isEmpty() ? null : state.sessions.get(0);
        boolean newSession = latest == null || (state.lastPoll >= 0
                ? elapsed < state.lastPoll || elapsed - state.lastPoll >= SESSION_GAP
                : wall < latest.start || wall - latest.end >= SESSION_GAP);
        if (newSession) {
            latest = new Session(wall);
            state.sessions.add(0, latest);
            if (state.sessions.size() > LIMIT) state.sessions.remove(LIMIT);
        }
        latest.end = Math.max(latest.end, wall);
        latest.tracksSources = true;
        boolean changed = state.update(MERGED, capabilities(nav), latest);
        changed |= state.update(COMMA, comma != null && comma.source == NavInfo.COMMA ? capabilities(comma) : 0, latest);
        changed |= state.update(GRT, grt != null && grt.source == NavInfo.BRIDGE ? capabilities(grt) : 0, latest);
        changed |= state.update(CARROTMAN, man != null && man.source == NavInfo.CARROTMAN ? capabilities(man) : 0, latest);
        state.lastPoll = elapsed;
        state.dirty = true;
        // Always checkpoint the first observation of a field/source, even on a short drive.
        long sinceWrite = elapsed - state.lastWrite;
        if (newSession || state.firstSeen || sinceWrite >= CHECKPOINT || (changed && sinceWrite >= 5000)) {
            store(prefs, state);
        }
    }

    // Bit 0 marks a fresh source heartbeat; bit i+1 marks one available field.
    private static int capabilities(NavInfo n) {
        if (n.source == 0 || n.source == NavInfo.SIM) return 0;
        int m = 1;
        if (n.position) m |= 1 << 1;
        if (!n.road.isEmpty()) m |= 1 << 2;
        if (!n.turn.isEmpty()) m |= 1 << 3;
        if (n.turnM >= 0) m |= 1 << 4;
        if (n.junctionM >= 0) m |= 1 << 5;
        if (n.signalPresent) m |= 1 << 6;
        if (n.signalM >= 0) m |= 1 << 7;
        if (n.lampKnown) m |= 1 << 8;
        if (n.guideCount > 0) m |= 1 << 9;
        if (n.recommendedMask != 0) m |= 1 << 10;
        if (n.laneM >= 0) m |= 1 << 11;
        if (!n.nearDirection.isEmpty()) m |= 1 << 12;
        if (!n.farDirection.isEmpty()) m |= 1 << 13;
        if (!n.nextTurn.isEmpty()) m |= 1 << 14;
        if (n.nextTurnM >= 0) m |= 1 << 15;
        if (n.remainingM > 0) m |= 1 << 16;
        if (n.remainingSec > 0) m |= 1 << 17;
        if (n.turnPoint) m |= 1 << 18;
        if (n.routePointCount >= 2) m |= 1 << 19;
        if (n.roadLimitKph > 0) m |= 1 << 20;
        if (n.sdiPresent) m |= 1 << 21;
        if (n.sdiM >= 0) m |= 1 << 22;
        if (n.sdiLimitKph > 0) m |= 1 << 23;
        if (n.sdiType >= 0) m |= 1 << 24;
        return m;
    }

    static void recordFrame(SharedPreferences prefs, int targetFps, long activeGapNanos) {
        recordFrameAt(prefs, targetFps, activeGapNanos, SystemClock.elapsedRealtime());
    }

    static synchronized void recordFrameAt(SharedPreferences prefs, int targetFps, long activeGapNanos, long elapsed) {
        State state = states.get(prefs);
        if (state == null || !state.isLive(elapsed) || "sim".equals(prefs.getString("mode", "auto"))) return;
        Session session = state.sessions.get(0);
        switch (targetFps) {
            case 30: session.frames30++; break;
            case 20: session.frames20++; break;
            case 15: session.frames15++; break;
            default: return;
        }
        if (activeGapNanos > 0 && activeGapNanos < SESSION_GAP * 1000000L) {
            session.gaps++;
            session.totalGapUs += activeGapNanos / 1000;
        }
        state.dirty = true;
        // The normal telemetry checkpoint and the final view release persist these counters.
    }

    static synchronized void recordTunnelLoss(SharedPreferences prefs, int status, long ms) {
        if (prefs == null || !TunnelSignalDiagnostics.validState(status) || ms < 0) return;
        State state = states.get(prefs);
        if (state == null || state.lastPoll < 0 || state.sessions.isEmpty()) return;
        Session session = state.sessions.get(0);
        session.tunnelState = status;
        session.tunnelLossMs = ms;
        store(prefs, state);
    }

    static synchronized void flush(SharedPreferences prefs) {
        State state = states.get(prefs);
        if (state != null && state.dirty) store(prefs, state);
    }

    static synchronized Snapshot snapshot(SharedPreferences prefs, long elapsed) {
        State state = get(prefs);
        boolean live = state.isLive(elapsed) && !"sim".equals(prefs.getString("mode", "auto"));
        Session[] sessions = new Session[state.sessions.size()];
        for (int i = 0; i < sessions.length; i++) sessions[i] = new Session(state.sessions.get(i));
        return new Snapshot(live, live ? state.current.clone() : new int[SOURCES], sessions);
    }

    static final class Snapshot {
        final boolean live;
        private final int[] current;
        final Session[] sessions;
        Snapshot(boolean live, int[] current, Session[] sessions) {
            this.live = live;
            this.current = current;
            this.sessions = sessions;
        }
        boolean sourcePresent(int source) { return (current[source] & 1) != 0; }
        boolean fieldPresent(int source, int field) { return (current[source] & (1 << (field + 1))) != 0; }
    }

    static final class Session {
        final long start;
        boolean tracksSources;
        long end, frames30, frames20, frames15, gaps, totalGapUs;
        int tunnelState;
        long tunnelLossMs;
        private final long[][] seen = new long[SOURCES][LABELS.length + 1];
        Session(long start) { this.start = start; end = start; }
        Session(Session from) {
            this(from.start);
            end = from.end;
            tunnelState = from.tunnelState;
            tunnelLossMs = from.tunnelLossMs;
            tracksSources = from.tracksSources;
            frames30 = from.frames30; frames20 = from.frames20; frames15 = from.frames15;
            gaps = from.gaps; totalGapUs = from.totalGapUs;
            for (int i = 0; i < seen.length; i++) System.arraycopy(from.seen[i], 0, seen[i], 0, seen[i].length);
        }
        long sourceSeen(int source) { return seen[source][0]; }
        long fieldSeen(int source, int field) { return seen[source][field + 1]; }
    }

    private static final class State {
        final ArrayList<Session> sessions = new ArrayList<Session>();
        final int[] current = new int[SOURCES];
        long lastPoll = -1, lastWrite;
        boolean dirty, firstSeen;
        boolean isLive(long elapsed) {
            return lastPoll >= 0 && elapsed >= lastPoll && elapsed - lastPoll <= LIVE_TIMEOUT;
        }
        boolean update(int source, int mask, Session session) {
            for (int bits = mask; bits != 0; bits &= bits - 1) {
                int slot = Integer.numberOfTrailingZeros(bits);
                if (session.seen[source][slot] == 0) firstSeen = true;
                session.seen[source][slot] = session.end;
            }
            boolean changed = current[source] != mask;
            current[source] = mask;
            return changed;
        }
    }

    private static State get(SharedPreferences prefs) {
        State state = states.get(prefs);
        if (state != null) return state;
        state = new State();
        states.put(prefs, state);
        String encoded = prefs.getString(KEY, "");
        if (encoded.isEmpty()) return state;
        try {
            JSONArray list = new JSONArray(encoded);
            for (int i = 0; i < Math.min(list.length(), LIMIT); i++) {
                JSONArray row = list.optJSONArray(i);
                if (row == null) continue;
                long start = row.optLong(0), end = row.optLong(1);
                if (start <= 0 || end < start) continue;
                Session session = new Session(start);
                session.end = end;
                for (int field = 0; field < LEGACY_FIELDS; field++) {
                    session.seen[MERGED][field + 1] = timestamp(row.optLong(field + 2), session);
                }
                JSONArray extra = row.optJSONArray(LEGACY_FIELDS + 2);
                if (extra != null) {
                    session.tracksSources = true;
                    for (int source = MERGED; source <= GRT; source++) {
                        JSONArray data = extra.optJSONArray(source);
                        if (data == null) continue;
                        int first = source == MERGED ? LEGACY_FIELDS + 1 : 0;
                        for (int j = first; j < session.seen[source].length; j++) {
                            session.seen[source][j] = timestamp(data.optLong(j - first), session);
                        }
                    }
                    JSONArray relay = extra.optJSONArray(4);
                    if (relay != null) {
                        for (int j = 0; j < session.seen[CARROTMAN].length; j++) {
                            session.seen[CARROTMAN][j] = timestamp(relay.optLong(j), session);
                        }
                    }
                    JSONArray tunnel = extra.optJSONArray(5);
                    if (tunnel != null && TunnelSignalDiagnostics.validState(tunnel.optInt(0))
                            && tunnel.optLong(1, -1) >= 0) {
                        session.tunnelState = tunnel.optInt(0);
                        session.tunnelLossMs = tunnel.optLong(1);
                    }
                    JSONArray frames = extra.optJSONArray(3);
                    if (frames != null) {
                        session.frames30 = Math.max(0, frames.optLong(0));
                        session.frames20 = Math.max(0, frames.optLong(1));
                        session.frames15 = Math.max(0, frames.optLong(2));
                        session.gaps = Math.max(0, frames.optLong(3));
                        session.totalGapUs = Math.max(0, frames.optLong(4));
                    }
                }
                state.sessions.add(session);
            }
        } catch (JSONException ignored) {
            // A corrupt payload must not prevent the next connection from being recorded.
        }
        return state;
    }

    private static long timestamp(long time, Session session) {
        return time >= session.start && time <= session.end ? time : 0;
    }

    private static void store(SharedPreferences prefs, State state) {
        JSONArray list = new JSONArray();
        for (Session s : state.sessions) {
            JSONArray row = new JSONArray().put(s.start).put(s.end);
            for (int i = 0; i < LEGACY_FIELDS; i++) row.put(s.fieldSeen(MERGED, i));
            list.put(row);
            if (!s.tracksSources) continue;
            // Leave the old flat prefix intact for both upgrades and downgrades.
            JSONArray extra = new JSONArray();
            for (int source = MERGED; source <= GRT; source++) {
                JSONArray fields = new JSONArray();
                int first = source == MERGED ? LEGACY_FIELDS + 1 : 0;
                for (int j = first; j < s.seen[source].length; j++) fields.put(s.seen[source][j]);
                extra.put(fields);
            }
            extra.put(new JSONArray().put(s.frames30).put(s.frames20).put(s.frames15).put(s.gaps).put(s.totalGapUs));
            // Index 4, after the frame counters, so 2.5.x readers ignore it.
            JSONArray relay = new JSONArray();
            for (int j = 0; j < s.seen[CARROTMAN].length; j++) relay.put(s.seen[CARROTMAN][j]);
            extra.put(relay);
            if (s.tunnelState != 0) extra.put(new JSONArray().put(s.tunnelState).put(s.tunnelLossMs));
            row.put(extra);
        }
        prefs.edit().putString(KEY, list.toString()).apply();
        state.lastWrite = state.lastPoll;
        state.dirty = false;
        state.firstSeen = false;
    }
}
