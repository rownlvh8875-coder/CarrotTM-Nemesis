package kr.carrot.mapshare;

import android.app.*;
import android.content.Intent;
import android.os.IBinder;
import java.io.IOException;
import java.net.*;
import java.util.Locale;
import java.security.SecureRandom;
import kr.carrot.maplink.MapGrid;

public final class MapService extends Service {
    static volatile boolean running;
    static volatile String state = "공유 꺼짐";
    private static volatile MapRelay relay;
    private volatile boolean stopping;
    private android.os.PowerManager.WakeLock awake;
    private ServerSocket listener;
    private Socket peer;
    private OverpassSource source;

    static String report() {
        MapRelay r = relay;
        return r == null ? state : state + "\n" + r.status + " · 전달 " + r.supplied + "회";
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if ("stop".equals(intent == null ? null : intent.getAction())) {
            stopSelf(); return START_NOT_STICKY;
        }
        if (running) return START_NOT_STICKY;
        String host = intent == null ? "" : intent.getStringExtra("host");
        if (host == null || !MapGrid.privateHost(host)) { stopSelf(); return START_NOT_STICKY; }
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel("sharing", "지도 공유", NotificationManager.IMPORTANCE_LOW));
        int pf = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Notification n = new Notification.Builder(this, "sharing")
                .setSmallIcon(android.R.drawable.ic_menu_mapmode).setContentTitle("당근 TM 풍경 공유")
                .setContentText("핫스팟에서 차량의 지도 요청을 받습니다.").setOngoing(true)
                .setContentIntent(PendingIntent.getActivity(this, 1, new Intent(this, PhoneActivity.class), pf))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "공유 끄기",
                        PendingIntent.getService(this, 2, new Intent(this, MapService.class).setAction("stop"), pf)).build();
        startForeground(1, n);
        running = true;
        state = "핫스팟 주소 확인 중";
        final String pin = code(this);
        new Thread(() -> listen(host, pin, id), "tm-phone-map").start();
        return START_NOT_STICKY;
    }

    static String code(android.content.Context ctx) {
        android.content.SharedPreferences prefs = ctx.getSharedPreferences("map", MODE_PRIVATE);
        String code = prefs.getString("code", "");
        if (!code.matches("[0-9]{8}")) {
            code = String.format(Locale.US, "%08d", new SecureRandom().nextInt(100000000));
            prefs.edit().putString("code", code).apply();
        }
        return code;
    }

    private void listen(String host, String pin, int id) {
        try (ServerSocket server = new ServerSocket()) {
            String version = null;
            try {
                version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (android.content.pm.PackageManager.NameNotFoundException unavailable) {
                // The service still identifies the application and project contact.
            }
            OverpassSource maps = new OverpassSource(getAssets().open("scenery.overpass"), version, getSharedPreferences("map", MODE_PRIVATE));
            MapRelay link = new MapRelay(pin, maps);
            synchronized (this) {
                if (stopping) return;
                listener = server;
                source = maps;
                server.setReuseAddress(true);
                server.bind(new InetSocketAddress(InetAddress.getByName(host), MapGrid.PORT), 2);
                android.os.PowerManager power = getSystemService(android.os.PowerManager.class);
                awake = power.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "CarrotTM:MapShare");
                awake.acquire();
                state = "공유 중 · " + host;
                relay = link;
            }
            while (!stopping) {
                Socket client = server.accept();
                try (Socket connection = client) {
                    synchronized (this) {
                        if (stopping) return;
                        peer = connection;
                    }
                    if (connection.getInetAddress().isSiteLocalAddress()) link.serve(connection);
                } catch (IOException disconnected) {
                    // A single interrupted client does not stop sharing.
                } finally { synchronized (this) { peer = null; } }
            }
        } catch (IOException | RuntimeException e) {
            if (!stopping) state = "공유를 시작할 수 없습니다. 핫스팟 주소와 사용 중인 포트를 확인하세요.";
        } finally {
            if (!stopping) stopSelfResult(id);
        }
    }

    @Override public void onDestroy() {
        synchronized (this) {
            stopping = true;
            if (listener != null) try { listener.close(); } catch (IOException ignored) {}
            if (peer != null) try { peer.close(); } catch (IOException ignored) {}
            if (source != null) source.close();
            if (awake != null && awake.isHeld()) awake.release();
        }
        if (relay != null) state = "공유 꺼짐";
        relay = null;
        running = false;
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
