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
    private SharedPreferences settings;
    private RoadFrame lastRoad, lastScene;
    private NavInfo lastRich, lastBridge, combined = NavInfo.EMPTY;
    private NavInfo relayBridge, relayMan, relayed = NavInfo.EMPTY;
    private NavInfo recordedNav;
    private NavInfo recordedRich, recordedBridge, recordedMan;
    private long nextHistoryUpdate;
    private final TurnCountdown countdown = new TurnCountdown();
    private final GuidanceDisplay guidance = new GuidanceDisplay();

    void update(SharedPreferences prefs) {
        settings = prefs;
        String selected = prefs.getString("mode", "auto");
        // A 1.0 live configuration keeps its manual settings for the direct-connect button.
        if (!"manual".equals(selected) && !"sim".equals(selected)) selected = "auto";
        if (!mode.equals(selected)) {
            countdown.reset();
            guidance.reset();
            releaseClient();
            host = "";
            port = 0;
            boolean hadBridge = usesBridge();
            mode = selected;
            if (hadBridge && !usesBridge()) BridgeAddress.release();
            if (!hadBridge && usesBridge()) BridgeAddress.acquire();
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
    int carSignalStatus() {
        return client == null ? CompactParser.SIGNALS_WAITING : client.carSignalStatus();
    }
    boolean automatic() { return "auto".equals(mode); }
    String address() { return host; }

    private boolean usesBridge() { return automatic() || "manual".equals(mode); }

    RoadFrame frame() {
        boolean sceneryOn = settings != null && settings.getBoolean("scenery_enabled", true);
        long now = SystemClock.elapsedRealtime();
        if (simulation()) {
            double seconds = SimClock.seconds();
            RoadFrame road = SimFrames.at(seconds);
            int state = guidance.update(road.nav, -1, now);
            if (!sceneryOn) return compose(road, road.nav, Scenery.EMPTY, -1, state);
            if (demo == null) demo = new SimScenery();
            return compose(road, road.nav, demo.at(seconds), -1, state);
        }
        NavInfo rich = NavInfo.EMPTY, man = NavInfo.EMPTY;
        RoadFrame raw = null;
        long modelSample = 0;
        boolean connected = false;
        if (client != null) {
            synchronized (client) {
                raw = client.snapshot();
                modelSample = client.modelSample();
                rich = client.navigation();
                man = client.carrotManNavigation();
                connected = client.connected();
            }
        }
        NavInfo bridge = usesBridge() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        NavInfo grtView = relay(bridge, man);
        merge(rich, grtView);
        // The display may now run several times per telemetry packet. Publish each
        // navigation change to diagnostics at once, and a heartbeat when unchanged.
        if (connected || combined.source != 0) {
            if (settings != null && (recordedNav != combined || recordedRich != rich || recordedBridge != bridge
                    || recordedMan != man || now >= nextHistoryUpdate)) {
                NavHistory.observe(settings, combined, rich, bridge, man);
                recordedNav = combined;
                recordedRich = rich;
                recordedBridge = bridge;
                recordedMan = man;
                nextHistoryUpdate = now + 250;
            }
        } else {
            recordedNav = recordedRich = recordedBridge = recordedMan = null;
        }
        NavInfo nav = lanes.update(raw, combined, now, modelSample);
        RoadFrame road = motion.update(raw, now, modelSample);
        Scenery.Area area = sceneryOn && combined.position && !Float.isNaN(combined.headingDeg)
                ? SceneryStore.areaAt(combined.latitude, combined.longitude) : null;
        Scenery scenery = projector.project(area, combined.latitude, combined.longitude, combined.headingDeg);
        NavInfo timing = rich.turn.isEmpty() ? grtView : rich;
        int displayed = countdown.sample(!nav.suppressManeuver && nav.turnM == timing.turnM && nav.turn.equals(timing.turn)
                ? timing : NavInfo.EMPTY, road == null ? -1 : road.speedKph, now);
        int displayTurn = displayed == nav.turnM ? -1 : displayed;
        return compose(road, nav, scenery, displayTurn, guidance.update(nav, displayTurn, now));
    }

    /** Read the pose at button-press time, including the original providers' expiry checks. */
    NavInfo navigationFix() {
        if (simulation()) return NavInfo.EMPTY;
        NavInfo rich = client != null ? client.navigation() : NavInfo.EMPTY;
        NavInfo man = client != null ? client.carrotManNavigation() : NavInfo.EMPTY;
        NavInfo bridge = usesBridge() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        return merge(rich, relay(bridge, man));
    }

    private NavInfo relay(NavInfo bridge, NavInfo man) {
        if (bridge != relayBridge || man != relayMan) {
            relayed = NavInfo.relay(bridge, man);
            relayBridge = bridge;
            relayMan = man;
        }
        return relayed;
    }

    private NavInfo merge(NavInfo rich, NavInfo bridge) {
        if (rich != lastRich || bridge != lastBridge) {
            combined = NavInfo.combine(rich, bridge);
            lastRich = rich;
            lastBridge = bridge;
        }
        return combined;
    }

    private RoadFrame compose(RoadFrame road, NavInfo nav, Scenery scenery, int displayedTurn, int state) {
        NavInfo heldCard = guidance.heldCard();
        if (state == GuidanceDisplay.HOLD) displayedTurn = guidance.heldTurnM();
        if (state == GuidanceDisplay.WAITING && displayedTurn < 0 && scenery == Scenery.EMPTY && ((road != null && road.nav == nav)
                || (!nav.hasDisplay() && !nav.position))) {
            lastRoad = lastScene = null;
            return road;
        }
        if (lastScene != null && lastRoad == road && lastScene.scenery == scenery && lastScene.displayTurnM == displayedTurn
                && lastScene.guidanceState == state && lastScene.heldCard == heldCard && lastScene.nav.same(nav)) return lastScene;
        lastRoad = road;
        lastScene = road == null ? new RoadFrame() : new RoadFrame(road);
        lastScene.nav = nav;
        lastScene.scenery = scenery;
        lastScene.displayTurnM = displayedTurn;
        lastScene.guidanceState = state;
        lastScene.heldCard = heldCard;
        return lastScene;
    }

    String status() {
        if (simulation()) return "시뮬레이션";
        if (client != null) return client.status();
        if (usesBridge() && combined.hasDisplay()) return "순정 내비 수신 · 콤마 대기";
        return automatic() ? "CarrotNavi 주소 대기" : "콤마 주소 필요";
    }

    void close() { close(false); }

    void closeAfterViewChange(Context context) {
        if (client == null && !usesBridge()) {
            close(false);
            return;
        }
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        close(power != null && power.isScreenOn());
    }

    private void close(boolean handoff) {
        if (settings != null) NavHistory.flush(settings);
        settings = null;
        countdown.reset();
        final LiveClient previous = client;
        final boolean bridgeLease = usesBridge();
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
        relayBridge = relayMan = null;
        combined = relayed = NavInfo.EMPTY;
        lastRoad = lastScene = null;
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
    }
}
