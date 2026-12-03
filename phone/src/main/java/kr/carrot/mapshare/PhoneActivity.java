package kr.carrot.mapshare;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.*;
import android.text.InputType;
import android.widget.*;
import java.net.*;
import java.util.*;
import kr.carrot.maplink.MapGrid;

public final class PhoneActivity extends Activity {
    private EditText host;
    private TextView status;
    private Button start, stop;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            status.setText(MapService.report());
            start.setEnabled(!MapService.running);
            stop.setEnabled(MapService.running);
            ui.postDelayed(this, 1000);
        }
    };

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout box = new LinearLayout(this);
        int pad = (int)(20 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        box.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
        label(box, "휴대폰 핫스팟을 켠 뒤 공유를 시작하세요. 차량이 요청한 구역의 범위를 선택한 지도 서버로 보냅니다. 기본 서버는 Private.coffee입니다.", 17);
        android.content.SharedPreferences prefs = getSharedPreferences("map", MODE_PRIVATE);
        CheckBox asia = new CheckBox(this);
        asia.setText("dresel 아시아 서버 사용");
        asia.setChecked(prefs.getBoolean(kr.carrot.maplink.PublicOverpass.USE_ASIA, false));
        asia.setOnCheckedChangeListener((button, checked) ->
                prefs.edit().putBoolean(kr.carrot.maplink.PublicOverpass.USE_ASIA, checked).apply());
        box.addView(asia);
        label(box, "핫스팟 주소", 15);
        host = new EditText(this);
        host.setSingleLine();
        host.setInputType(InputType.TYPE_CLASS_PHONE);
        box.addView(host);
        List<String> ips = addresses();
        String previous = getSharedPreferences("map", MODE_PRIVATE).getString("lastHost", "");
        if (ips.contains(previous) || ips.isEmpty()) host.setText(previous);
        else host.setText(ips.get(0));
        host.setHint("휴대폰 핫스팟의 IPv4 주소");
        if (ips.size() > 1) label(box, "선택 가능한 주소 · " + android.text.TextUtils.join(" / ", ips), 14);
        label(box, "차량에 입력할 연결 코드", 16);
        label(box, MapService.code(this), 32);
        start = new Button(this); start.setText("지도 공유 시작"); box.addView(start);
        start.setOnClickListener(v -> {
            String ip = host.getText().toString().trim();
            if (!MapGrid.privateHost(ip)) { host.setError("핫스팟의 사설 IPv4 주소를 입력하세요."); return; }
            getSharedPreferences("map", MODE_PRIVATE).edit().putString("lastHost", ip).apply();
            startForegroundService(new Intent(this, MapService.class).putExtra("host", ip));
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        });
        stop = new Button(this); stop.setText("공유 끄기"); box.addView(stop);
        stop.setOnClickListener(v -> stopService(new Intent(this, MapService.class)));
        status = label(box, "", 17);
    }

    private TextView label(LinearLayout box, String text, int size) {
        TextView view = new TextView(this); view.setTextSize(size); view.setText(text); box.addView(view); return view;
    }

    private static List<String> addresses() {
        List<String> result = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> nets = NetworkInterface.getNetworkInterfaces();
            while (nets != null && nets.hasMoreElements()) {
                NetworkInterface net = nets.nextElement();
                String name = net.getName().toLowerCase(Locale.US);
                if (!(name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("wlan")
                        || name.startsWith("softap") || name.startsWith("bridge"))) continue;
                for (InetAddress addr : Collections.list(net.getInetAddresses())) {
                    String ip = addr.getHostAddress();
                    if (addr instanceof Inet4Address && MapGrid.privateHost(ip)) {
                        if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("softap")) result.add(0, ip);
                        else result.add(ip);
                    }
                }
            }
        } catch (SocketException | SecurityException ignored) { /* The IP field also accepts manual entry. */ }
        return result;
    }

    @Override public void onResume() { super.onResume(); ui.post(refresh); }
    @Override public void onPause() { ui.removeCallbacks(refresh); super.onPause(); }
}
