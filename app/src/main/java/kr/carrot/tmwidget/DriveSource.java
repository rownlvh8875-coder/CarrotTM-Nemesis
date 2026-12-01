package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

/** One consumer of the shared bridge status reader and the shared telemetry socket. */
final class DriveSource {
    private String mode = "";
    private String host = "";
    private int port;
    private LiveClient client;
    private final MotionFilter motion = new MotionFilter();

    private final LaneEstimator lanes = new LaneEstimator();
    private SharedPreferences settings;
    private RoadFrame lastRoad, lastScene;
    private NavInfo lastRich, lastBridge, combined = NavInfo.EMPTY;
    private NavInfo recordedNav;
    private long nextHistoryUpdate;

    void update(SharedPreferences prefs) {
        settings = prefs;
        String selected = prefs.getString("mode", "auto");
        // A 1.0 live configuration keeps its manual settings for the direct-connect button.
        if (!"manual".equals(selected) && !"sim".equals(selected)) selected = "auto";
        if (!mode.equals(selected)) {
            releaseClient();
            host = "";
            port = 0;
            if ("auto".equals(mode)) BridgeAddress.release();
            mode = selected;
            if ("auto".equals(mode)) BridgeAddress.acquire();
        }
        String address = "manual".equals(mode) ? prefs.getString("host", "").trim()
                : "auto".equals(mode) ? BridgeAddress.host() : "";
        int selectedPort = prefs.getInt("port", 7000);
        if (!host.equals(address) || port != selectedPort) {
            releaseClient();
            host = address;
            port = selectedPort;
            if (!host.isEmpty() && port > 0 && port <= 65535) client = LivePool.acquire(host, port);
        }
    }

    boolean simulation() { return "sim".equals(mode); }
    boolean automatic() { return "auto".equals(mode); }
    String address() { return host; }

    RoadFrame frame() {
        if (simulation()) return SimFrames.at(SimClock.seconds());
        long now = SystemClock.elapsedRealtime();
        NavInfo rich = NavInfo.EMPTY;
        RoadFrame raw = null;
        long modelSample = 0;
        boolean connected = false;
        if (client != null) {
            synchronized (client) {
                raw = client.snapshot();
                modelSample = client.modelSample();
                rich = client.navigation();
                connected = client.connected();
            }
        }
        NavInfo bridge = automatic() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        if (rich != lastRich || bridge != lastBridge) {
            combined = NavInfo.combine(rich, bridge);
            lastRich = rich;
            lastBridge = bridge;
        }
        // The display may now run several times per telemetry packet. Publish each
        // navigation change to diagnostics at once, and a heartbeat when unchanged.
        if (connected || combined.source != 0) {
            if (settings != null && (recordedNav != combined || now >= nextHistoryUpdate)) {
                NavHistory.observe(settings, combined);
                recordedNav = combined;
                nextHistoryUpdate = now + 250;
            }
        } else {
            recordedNav = null;
        }
        NavInfo nav = lanes.update(raw, combined, now, modelSample);
        RoadFrame road = motion.update(raw, now, modelSample);
        if (!nav.hasDisplay()) {
            lastRoad = null;
            lastScene = null;
            return road;
        }
        if (lastScene != null && lastRoad == road && lastScene.nav.same(nav)) return lastScene;
        lastRoad = road;
        lastScene = road == null ? new RoadFrame() : new RoadFrame(road);
        lastScene.nav = nav;
        return lastScene;
    }

    String status() {
        if (simulation()) return "시뮬레이션";
        if (client != null) return client.status();
        if (automatic() && combined.hasDisplay()) return "순정 내비 수신 · 콤마 대기";
        return automatic() ? "CarrotNavi 주소 대기" : "콤마 주소 필요";
    }

    void close() { close(false); }

    void closeAfterViewChange(Context context) {
        if (client == null && !automatic()) {
            close(false);
            return;
        }
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        close(power != null && power.isScreenOn());
    }

    private void close(boolean handoff) {
        if (settings != null) NavHistory.flush(settings);
        settings = null;
        final LiveClient previous = client;
        final boolean bridgeLease = automatic();
        client = null;
        mode = "";
        host = "";
        port = 0;
        releaseClient();
        if (previous == null && !bridgeLease) return;
        if (!handoff) {
            releaseLeases(previous, bridgeLease);
            return;
        }
        // Android pauses the outgoing view before the incoming view acquires
        // its subscriptions. Hold the leases briefly, never a display frame.
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() { releaseLeases(previous, bridgeLease); }
        }, 750);
    }

    private static void releaseLeases(LiveClient previous, boolean bridgeLease) {
        if (previous != null) LivePool.release(previous);
        if (bridgeLease) BridgeAddress.release();
    }

    private void releaseClient() {
        motion.reset();
        lanes.reset();
        lastRich = lastBridge = recordedNav = null;
        combined = NavInfo.EMPTY;
        lastRoad = lastScene = null;
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
    }
}
