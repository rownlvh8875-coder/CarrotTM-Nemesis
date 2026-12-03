package kr.carrot.tmwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.SystemClock;
import android.net.DhcpInfo;
import android.net.wifi.WifiManager;
import java.io.IOException;
import kr.carrot.maplink.MapGrid;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import java.net.Proxy;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.util.Enumeration;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import okhttp3.Call;

/** Foreground-only demand. A single worker does network, parsing and index construction. */
final class DrivingScenery {
    static final String OPTION = "driving_scenery";
    static final DrivingScenery shared = new DrivingScenery();
    static final String PHONE = "driving_map_phone", CODE = "driving_map_code";
    private static final OkHttpClient LAN = new OkHttpClient.Builder().proxy(Proxy.NO_PROXY)
            .connectTimeout(4, TimeUnit.SECONDS).callTimeout(38, TimeUnit.SECONDS)
            .readTimeout(36, TimeUnit.SECONDS).retryOnConnectionFailure(false)
            .followRedirects(false).followSslRedirects(false).build();
    private final SceneryWindow window = new SceneryWindow();
    private long nextCheck, nextNetwork, generation;
    private int failures;
    private boolean busy;
    private Call activeCall;
    private String status = "주행 화면에서 위치 수신 대기";

    synchronized Scenery.Area areaAt(double lat, double lon) { return window.areaAt(lat, lon); }
    synchronized String status() { return status; }

    synchronized void update(Context context, NavInfo fix, int speed, long now) {
        if (busy || now < nextCheck) return;
        nextCheck = now + 1000;
        if (!fix.position) {
            status = "현재 위치 수신 대기";
            return;
        }
        SceneryStore.Status saved = SceneryStore.status(context);
        if (!saved.ready) return;
        final long key = window.needed(fix.latitude, fix.longitude, fix.headingDeg, speed, saved);
        if (key == SceneryWindow.NONE || SceneryFiles.busy()) return;
        if (now < nextNetwork) return;
        final Context app = context.getApplicationContext();
        final long epoch = generation;
        busy = true;
        status = "주행 구역 지도 확인 중";
        Thread thread = new Thread(new Runnable() {
            @Override public void run() { load(app, key, epoch); }
        }, "tm-driving-scenery");
        thread.setDaemon(true);
        thread.start();
    }

    private void load(Context app, long key, long epoch) {
        try {
            MapTileIO.Box bounds = SceneryWindow.box(key);
            SharedPreferences settings = app.getSharedPreferences("widget", Context.MODE_PRIVATE);
            String code = settings.getString(CODE, "");
            boolean phone = !code.isEmpty();
            Call request;
            if (phone) {
                String host = settings.getString(PHONE, "");
                if (host.isEmpty()) host = gateway(app);
                if (!MapGrid.privateHost(host)) throw new IOException("휴대폰에 표시된 핫스팟 주소를 설정에 입력하세요.");
                if (!onLocalLink(host)) throw new IOException("차량과 휴대폰의 핫스팟 연결을 확인하세요.");
                request = LAN.newCall(new Request.Builder().url("http://" + host + ":" + MapGrid.PORT + "/tile/" + key)
                        .header("X-TM-Code", code).build());
            } else {
                if (!wifiConnected(app)) throw new IOException("핫스팟 Wi-Fi 연결 대기");
                request = SceneryStore.request(app, bounds, false);
            }
            synchronized (this) {
                if (generation != epoch) return;
                activeCall = request;
                status = "주행 구역 지도 수신 중";
            }
            MapTileIO.Tile tile = SceneryStore.fetch(request, bounds, true);
            synchronized (this) {
                if (generation != epoch) return;
                window.put(key, tile.area);
                failures = 0;
                nextNetwork = SystemClock.elapsedRealtime() + 6000;
                status = (phone ? "휴대폰" : "Wi-Fi") + " 수신 · 최근 구역 지도 요소 " + tile.area.features.length + "개";
            }
        } catch (IOException | RuntimeException error) {
            synchronized (this) {
                if (generation != epoch) return;
                failures = Math.min(failures + 1, 4);
                int seconds = 15 << (failures - 1);
                nextNetwork = SystemClock.elapsedRealtime() + seconds * 1000L;
                String reason = error.getMessage();
                status = "자동 수신 대기 · " + seconds + "초 후 재시도" +
                        (reason == null ? "" : " · " + reason.substring(0, Math.min(reason.length(), 100)));
            }
        } finally {
            synchronized (this) {
                activeCall = null;
                busy = false;
            }
        }
    }

    private static boolean onLocalLink(String host) throws IOException {
        // A manually entered private IP must belong to an attached LAN, including Ethernet on Gen5W.
        byte[] target = InetAddress.getByName(host).getAddress();
        Enumeration<NetworkInterface> nets = NetworkInterface.getNetworkInterfaces();
        while (nets != null && nets.hasMoreElements()) {
            NetworkInterface net = nets.nextElement();
            String name = net.getName();
            if (!net.isUp() || net.isLoopback() || name.startsWith("rmnet") || name.startsWith("ccmni")) continue;
            for (InterfaceAddress link : net.getInterfaceAddresses()) {
                int prefix = link.getNetworkPrefixLength();
                if (!(link.getAddress() instanceof Inet4Address) || prefix <= 0 || prefix > 32) continue;
                byte[] local = link.getAddress().getAddress();
                int diff = 0;
                for (int i = 0; i < 4; i++) diff = (diff << 8) | ((target[i] ^ local[i]) & 255);
                if ((diff >>> (32 - prefix)) == 0) return true;
            }
        }
        return false;
    }

    private static String gateway(Context ctx) {
        WifiManager wifi = (WifiManager)ctx.getSystemService(Context.WIFI_SERVICE);
        DhcpInfo lease = wifi == null ? null : wifi.getDhcpInfo();
        if (lease == null) return "";
        int ip = lease.gateway;
        return String.format(Locale.US, "%d.%d.%d.%d", ip & 255, ip >>> 8 & 255, ip >>> 16 & 255, ip >>> 24 & 255);
    }

    private static boolean wifiConnected(Context ctx) {
        ConnectivityManager manager = (ConnectivityManager)ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkInfo info = manager == null ? null : manager.getActiveNetworkInfo();
        return info != null && info.isConnected() && info.getType() == ConnectivityManager.TYPE_WIFI;
    }

    synchronized void pause() {
        generation++;
        if (activeCall != null) activeCall.cancel();
        nextCheck = 0;
    }

    synchronized void clear() {
        pause();
        window.clear();
        failures = 0;
        nextNetwork = 0;
        status = "주행 화면에서 위치 수신 대기";
    }
}
