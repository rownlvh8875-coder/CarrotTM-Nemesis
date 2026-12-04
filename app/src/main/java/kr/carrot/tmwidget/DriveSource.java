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
    private final DriveFrames frames = new DriveFrames();
    private final Context context;
    private final boolean drivesMap;
    private boolean streaming;
    private ReplayPlayback replay;
    private String session = "";
    private int replayStart;
    private final HdLaneOverlay hdLanes;
    private RoadFrame lastReplayFrame, lastReplayScene;
    private Scenery.Area passageAnchorArea;
    private final Scenery.PassageGap passageGap = new Scenery.PassageGap();
    private final TunnelSignalDiagnostics tunnelSignal = new TunnelSignalDiagnostics();
    private boolean independentTunnelAnchor;
    private SceneryProjector projector;
    private SimScenery demo;
    private SharedPreferences settings;
    private NavInfo combined = NavInfo.EMPTY;
    private NavInfo recordedNav;
    private NavInfo recordedRich, recordedBridge, recordedMan;
    private long nextHistoryUpdate;

    DriveSource(final Context context, boolean drivesMap) {
        this.context = context;
        this.drivesMap = drivesMap;
        hdLanes = new HdLaneOverlay(new HdLaneOverlay.Tiles() {
            public HdLaneTile at(double lat, double lon) { return HdLaneStore.at(context, lat, lon); }
        });
    }

    void update(SharedPreferences prefs) {
        settings = prefs;
        String selected = prefs.getString("mode", "auto");
        boolean enable = !"sim".equals(selected) && prefs.getBoolean("scenery_enabled", true)
                && prefs.getBoolean(DrivingScenery.OPTION, false);
        if (streaming && !enable && drivesMap) DrivingScenery.shared.pause();
        streaming = enable;
        // A 1.0 live configuration keeps its manual settings for the direct-connect button.
        if (!"manual".equals(selected) && !"sim".equals(selected)) selected = "auto";
        if (!mode.equals(selected)) {
            resetPassage();
            closeReplay();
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
        String choice = simulation() ? prefs.getString("replay_session", "") : "";
        int start = prefs.getInt("replay_start", 0);
        int rate = prefs.getInt("replay_rate", 1);
        if (!session.equals(choice) || start != replayStart) {
            closeReplay();
            frames.reset();
            session = choice;
            replayStart = start;
            if (!choice.isEmpty()) replay = new ReplayPlayback(context, choice, rate);
        }
        if (replay != null) replay.setRate(rate);
    }

    boolean simulation() { return "sim".equals(mode); }
    long replayTime() { return replay == null ? -1 : replay.sampledTime(); }
    Object motionSource() {
        if (replay != null) return replay;
        return simulation() ? this : client;
    }

    long replayWallTime() { return replay == null ? -1 : replay.sampledWallTime(); }
    boolean replaying() { return replay != null; }
    HdLaneMatch.Result hdLanes() { return hdLanes.result(); }
    int carSignalStatus() {
        return client == null ? CompactParser.SIGNALS_WAITING : client.carSignalStatus();
    }
    String surveyStatus() { return client == null ? CompactSurvey.WAITING : client.surveyStatus(); }

    boolean automatic() { return "auto".equals(mode); }
    String address() { return host; }

    private boolean usesBridge() { return automatic() || "manual".equals(mode); }

    RoadFrame frame() {
        boolean sceneryOn = settings != null && settings.getBoolean("scenery_enabled", true);
        long now = SystemClock.elapsedRealtime();
        if (replay != null) return replayFrame(sceneryOn);
        if (simulation()) {
            double seconds = SimClock.seconds();
            RoadFrame road = SimFrames.at(seconds);
            if (sceneryOn && demo == null) demo = new SimScenery();
            return frames.simulation(road, sceneryOn ? demo.at(seconds) : Scenery.EMPTY, now);
        }
        NavInfo rich = NavInfo.EMPTY, man = NavInfo.EMPTY;
        RoadFrame raw = null;
        long modelSample = 0;
        Scenery.Odometry tunnelMotion = null;
        float yawRate = Float.NaN;
        boolean connected = false;
        if (client != null) {
            synchronized (client) {
                raw = client.snapshot();
                modelSample = client.modelSample();
                if (sceneryOn) {
                    tunnelMotion = client.tunnelMotion();
                    yawRate = client.tunnelYawRate();
                }
                rich = client.navigation();
                man = client.carrotManNavigation();
                connected = client.connected();
            }
        }
        NavInfo bridge = usesBridge() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        combined = frames.navigation(rich, bridge, man);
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
        boolean hasPose = combined.usableSceneryPose(independentTunnelAnchor);
        if (streaming && drivesMap && hasPose) {
            DrivingScenery.shared.update(context, combined, raw == null ? -1 : raw.speedKph, now);
        }
        Scenery.Area area = sceneryOn && hasPose
                ? SceneryStore.areaAt(combined.latitude, combined.longitude) : null;
        if (area == null && streaming && hasPose) {
            area = DrivingScenery.shared.areaAt(combined.latitude, combined.longitude);
        }
        Scenery scenery = scene(combined, hasPose, area, sceneryOn, tunnelMotion, yawRate, now, drivesMap);
        hdLanes.update(raw, modelSample, DriveCapture.now(), combined, hasPose, scenery.passage, passageAnchorArea, drivesMap);
        return frames.frame(raw, modelSample, rich, scenery, now);
    }

    private RoadFrame replayFrame(boolean sceneryOn) {
        RoadFrame frame = replay.frame();
        NavInfo nav = frame == null ? NavInfo.EMPTY : frame.nav;
        boolean hasPose = nav.usableSceneryPose(independentTunnelAnchor);
        // Use only locally saved scenery. All receipt ages and odometry follow the recording clock.
        Scenery.Area area = sceneryOn && hasPose ? SceneryStore.areaAt(nav.latitude, nav.longitude) : null;
        Scenery scenery = scene(nav, hasPose, area, sceneryOn, replay.sampledMotion(), replay.sampledYawRate(),
                replay.sampledTime(), false);
        hdLanes.update(replay.sampledRaw(), replay.sampledModelTime(), replay.sampledModelClock(), nav,
                hasPose, scenery.passage, passageAnchorArea, false);
        if (scenery == Scenery.EMPTY) {
            lastReplayFrame = lastReplayScene = null;
            return frame;
        }
        if (lastReplayScene == null || frame != lastReplayFrame || lastReplayScene.scenery != scenery) {
            lastReplayFrame = frame;
            lastReplayScene = frame == null ? new RoadFrame() : new RoadFrame(frame);
            lastReplayScene.scenery = scenery;
        }
        return lastReplayScene;
    }

    private Scenery scene(NavInfo nav, boolean hasPose, Scenery.Area area, boolean enabled,
                          Scenery.Odometry motion, float yawRate, long now, boolean recordTunnel) {
        if (!enabled) {
            resetPassage();
            return Scenery.EMPTY;
        }
        if (area != null && projector == null) projector = new SceneryProjector();
        Scenery observed = projector == null ? Scenery.EMPTY
                : projector.project(area, nav.latitude, nav.longitude, nav.headingDeg);
        if (hasPose) {
            passageAnchorArea = trackedInterior(observed.passage) ? area : null;
            independentTunnelAnchor = nav.positionSource != NavInfo.CARROTMAN && passageAnchorArea != null;
        }
        if (recordTunnel) observeTunnelSignal(observed, hasPose, area != null, now);
        return passageGap.update(observed, hasPose, motion, yawRate, now);
    }

    private void observeTunnelSignal(Scenery observed, boolean hasPose, boolean hasMap,
                                     long now) {
        Scenery.Passage p = observed.passage;
        boolean inside = p != null && p.kind != Scenery.CUTTING && p.entry < 0 && p.exit > 0;
        if (hasPose && (!hasMap || projector.ambiguousMatch() || (inside && !trackedInterior(p)))) {
            stopTunnelSignal();
            return;
        }
        if (tunnelSignal.sample(hasPose && inside, hasPose && !inside, BridgeAddress.stockPositionClock(), now)) {
            NavHistory.recordTunnelLoss(settings, tunnelSignal.state(), tunnelSignal.lossMs());
        }
    }

    private static boolean trackedInterior(Scenery.Passage p) {
        return p != null && p.kind != Scenery.CUTTING && p.entry < 0 && p.exit > 0 && p.track != null;
    }

    private void stopTunnelSignal() {
        if (drivesMap && tunnelSignal.stop() && settings != null) {
            NavHistory.recordTunnelLoss(settings, tunnelSignal.state(), tunnelSignal.lossMs());
        }
    }

    private void resetPassage() {
        stopTunnelSignal();
        independentTunnelAnchor = false;
        passageAnchorArea = null;
        passageGap.reset();
    }

    /** Read the pose at button-press time, including the original providers' expiry checks. */
    NavInfo navigationFix() {
        if (simulation()) return NavInfo.EMPTY;
        NavInfo rich = client != null ? client.navigation() : NavInfo.EMPTY;
        NavInfo man = client != null ? client.carrotManNavigation() : NavInfo.EMPTY;
        NavInfo bridge = usesBridge() ? BridgeAddress.navigation() : NavInfo.EMPTY;
        return frames.navigation(rich, bridge, man);
    }

    String status() {
        if (replay != null) return replay.status();
        if (simulation()) return "시뮬레이션";
        if (client != null) return client.status();
        if (usesBridge() && combined.hasDisplay()) return "순정 내비 수신 · 콤마 대기";
        return automatic() ? "CarrotNavi 주소 대기" : "콤마 주소 필요";
    }

    void trimScenery() {
        hdLanes.reset();
        resetPassage();
        projector = null;
        demo = null;
        frames.trimScenery();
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
        if (drivesMap && streaming) DrivingScenery.shared.pause();
        streaming = false;
        resetPassage();
        if (settings != null) NavHistory.flush(settings);
        settings = null;
        closeReplay();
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

    private void closeReplay() {
        resetPassage();
        hdLanes.reset();
        lastReplayFrame = lastReplayScene = null;
        if (replay != null) replay.close();
        replay = null;
        session = "";
    }

    private void releaseClient() {
        hdLanes.reset();
        resetPassage();
        frames.reset();
        combined = NavInfo.EMPTY;
        recordedNav = null;
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
    }
}
