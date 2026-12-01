package kr.carrot.tmwidget;

import android.content.SharedPreferences;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONException;
import java.util.ArrayList;
import java.util.WeakHashMap;

/** Per-live-session capability timestamps. No field values, positions or addresses are stored. */
final class NavHistory {
    // Indices are part of the on-disk format. Add future fields after the existing ones.
    static final String[] LABELS = {
        "차량 위치", "도로명", "회전 안내", "회전 지점 거리", "교차로·분기점 거리",
        "신호등 안내", "신호등 거리", "신호 색상", "안내 차로 수", "추천 차로", "차로 안내 거리"
    };
    static final String KEY = "nav.history.v1";
    private static final int LIMIT = 5;
    private static final long SESSION_GAP = 15 * 60000L;
    private static final long CHECKPOINT = 60000L;
    private static final long LIVE_TIMEOUT = 3000L;
    private static final WeakHashMap<SharedPreferences, State> states =
            new WeakHashMap<SharedPreferences, State>();

    private NavHistory() {}

    static synchronized void observe(SharedPreferences prefs, NavInfo nav) {
        observeAt(prefs, nav, System.currentTimeMillis(), SystemClock.elapsedRealtime());
    }

    static synchronized void observeAt(SharedPreferences prefs, NavInfo nav, long wall, long elapsed) {
        if (nav == null || nav.source == NavInfo.SIM || "sim".equals(prefs.getString("mode", "auto"))) return;
        int mask = 0;
        if (nav.position) mask |= 1;
        if (nav.road != null && !nav.road.isEmpty()) mask |= 1 << 1;
        if (nav.turn != null && !nav.turn.isEmpty()) mask |= 1 << 2;
        if (nav.turnM >= 0) mask |= 1 << 3;
        if (nav.junctionM >= 0) mask |= 1 << 4;
        if (nav.signalPresent) mask |= 1 << 5;
        if (nav.signalM >= 0) mask |= 1 << 6;
        if (nav.lampKnown) mask |= 1 << 7;
        if (nav.guideCount > 0) mask |= 1 << 8;
        if (nav.recommendedMask != 0) mask |= 1 << 9;
        if (nav.laneM >= 0) mask |= 1 << 10;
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
        boolean firstField = false;
        latest.end = Math.max(latest.end, wall);
        for (int i = 0; i < LABELS.length; i++) {
            if ((mask & (1 << i)) == 0) continue;
            if (latest.seen[i] == 0) firstField = true;
            latest.seen[i] = latest.end;
        }
        boolean dropped = (state.currentMask & ~mask) != 0;
        state.lastPoll = elapsed;
        state.currentMask = mask;
        state.dirty = true;
        long sinceWrite = elapsed - state.lastWrite;
        if (newSession || firstField || sinceWrite >= CHECKPOINT || (dropped && sinceWrite >= 5000)) {
            store(prefs, state);
        }
    }

    /** Optional final checkpoint when the app releases a display. */
    static synchronized void flush(SharedPreferences prefs) {
        State state = states.get(prefs);
        if (state != null && state.dirty) store(prefs, state);
    }

    static synchronized Snapshot snapshot(SharedPreferences prefs, long elapsed) {
        State state = get(prefs);
        long age = elapsed - state.lastPoll;
        boolean live = state.lastPoll >= 0 && age >= 0 && age <= LIVE_TIMEOUT
                && !"sim".equals(prefs.getString("mode", "auto"));
        Session[] sessions = new Session[state.sessions.size()];
        for (int i = 0; i < sessions.length; i++) {
            Session from = state.sessions.get(i);
            Session copy = new Session(from.start);
            copy.end = from.end;
            System.arraycopy(from.seen, 0, copy.seen, 0, copy.seen.length);
            sessions[i] = copy;
        }
        return new Snapshot(live, live ? state.currentMask : 0, sessions);
    }

    static final class Snapshot {
        final boolean live;
        final int currentMask;
        final Session[] sessions;
        Snapshot(boolean live, int currentMask, Session[] sessions) {
            this.live = live;
            this.currentMask = currentMask;
            this.sessions = sessions;
        }
    }

    static final class Session {
        final long start;
        long end;
        final long[] seen = new long[LABELS.length];
        Session(long start) { this.start = start; end = start; }
    }

    private static final class State {
        final ArrayList<Session> sessions = new ArrayList<Session>();
        long lastPoll = -1, lastWrite;
        int currentMask;
        boolean dirty;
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
                for (int field = 0; field < LABELS.length; field++) {
                    long seen = row.optLong(field + 2);
                    if (seen >= start && seen <= end) session.seen[field] = seen;
                }
                state.sessions.add(session);
            }
        } catch (JSONException ignored) {
            // An incompatible old value must not prevent new drives from being recorded.
        }
        return state;
    }

    private static void store(SharedPreferences prefs, State state) {
        JSONArray list = new JSONArray();
        for (Session session : state.sessions) {
            JSONArray row = new JSONArray().put(session.start).put(session.end);
            for (long seen : session.seen) row.put(seen);
            list.put(row);
        }
        prefs.edit().putString(KEY, list.toString()).apply();
        state.lastWrite = state.lastPoll;
        state.dirty = false;
    }
}
