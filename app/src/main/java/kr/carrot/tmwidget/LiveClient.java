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
    private static final String SERVICES = "carState,carrotMan,modelV2,radarState";
    private static final long NO_DATA_TIMEOUT_MS = 10000;
    private static final int MAX_MESSAGE = 512 * 1024;
    private static final OkHttpClient HTTP = new OkHttpClient.Builder()
            .connectTimeout(4, TimeUnit.SECONDS)
            .pingInterval(12, TimeUnit.SECONDS)
            .followRedirects(false)
            .build();
    private final CompactParser parser = new CompactParser();
    private final Request request;
    private ScheduledExecutorService worker;
    private WebSocket socket;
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
                        .addQueryParameter("services", SERVICES).build();
                built = new Request.Builder().url(url).build();
            } catch (IllegalArgumentException invalidHost) {
                // Leave the client idle until the user supplies a valid host.
            }
        }
        request = built;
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
        nextAttempt = 0;
        failures = 0;
        state = "콤마 연결 중";
        worker.scheduleWithFixedDelay(new Runnable() {
            @Override public void run() { tick(); }
        }, 0, 500, TimeUnit.MILLISECONDS);
    }

    public synchronized void close() {
        if (worker != null) worker.shutdownNow();
        worker = null;
        WebSocket old = socket;
        socket = null;
        if (old != null) old.cancel();
        parser.clear();
        state = "연결 종료";
    }

    public synchronized RoadFrame snapshot() {
        return parser.snapshot(now());
    }

    public synchronized String status() {
        return CONNECTED.equals(state) && !parser.hasRoad(now()) ? "경로 수신 대기" : state;
    }

    private static long now() {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime());
    }

    private synchronized void tick() {
        if (worker == null) return;
        long time = now();
        if (socket != null) {
            if (time - lastPacket >= NO_DATA_TIMEOUT_MS) disconnect(socket);
            return;
        }
        if (time < nextAttempt) return;
        state = "콤마 연결 중";
        lastPacket = time;
        socket = HTTP.newWebSocket(request, new Listener());
    }

    private synchronized void disconnect(WebSocket source) {
        if (socket != source) return;
        socket = null;
        source.cancel();
        parser.clear();
        state = "연결 대기 · 재시도";
        nextAttempt = now() + (1000L << Math.min(4, failures));
        failures = Math.min(4, failures + 1);
    }

    private final class Listener extends WebSocketListener {
        @Override public void onOpen(WebSocket connected, Response response) {
            synchronized (LiveClient.this) {
                if (socket == connected) state = "주행 데이터 대기";
            }
        }

        @Override public void onMessage(WebSocket connected, ByteString message) {
            synchronized (LiveClient.this) {
                if (socket != connected || message.size() > MAX_MESSAGE) return;
                long time = now();
                if (parser.accept(message.toByteArray(), time)) {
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
            disconnect(connected);
        }
    }
}
