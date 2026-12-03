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

/** Foreground-only demand. Disk reads can follow the car while one network request is pending. */
final class DrivingScenery {
    static final String OPTION = "driving_scenery";
    interface TileRequests { Call open(Context app, long key, MapTileIO.Box bounds) throws IOException; }
    interface Clock { long elapsedRealtime(); }
    static final DrivingScenery shared = new DrivingScenery(new TileRequests() {
        @Override public Call open(Context app, long key, MapTileIO.Box bounds) throws IOException {
            return request(app, key, bounds);
        }
    }, new Clock() {
        @Override public long elapsedRealtime() { return SystemClock.elapsedRealtime(); }
    });
    static final String PHONE = "driving_map_phone", CODE = "driving_map_code";
    private static final OkHttpClient LAN = new OkHttpClient.Builder().proxy(Proxy.NO_PROXY)
            .connectTimeout(4, TimeUnit.SECONDS).callTimeout(38, TimeUnit.SECONDS)
            .readTimeout(36, TimeUnit.SECONDS).retryOnConnectionFailure(false)
            .followRedirects(false).followSslRedirects(false).build();
    private final SceneryWindow window = new SceneryWindow();
    private final Object disk = new Object();
    private final TileRequests requests;
    private final Clock clock;
    private volatile String cacheSummary = "자동 저장 구역 확인 중…";
    private boolean clearing;
    private long nextCheck, nextNetwork, generation;
    private int failures;
    private boolean reading, fetching;
    private Call activeCall;
    private String status = "주행 화면에서 위치 수신 대기";

    DrivingScenery(TileRequests requests, Clock clock) { this.requests = requests; this.clock = clock; }

    synchronized Scenery.Area areaAt(double lat, double lon) { return window.areaAt(lat, lon); }
    synchronized void measureGeometry(CacheFootprint.Payload out) { window.measureGeometry(out); }

    long diskBytes(java.io.File filesDir) throws IOException {
        synchronized (disk) { return new DrivingTileCache(filesDir).usage().bytes; }
    }

    synchronized String status() { return status; }

    synchronized void update(Context context, NavInfo fix, int speed, long now) {
        if (reading || clearing || now < nextCheck) return;
        nextCheck = now + 1000;
        if (!fix.position) {
            status = "현재 위치 수신 대기";
            return;
        }
        SceneryStore.Status saved = SceneryStore.status(context);
        if (!saved.ready) return;
        boolean canRequest = !fetching && now >= nextNetwork && !SceneryFiles.busy();
        final long key = window.needed(fix.latitude, fix.longitude, fix.headingDeg, speed, saved,
                System.currentTimeMillis(), canRequest);
        if (key == SceneryWindow.NONE) return;
        final Context app = context.getApplicationContext();
        final long epoch = generation;
        reading = true;
        if (canRequest) status = "주행 구역 지도 확인 중";
        background("tm-driving-scenery", new Runnable() {
            @Override public void run() { load(app, key, epoch); }
        });
    }

    private static void background(String name, Runnable job) {
        Thread thread = new Thread(job, name);
        thread.setDaemon(true);
        thread.start();
    }

    private void load(Context app, long key, long epoch) {
        boolean usingStale = false;
        boolean ownsFetch = false;
        try {
            DrivingTileCache cache = new DrivingTileCache(app.getFilesDir());
            SceneryStore.Entry cached;
            synchronized (this) { cached = window.entry(key); }
            if (cached == null) {
                synchronized (disk) {
                    try { cached = cache.read(key, System.currentTimeMillis()); }
                    catch (IOException error) { cacheSummary = "자동 저장 구역 읽기 실패"; }
                }
            }
            synchronized (this) {
                if (generation != epoch) return;
                // A request may have published a newer copy while this worker was reading disk.
                SceneryStore.Entry current = window.entry(key);
                if (current != null) cached = current;
                if (cached != null) {
                    window.put(key, cached);
                    usingStale = !DrivingTileCache.fresh(cached.saved, System.currentTimeMillis());
                    status = usingStale ? "이전에 저장한 구역 표시" : "자동 저장 구역 사용";
                    if (!usingStale) return;
                } else {
                    window.rememberMiss(key);
                }
                if (fetching || clock.elapsedRealtime() < nextNetwork || SceneryFiles.busy()) return;
                fetching = true;
                ownsFetch = true;
                reading = false;
            }

            MapTileIO.Box bounds = SceneryWindow.box(key);
            Call request = requests.open(app, key, bounds);
            synchronized (this) {
                if (generation != epoch) return;
                activeCall = request;
                status = usingStale ? "이전에 저장한 구역 표시 · 갱신 중" : "주행 구역 지도 수신 중";
            }
            MapTileIO.Tile tile = SceneryStore.fetch(request, bounds, true);
            SceneryStore.Entry received = new SceneryStore.Entry(System.currentTimeMillis(), tile);
            if (usingStale && SceneryStore.olderSource(cached.tile, tile)) throw new IOException("기존 지도보다 오래된 자료입니다.");
            synchronized (this) {
                if (generation != epoch) return;
                window.put(key, received);
                failures = 0;
                nextNetwork = clock.elapsedRealtime() + 6000;
                String via = request.request().isHttps() ? "Wi-Fi" : "휴대폰";
                status = via + " 수신 · 최근 구역 지도 요소 " + tile.area.features.length + "개";
            }
            synchronized (disk) {
                // An explicit clear invalidates the epoch and takes this same disk lock.
                synchronized (this) { if (generation != epoch) return; }
                try { cacheSummary = cache.save(key, received).summary(); }
                catch (IOException error) { cacheSummary = "자동 저장 실패 · 현재 구역은 메모리에서 표시"; }
            }
        } catch (IOException | RuntimeException error) {
            synchronized (this) {
                if (generation != epoch) return;
                failures = Math.min(failures + 1, 4);
                int seconds = 15 << (failures - 1);
                nextNetwork = clock.elapsedRealtime() + seconds * 1000L;
                String reason = error.getMessage();
                status = (usingStale ? "이전에 저장한 구역 표시" : "자동 수신 대기") + " · " + seconds + "초 후 재시도" +
                        (reason == null ? "" : " · " + reason.substring(0, Math.min(reason.length(), 100)));
            }
        } finally {
            synchronized (this) {
                if (ownsFetch) {
                    activeCall = null;
                    fetching = false;
                    // Demand may have moved to an uncached cell while this request held the network.
                    nextCheck = 0;
                } else {
                    reading = false;
                }
            }
        }
    }

    private static Call request(Context app, long key, MapTileIO.Box bounds) throws IOException {
        SharedPreferences settings = app.getSharedPreferences("widget", Context.MODE_PRIVATE);
        String code = settings.getString(CODE, "");
        if (code.isEmpty()) {
            if (!wifiConnected(app)) throw new IOException("핫스팟 Wi-Fi 연결 대기");
            return SceneryStore.request(app, bounds, false);
        }
        String host = settings.getString(PHONE, "");
        if (host.isEmpty()) host = gateway(app);
        if (!MapGrid.privateHost(host)) throw new IOException("휴대폰에 표시된 핫스팟 주소를 설정에 입력하세요.");
        if (!onLocalLink(host)) throw new IOException("차량과 휴대폰의 핫스팟 연결을 확인하세요.");
        return LAN.newCall(new Request.Builder().url("http://" + host + ":" + MapGrid.PORT + "/tile/" + key)
                .header("X-TM-Code", code).build());
    }

    String cacheSummary() { return cacheSummary; }

    synchronized boolean clearingDisk() { return clearing; }

    void inspectCache(Context context) {
        final Context app = context.getApplicationContext();
        background("tm-driving-cache-size", new Runnable() {
            @Override public void run() {
                synchronized (disk) {
                    try { cacheSummary = new DrivingTileCache(app.getFilesDir()).usage().summary(); }
                    catch (IOException | RuntimeException error) { cacheSummary = "자동 저장 용량 확인 실패"; }
                }
            }
        });
    }

    synchronized void clearDisk(Context context) {
        if (clearing) return;
        clear();
        clearing = true;
        final Context app = context.getApplicationContext();
        background("tm-driving-cache-clear", new Runnable() {
            @Override public void run() {
                try {
                    synchronized (disk) {
                        new DrivingTileCache(app.getFilesDir()).clear();
                        cacheSummary = new DrivingTileCache.Usage(0, 0).summary();
                    }
                } catch (IOException | RuntimeException error) {
                    cacheSummary = "자동 저장 구역 삭제 실패";
                } finally {
                    synchronized (DrivingScenery.this) { clearing = false; }
                }
            }
        });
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
