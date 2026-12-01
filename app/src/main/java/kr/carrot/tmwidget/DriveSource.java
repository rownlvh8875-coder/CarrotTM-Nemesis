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
    private final SceneryProjector projector = new SceneryProjector();
    private SimScenery demo;
    private final boolean compactPanel;
    private SharedPreferences settings;
    private RoadFrame lastRoad, lastScene;
    private NavInfo lastRich, lastBridge, combined = NavInfo.EMPTY;
    private NavInfo recordedNav;
    private long nextHistoryUpdate;

    DriveSource() { this(false); }

    DriveSource(boolean compactPanel) { this.compactPanel = compactPanel; }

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
        boolean sceneryOn = settings != null && settings.getBoolean("scenery_enabled", true);
        if (simulation()) {
            double seconds = SimClock.seconds();
            RoadFrame road = SimFrames.at(seconds);
            if (!sceneryOn) return compose(road, road.nav, Scenery.EMPTY);
            if (demo == null) demo = new SimScenery();
            // Cache the simulated streetscape between ticks on legacy RemoteViews hosts.
            // Road, guidance, lead and ego still use the current simulation time.
            double sceneryTime = compactPanel ? Math.floor(seconds * 4) * .25 : seconds;
            return compose(road, road.nav, demo.at(sceneryTime));
        }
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
        merge(rich, bridge);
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
        Scenery.Area area = sceneryOn && combined.position && !Float.isNaN(combined.headingDeg)
                ? SceneryStore.areaAt(combined.latitude, combined.longitude) : null;
        Scenery scenery = projector.project(area, combined.latitude, combined.longitude, combined.headingDeg);
        return compose(road, nav, scenery);
    }

    /** Read the pose at button-press time, including the original providers' expiry checks. */
    NavInfo navigationFix() {
        if (simulation()) return NavInfo.EMPTY;
        NavInfo rich = client != null ? client.navigation() : NavInfo.EMPTY;
        NavInfo bridge = automatic() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        return merge(rich, bridge);
    }

    private NavInfo merge(NavInfo rich, NavInfo bridge) {
        if (rich != lastRich || bridge != lastBridge) {
            combined = NavInfo.combine(rich, bridge);
            lastRich = rich;
            lastBridge = bridge;
        }
        return combined;
    }

    private RoadFrame compose(RoadFrame road, NavInfo nav, Scenery scenery) {
        if (scenery == Scenery.EMPTY && ((road != null && road.nav == nav)
                || (!nav.hasDisplay() && !nav.position))) {
            lastRoad = lastScene = null;
            return road;
        }
        if (lastScene != null && lastRoad == road && lastScene.scenery == scenery
                && lastScene.nav.same(nav)) return lastScene;
        lastRoad = road;
        lastScene = road == null ? new RoadFrame() : new RoadFrame(road);
        lastScene.nav = nav;
        lastScene.scenery = scenery;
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
