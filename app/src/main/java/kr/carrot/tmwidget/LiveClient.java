package kr.carrot.tmwidget;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Subscribes to the same read-only compact-state stream as the Android phone viewer. */
public final class LiveClient {
    private static final String CONNECTED = "콤마 연결됨";
    private static final String ROAD_SERVICES = "carState,carrotMan,modelV2,radarState";
    private static final String SURVEY_SERVICES = "selfdriveState,gpsLocationExternal,longitudinalPlan,livePose";
    private static final long NO_DATA_TIMEOUT_MS = 10000;
    private static final int MAX_MESSAGE = 512 * 1024;
    private static final OkHttpClient HTTP = new OkHttpClient.Builder()
            .connectTimeout(4, TimeUnit.SECONDS)
            .pingInterval(12, TimeUnit.SECONDS)
            .followRedirects(false)
            .build();
    private final CompactParser parser = new CompactParser();
    private final Request request;
    private final Request navRequest;
    private final Request legacyRequest;
    private boolean surveyUnavailable;
    private ScheduledExecutorService worker;
    private WebSocket socket, navSocket;
    private boolean primaryOpen, primaryObserved, navObserved;
    private int navFailures;
    private long nextNavAttempt, lastNavPacket;
    private long nextAttempt;
    private long lastPacket;
    private int failures;
    private String state = "연결 대기";

    public LiveClient(String host, int port) {
        Request built = null;
        if (host != null && !host.trim().isEmpty() && port > 0 && port <= 65535) {
            try {
                HttpUrl url = new HttpUrl.Builder().scheme("http").host(host.trim()).port(port)
                        .addPathSegment("ws").addPathSegment("compact_state")
                        .addQueryParameter("services", ROAD_SERVICES + "," + SURVEY_SERVICES).build();
                built = new Request.Builder().url(url).build();
            } catch (IllegalArgumentException invalidHost) {
                // Leave the client idle until the user supplies a valid host.
            }
        }
        request = built;
        legacyRequest = built == null ? null : new Request.Builder().url(built.url().newBuilder()
                .setQueryParameter("services", ROAD_SERVICES).build()).build();
        navRequest = built == null ? null : new Request.Builder().url(built.url().newBuilder()
                .setQueryParameter("services", "carrotNavi").build()).build();
        if (request == null) state = "콤마 주소 확인";
    }

    public synchronized void start() {
        if (worker != null || request == null) return;
        worker = Executors.newSingleThreadScheduledExecutor(new ThreadFactory() {
            @Override public Thread newThread(Runnable task) {
                Thread thread = new Thread(task, "TM-widget-live");
                thread.setDaemon(true);
                return thread;
            }
        });
        surveyUnavailable = false;
        nextAttempt = nextNavAttempt = 0;
        failures = navFailures = 0;
        state = "콤마 연결 중";
        worker.scheduleWithFixedDelay(new Runnable() {
            @Override public void run() { tick(); }
        }, 0, 500, TimeUnit.MILLISECONDS);
    }

    public synchronized void close() {
        if (worker != null) worker.shutdownNow();
        worker = null;
        primaryOpen = false;
        resetCapture();
        stopNavigation();
        WebSocket old = socket;
        socket = null;
        if (old != null) old.cancel();
        parser.clear();
        state = "연결 종료";
    }

    public synchronized RoadFrame snapshot() {
        return parser.snapshot(now());
    }

    public synchronized NavInfo navigation() { return parser.navigation(now()); }
    synchronized int carSignalStatus() { return parser.carSignalStatus(now()); }
    synchronized Scenery.Odometry tunnelMotion() { return parser.tunnelMotion(now()); }
    synchronized float tunnelYawRate() { return parser.tunnelYawRate(now()); }

    synchronized String surveyStatus() {
        if (surveyUnavailable) return "콤마가 확장 구독을 지원하지 않아 기본 주행 데이터만 수신합니다.";
        return parser.surveyStatus(now());
    }

    /** GRT guidance relayed by the comma's carrotMan; arrives on the primary telemetry socket. */
    public synchronized NavInfo carrotManNavigation() { return parser.carrotMan(now()); }

    public synchronized long modelSample() { return parser.modelSample(now()); }

    public synchronized boolean connected() { return primaryOpen && CONNECTED.equals(state); }

    public synchronized String status() {
        return CONNECTED.equals(state) && !parser.hasRoad(now()) ? "경로 수신 대기" : state;
    }

    private static long now() {
        return DriveCapture.now();
    }

    private synchronized void tick() {
        if (worker == null) return;
        long time = now();
        if (socket != null) {
            if (time - lastPacket >= NO_DATA_TIMEOUT_MS) disconnect(socket);
            else if (primaryOpen) pollNavigation(time);
            return;
        }
        if (time < nextAttempt) return;
        state = "콤마 연결 중";
        lastPacket = time;
        socket = HTTP.newWebSocket(surveyUnavailable ? legacyRequest : request, new Listener());
    }

    private synchronized void disconnect(WebSocket source) {
        if (socket != source) return;
        socket = null;
        primaryOpen = false;
        resetCapture();
        stopNavigation();
        source.cancel();
        parser.clear();
        state = "연결 대기 · 재시도";
        nextAttempt = now() + (1000L << Math.min(4, failures));
        failures = Math.min(4, failures + 1);
    }

    // Optional service support varies between Comma builds. A rejection or timeout here
    // never restarts the established road-data socket.
    private void pollNavigation(long time) {
        if (navSocket != null) {
            if (time - lastNavPacket > 15000) navigationFailed(navSocket);
        } else if (time >= nextNavAttempt) {
            lastNavPacket = time;
            navSocket = HTTP.newWebSocket(navRequest, new NavListener());
        }
    }

    private void resetCapture() {
        if (primaryObserved || navObserved) DriveCapture.offer(DriveLog.PRIMARY_RESET, now(), DriveCapture.EMPTY);
        primaryObserved = false;
    }

    private void stopNavigation() {
        WebSocket old = navSocket;
        navSocket = null;
        if (old != null) old.cancel();
        if (navObserved) DriveCapture.offer(DriveLog.NAV_RESET, now(), DriveCapture.EMPTY);
        navObserved = false;
        parser.suspendNavigation();
    }

    private synchronized void navigationFailed(WebSocket source) {
        if (source != navSocket) return;
        stopNavigation();
        nextNavAttempt = now() + (30000L << Math.min(3, navFailures));
        navFailures = Math.min(3, navFailures + 1);
    }

    private final class NavListener extends WebSocketListener {
        @Override public void onMessage(WebSocket source, ByteString message) {
            synchronized (LiveClient.this) {
                if (source != navSocket || message.size() > MAX_MESSAGE) return;
                long at = now();
                byte[] raw = message.toByteArray();
                navObserved = true;
                DriveCapture.offer(DriveLog.NAV, at, raw);
                if (parser.acceptNavigation(raw, at)) {
                    lastNavPacket = at;
                    navFailures = 0;
                }
            }
        }

        @Override public void onClosing(WebSocket source, int code, String reason) { navigationFailed(source); }
        @Override public void onClosed(WebSocket source, int code, String reason) { navigationFailed(source); }
        @Override public void onFailure(WebSocket source, Throwable cause, Response response) { navigationFailed(source); }
    }

    private final class Listener extends WebSocketListener {
        @Override public void onOpen(WebSocket connected, Response response) {
            synchronized (LiveClient.this) {
                if (socket == connected) {
                    primaryOpen = true;
                    state = "주행 데이터 대기";
                    pollNavigation(now());
                }
            }
        }

        @Override public void onMessage(WebSocket connected, ByteString message) {
            synchronized (LiveClient.this) {
                if (socket != connected || message.size() > MAX_MESSAGE) return;
                long time = now();
                byte[] raw = message.toByteArray();
                primaryObserved = true;
                DriveCapture.offer(DriveLog.PRIMARY, time, raw);
                if (parser.acceptPrimary(raw, time)) {
                    lastPacket = time;
                    failures = 0;
                    state = CONNECTED;
                }
            }
        }

        @Override public void onClosing(WebSocket connected, int code, String reason) {
            disconnect(connected);
        }

        @Override public void onClosed(WebSocket connected, int code, String reason) {
            disconnect(connected);
        }

        @Override public void onFailure(WebSocket connected, Throwable cause, Response response) {
            synchronized (LiveClient.this) {
                if (connected != socket) return;
                // The sender rejects the whole subscription (HTTP 404) for one unknown name.
                boolean retryRoadOnly = !surveyUnavailable && !primaryOpen
                        && response != null && response.code() == 404;
                disconnect(connected);
                if (retryRoadOnly) {
                    surveyUnavailable = true;
                    nextAttempt = now();
                }
            }
        }
    }
}
