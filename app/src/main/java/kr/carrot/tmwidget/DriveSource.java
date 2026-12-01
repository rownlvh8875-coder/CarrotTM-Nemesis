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

    void update(SharedPreferences prefs) {
        String selected = prefs.getString("mode", "auto");
        // A 1.0 live configuration keeps its manual settings for the direct-connect button.
        if (!"manual".equals(selected) && !"sim".equals(selected)) selected = "auto";
        if (!mode.equals(selected)) {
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
        return motion.update(client == null ? null : client.snapshot(), SystemClock.elapsedRealtime());
    }

    String status() {
        if (simulation()) return "시뮬레이션";
        if (client != null) return client.status();
        return automatic() ? "CarrotNavi 주소 대기" : "콤마 주소 필요";
    }

    void close() {
        if (automatic()) BridgeAddress.release();
        mode = "";
        host = "";
        port = 0;
        releaseClient();
    }

    private void releaseClient() {
        motion.reset();
        if (client != null) {
            LivePool.release(client);
            client = null;
        }
    }
}
