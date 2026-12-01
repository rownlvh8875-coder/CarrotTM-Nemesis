package kr.carrot.tmwidget;

import android.content.SharedPreferences;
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
        if (settings != null && (connected || combined.source != 0)) {
            NavHistory.observe(settings, combined);
        }
        NavInfo nav = lanes.update(raw, combined, now, modelSample);
        RoadFrame road = motion.update(raw, now);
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

    void close() {
        if (settings != null) NavHistory.flush(settings);
        settings = null;
        if (automatic()) BridgeAddress.release();
        mode = "";
        host = "";
        port = 0;
        releaseClient();
    }

    private void releaseClient() {
        motion.reset();
        lanes.reset();
        lastRich = lastBridge = null;
        combined = NavInfo.EMPTY;
        lastRoad = lastScene = null;
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
    }
}
