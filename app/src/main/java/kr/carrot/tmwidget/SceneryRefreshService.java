package kr.carrot.tmwidget;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import okhttp3.Call;

/** One bounded, cancellable refresh attempt per eligible HMG parking event. */
public final class SceneryRefreshService extends Service {
    static final String OPT_IN = "scenery_home_refresh";
    static final String LAST_RESULT = "scenery_home_result";
    private static final String LAST_REQUEST = "scenery_home_attempt_ms";
    private static final long RETRY_MS = TimeUnit.HOURS.toMillis(1);
    private static final long SESSION_MS = TimeUnit.MINUTES.toMillis(5);
    private static volatile Session current;
    private Session owned;
    private int latestStartId;

    static void startIfEnabled(Context context) {
        if (settings(context).getBoolean(OPT_IN, false))
            context.startService(new Intent(context, SceneryRefreshService.class));
    }

    static void stop(Context context) {
        Session session = current;
        if (session != null) session.cancel();
        context.stopService(new Intent(context, SceneryRefreshService.class));
    }

    private static SharedPreferences settings(Context c) {
        return c.getSharedPreferences("widget", MODE_PRIVATE);
    }

    static String status(SharedPreferences prefs) {
        Session s = current;
        return s != null && !s.cancelled ? s.stage : prefs.getString(LAST_RESULT, "다음 주차 때 확인합니다.");
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        latestStartId = startId;
        if (!settings(this).getBoolean(OPT_IN,false)) stopSelf(startId);
        else if (owned == null || owned.cancelled) {
            owned = new Session();
            current = owned;
            owned.start();
        }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        if (owned != null) owned.cancel();
        if (current == owned) current = null;
        super.onDestroy();
    }

    private final class Session extends Thread implements SceneryStore.RefreshGuard, ParkedRefreshGate.State {
        private final SharedPreferences prefs = settings(SceneryRefreshService.this);
        private final long started = SystemClock.elapsedRealtime();
        volatile boolean cancelled;
        volatile String stage = "저장 구역 확인 중";
        private volatile Call activeCall;
        private Thread monitor;

        Session() { super("parked-map-refresh"); }

        void cancel() {
            cancelled = true;
            Call call = activeCall;
            if (call != null) call.cancel();
            interrupt();
        }

        @Override public boolean enabled() {
            return !cancelled && prefs.getBoolean(OPT_IN,false)
                    && SystemClock.elapsedRealtime() - started < SESSION_MS;
        }

        @Override public boolean parked() throws IOException {
            return "1".equals(HmgRead.vehicle("parked").get("parked"));
        }

        @Override public boolean homeWifi() { return HmgRead.homeWifiUp(); }
        @Override public long elapsed() { return SystemClock.elapsedRealtime(); }
        @Override public void pause(long ms) throws InterruptedException { Thread.sleep(ms); }
        @Override public void check() throws IOException { ParkedRefreshGate.requireHome(this); }

        private void watchConnection() {
            monitor = new Thread(new Runnable() {
                @Override public void run() {
                    try {
                        while (!cancelled && !Thread.currentThread().isInterrupted()) {
                            Thread.sleep(2000);
                            check();
                        }
                    } catch (InterruptedException finished) {
                        // The worker finished or the service stopped.
                    } catch (IOException | RuntimeException lost) {
                        cancel();
                    }
                }
            }, "parked-map-connection");
            monitor.setDaemon(true);
            monitor.start();
        }

        private void refresh() throws IOException, InterruptedException {
            long now = System.currentTimeMillis();
            SceneryStore.Entry[] due = SceneryStore.due(SceneryRefreshService.this,now);
            if (due.length == 0 || !enabled()) return;
            long attempted = prefs.getLong(LAST_REQUEST,0);
            if (attempted > 0 && now >= attempted && now - attempted < RETRY_MS) return;
            stage = "등록한 홈 Wi-Fi 연결 대기 중";
            if (!ParkedRefreshGate.awaitHome(this)) return;
            check();
            watchConnection();
            int saved = 0, failed = 0;
            for (int i=0; i<due.length; i++) {
                if (i>0) Thread.sleep(2000);
                check();
                MapTileIO.Box bounds = due[i].bounds();
                stage = "저장 구역 갱신 중 · " + (i+1) + "/" + due.length;
                try {
                    activeCall = SceneryStore.request(SceneryRefreshService.this,bounds,true);
                    check();
                    if (i==0) prefs.edit().putLong(LAST_REQUEST,System.currentTimeMillis()).apply();
                    MapTileIO.Tile tile = SceneryStore.fetch(activeCall,bounds);
                    if (SceneryStore.refresh(SceneryRefreshService.this,due[i],tile,this)) saved++;
                } catch (SceneryStore.ServerUnavailable unavailable) {
                    failed++;
                    break;
                } catch (IOException badTile) {
                    check();
                    failed++;
                } finally {
                    activeCall = null;
                }
            }
            if (enabled()) prefs.edit().putString(LAST_RESULT, "최근 자동 갱신 " + saved + "곳"
                    + (failed > 0 ? " · 실패 " + failed + "곳, 기존 지도 유지" : "")).apply();
        }

        @Override public void run() {
            SceneryStore.beginRefresh();
            try {
                refresh();
            } catch (InterruptedException | IOException | RuntimeException unavailable) {
                if (!cancelled && enabled()) prefs.edit().putString(LAST_RESULT,
                        "자동 갱신 대기 · 주차 상태와 홈 Wi-Fi를 확인하세요.").apply();
            } finally {
                SceneryStore.endRefresh();
                if (monitor != null) monitor.interrupt();
                new Handler(Looper.getMainLooper()).post(new Runnable() {
                    @Override public void run() {
                        if (current == Session.this) current = null;
                        if (owned == Session.this) {
                            owned = null;
                            stopSelf(latestStartId);
                        }
                    }
                });
            }
        }
    }
}
