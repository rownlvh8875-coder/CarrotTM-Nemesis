package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.File;
import java.lang.ref.WeakReference;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

/** Settings controls for saving and importing a map without blocking either renderer. */
final class ScenerySettings implements Runnable {
    private static final int PICK_MAP = 413;
    private static final int INK = 0xffeef2f6, MUTED = 0xffabb9c6, ACCENT = 0xffffab61;
    private final MainActivity activity;
    private final DriveSource source;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SimpleDateFormat date = new SimpleDateFormat("yyyy.MM.dd HH:mm", Locale.KOREA);
    private AlertDialog dialog, usbChooser;
    private TextView count, location, feedback, autoStatus, drivingStatus, cacheStatus;
    private EditText lat, lon;
    private LinearLayout manual;
    private Button current, saveManual, pick, usb, clearCache;
    private boolean active, scanning;
    private String notice = "", lastLocation = "";
    private long lastSummaryMs = -1;
    private int lastSummaryCount = -1;
    private String lastOsmBase = "";

    ScenerySettings(MainActivity activity, DriveSource source, SharedPreferences prefs) {
        this.activity = activity;
        this.source = source;
        this.prefs = prefs;
    }

    void addControls(LinearLayout form) {
        LinearLayout row = new LinearLayout(activity);
        row.setGravity(Gravity.CENTER_VERTICAL);
        CheckBox toggle = new CheckBox(activity);
        toggle.setTypeface(UiFont.get(activity.getResources()));
        toggle.setTextSize(14);
        toggle.setTextColor(INK);
        toggle.setText("주변 풍경 표시");
        toggle.setMinHeight(activity.dp(44));
        toggle.setChecked(prefs.getBoolean("scenery_enabled", true));
        toggle.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton button, boolean checked) {
                prefs.edit().putBoolean("scenery_enabled", checked).apply();
                activity.applyMode();
            }
        });
        row.addView(toggle, new LinearLayout.LayoutParams(0, -2, 1));
        Button manage = activity.button("오프라인 풍경 지도");
        manage.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { show(null); }
        });
        row.addView(manage);
        form.addView(row);
    }

    boolean isOpen() { return dialog != null && dialog.isShowing(); }

    void restore(Bundle saved) {
        if (saved.getBoolean("scenery.open")) show(saved);
    }

    void save(Bundle out) {
        if (!isOpen()) return;
        out.putBoolean("scenery.open", true);
        out.putBoolean("scenery.manual", manual.getVisibility() == View.VISIBLE);
        out.putString("scenery.lat", lat.getText().toString());
        out.putString("scenery.lon", lon.getText().toString());
    }

    private void show(Bundle saved) {
        if (isOpen()) return;
        ScrollView scroll = new ScrollView(activity);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setFocusableInTouchMode(true);
        box.setPadding(activity.dp(16), activity.dp(12), activity.dp(16), activity.dp(4));
        scroll.addView(box);
        TextView title = activity.label("오프라인 풍경 지도", 20, INK);
        box.addView(title);
        count = activity.label("", 14, MUTED);
        box.addView(count);
        box.addView(activity.label("© OpenStreetMap contributors · ODbL", 12, MUTED));
        feedback = activity.label("", 14, ACCENT);
        feedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        box.addView(feedback);
        location = activity.label("", 15, INK);
        location.setPadding(0, activity.dp(8), 0, 0);
        box.addView(location);
        box.addView(activity.label("차량에서 직접 받을 때 선택한 지도 서버로 구역 범위를 전송합니다. 기본은 Private.coffee입니다. 핫스팟 공유 중에는 휴대폰에서 서버를 선택합니다.", 13, MUTED));
        CheckBox asia = new CheckBox(activity);
        asia.setText("차량 직접 받기 · dresel 아시아 서버 사용");
        asia.setTextColor(INK);
        asia.setTypeface(UiFont.get(activity.getResources()));
        asia.setChecked(prefs.getBoolean(kr.carrot.maplink.PublicOverpass.USE_ASIA, false));
        asia.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton button, boolean checked) {
                prefs.edit().putBoolean(kr.carrot.maplink.PublicOverpass.USE_ASIA, checked).apply();
            }
        });
        box.addView(asia);
        CheckBox driving = new CheckBox(activity);
        driving.setText("주행 중 풍경 지도 자동 받기");
        driving.setTextColor(INK);
        driving.setTypeface(UiFont.get(activity.getResources()));
        driving.setChecked(prefs.getBoolean(DrivingScenery.OPTION, false));
        box.addView(driving);
        box.addView(activity.label("전체화면에서 현재·전방 구역을 미리 받습니다. 휴대폰 연결 코드를 저장하면 핫스팟으로 요청하며, 코드가 비어 있으면 Wi-Fi로 Overpass에 구역 범위를 전송합니다.", 13, MUTED));
        Button phone = activity.button("휴대폰 지도 공급 연결");
        phone.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { editPhone(driving); }
        });
        box.addView(phone);
        drivingStatus = activity.label("", 14, ACCENT);
        box.addView(drivingStatus);
        cacheStatus = activity.label("", 14, MUTED);
        box.addView(cacheStatus);
        box.addView(activity.label("주행 중 받은 구역은 차량에 최대 256곳·24 MiB까지 보관합니다. 7일이 지나면 다시 방문할 때 갱신합니다.", 13, MUTED));
        clearCache = activity.button("자동 저장 구역 지우기");
        clearCache.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                DrivingScenery.shared.clearDisk(activity);
                run();
            }
        });
        box.addView(clearCache);
        DrivingScenery.shared.inspectCache(activity);
        driving.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                prefs.edit().putBoolean(DrivingScenery.OPTION, checked).apply();
                if (!checked) DrivingScenery.shared.clear();
                run();
            }
        });
        current = activity.button("현재 위치 주변 저장");
        current.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!active || "sim".equals(prefs.getString("mode", "auto"))) return;
                // Revalidate at the click, rather than reusing the coordinates last shown.
                source.update(prefs);
                NavInfo fix = source.navigationFix();
                if (fix.position) fetch(fix.latitude, fix.longitude);
                else { notice = "현재 위치가 만료됐습니다. 새 위치를 기다려 주세요."; run(); }
            }
        });
        box.addView(current);
        Button enter = activity.button("좌표 직접 입력");
        box.addView(enter);
        manual = new LinearLayout(activity);
        manual.setOrientation(LinearLayout.VERTICAL);
        box.addView(manual);
        LinearLayout coords = new LinearLayout(activity);
        lat = coord(coords, "위도");
        lon = coord(coords, "경도");
        manual.addView(coords);
        saveManual = activity.button("입력한 위치 저장");
        manual.addView(saveManual);
        manual.setVisibility(View.GONE);
        enter.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                manual.setVisibility(manual.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            }
        });
        saveManual.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                double latitude = coordinate(lat, 85), longitude = coordinate(lon, 180);
                if (!Double.isNaN(latitude) && !Double.isNaN(longitude)) fetch(latitude, longitude);
            }
        });
        box.addView(activity.label("파일 형식 · Overpass JSON (elements)", 13, MUTED));
        pick = activity.button("지도 JSON 불러오기");
        pick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { chooseDocument(); }
        });
        box.addView(pick);
        usb = activity.button("USB 지도 폴더");
        usb.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { listUsb(); }
        });
        box.addView(usb);
        CheckBox auto = new CheckBox(activity);
        auto.setTypeface(UiFont.get(activity.getResources()));
        auto.setTextColor(INK);
        auto.setTextSize(15);
        auto.setMinHeight(activity.dp(44));
        auto.setText("주차 후 홈 Wi-Fi에서 자동 갱신");
        auto.setChecked(prefs.getBoolean(SceneryRefreshService.OPT_IN,false));
        box.addView(auto);
        box.addView(activity.label("HMG-API에 등록한 홈 Wi-Fi에서 저장한 지 7일이 지난 구역의 범위를 지도 서버로 전송합니다.", 13, MUTED));
        autoStatus = activity.label("", 13, MUTED);
        box.addView(autoStatus);
        auto.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton button, boolean checked) {
                prefs.edit().putBoolean(SceneryRefreshService.OPT_IN,checked).apply();
                if (checked) SceneryRefreshService.startIfEnabled(activity);
                else SceneryRefreshService.stop(activity);
                run();
            }
        });
        if (saved != null && saved.getBoolean("scenery.manual")) {
            manual.setVisibility(View.VISIBLE);
            lat.setText(saved.getString("scenery.lat", ""));
            lon.setText(saved.getString("scenery.lon", ""));
        }
        dialog = new AlertDialog.Builder(activity).setView(scroll).setPositiveButton("닫기", null).create();
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override public void onDismiss(DialogInterface d) { main.removeCallbacks(ScenerySettings.this); }
        });
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        dialog.show();
        dialog.getButton(DialogInterface.BUTTON_POSITIVE).setTypeface(UiFont.get(activity.getResources()));
        lastSummaryCount = -1;
        run();
    }

    private void editPhone(final CheckBox driving) {
        LinearLayout fields = new LinearLayout(activity);
        fields.setOrientation(LinearLayout.VERTICAL);
        fields.setPadding(activity.dp(16), 0, activity.dp(16), 0);
        fields.addView(activity.label("휴대폰에서 지도 공유를 시작하고 연결 코드를 입력하세요. 주소를 비우면 핫스팟 게이트웨이를 사용합니다.", 14, INK));
        final EditText host = new EditText(activity);
        host.setSingleLine();
        host.setHint("휴대폰 핫스팟 주소 (자동)");
        host.setText(prefs.getString(DrivingScenery.PHONE, ""));
        fields.addView(host);
        final EditText code = new EditText(activity);
        code.setHint("휴대폰 연결 코드 8자리");
        code.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        code.setText(prefs.getString(DrivingScenery.CODE, ""));
        fields.addView(code);
        final AlertDialog edit = new AlertDialog.Builder(activity).setTitle("휴대폰 지도 공급 연결")
                .setView(fields).setPositiveButton("저장", null).setNegativeButton("취소", null).create();
        edit.show();
        edit.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String ip = host.getText().toString().trim(), pin = code.getText().toString().trim();
                if (!ip.isEmpty() && !kr.carrot.maplink.MapGrid.privateHost(ip)) {
                    host.setError("휴대폰에 표시된 핫스팟 IPv4 주소를 입력하세요."); return;
                }
                if ((!pin.isEmpty() || !ip.isEmpty()) && !pin.matches("[0-9]{8}")) {
                    code.setError("연결 코드 8자리를 입력하세요."); return;
                }
                prefs.edit().putString(DrivingScenery.PHONE, ip).putString(DrivingScenery.CODE, pin).apply();
                DrivingScenery.shared.clear();
                if (!pin.isEmpty()) driving.setChecked(true);
                edit.dismiss();
                notice = pin.isEmpty() ? "Wi-Fi 직접 수신 설정 저장" : "휴대폰 지도 공급 설정 저장";
                run();
            }
        });
    }

    private EditText coord(LinearLayout row, String label) {
        EditText value = new EditText(activity);
        value.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL | InputType.TYPE_NUMBER_FLAG_SIGNED);
        value.setSingleLine(true);
        value.setHint(label);
        value.setContentDescription(label);
        value.setTypeface(UiFont.get(activity.getResources()));
        row.addView(value, new LinearLayout.LayoutParams(0, -2, 1));
        return value;
    }

    private double coordinate(EditText value, int bound) {
        try {
            double parsed = Double.parseDouble(value.getText().toString().trim().replace(',', '.'));
            if (Math.abs(parsed) <= bound) return parsed;
        } catch (NumberFormatException ignored) {}
        notice = (value == lat ? "위도" : "경도") + "는 -" + bound + " ~ " + bound + " 범위의 숫자를 입력하세요.";
        value.setError(notice);
        run();
        return Double.NaN;
    }

    private void fetch(double latitude, double longitude) {
        notice = "";
        SceneryFiles.download(activity, latitude, longitude);
        run();
    }

    private void chooseDocument() {
        Intent request = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            activity.startActivityForResult(request, PICK_MAP);
        } catch (ActivityNotFoundException e) {
            try {
                request.setAction(Intent.ACTION_GET_CONTENT);
                activity.startActivityForResult(request, PICK_MAP);
            } catch (ActivityNotFoundException missing) { listUsb(); }
        }
    }

    void result(int request, int result, Intent data) {
        if (request != PICK_MAP || result != Activity.RESULT_OK || data == null || data.getData() == null) return;
        notice = "";
        SceneryFiles.read(activity, data.getData(), null);
        if (!isOpen()) show(null);
        run();
    }

    private void listUsb() {
        if (scanning || SceneryFiles.busy()) return;
        scanning = true;
        notice = "USB 지도 폴더를 확인하는 중…";
        run();
        new UsbScan(this).start();
    }

    private static final class UsbScan extends Thread {
        final WeakReference<ScenerySettings> owner;
        final Context app;
        UsbScan(ScenerySettings settings) {
            super("tm-usb-maps");
            owner = new WeakReference<ScenerySettings>(settings);
            app = settings.activity.getApplicationContext();
        }
        @Override public void run() {
            ArrayList<File> files;
            try { files = SceneryFiles.usbMaps(app); }
            catch (RuntimeException unavailable) { files = new ArrayList<File>(); }
            final ArrayList<File> result = files;
            new Handler(Looper.getMainLooper()).post(new Runnable() {
                @Override public void run() {
                    ScenerySettings settings = owner.get();
                    if (settings != null) settings.showFiles(result);
                }
            });
        }
    }

    private void showFiles(final ArrayList<File> files) {
        scanning = false;
        notice = files.isEmpty() ? "USB의 HMGAPI/maps 폴더에 Overpass JSON 파일을 넣어 주세요." : "";
        if (!active || !isOpen()) return;
        run();
        if (files.isEmpty()) return;
        String[] labels = new String[files.size()];
        for (int i = 0; i < files.size(); i++) labels[i] = files.get(i).getName() + "\n" + files.get(i).getParent();
        ArrayAdapter<String> rows = new ArrayAdapter<String>(activity, android.R.layout.simple_list_item_1, labels) {
            @Override public View getView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getView(position, convertView, parent);
                item.setTypeface(UiFont.get(activity.getResources()));
                return item;
            }
        };
        usbChooser = new AlertDialog.Builder(activity).setAdapter(rows, new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface d, int i) {
                notice = "";
                SceneryFiles.read(activity, null, files.get(i));
                run();
            }
        }).setNegativeButton("닫기", null).show();
        usbChooser.getButton(DialogInterface.BUTTON_NEGATIVE).setTypeface(UiFont.get(activity.getResources()));
    }

    @Override public void run() {
        main.removeCallbacks(this);
        if (!isOpen()) return;
        SceneryStore.Status saved = SceneryStore.status(activity);
        if (!saved.ready) {
            lastSummaryCount = -1;
            set(count, "수동·USB 저장 구역 확인 중…");
        }
        else if (saved.areas != lastSummaryCount || saved.newestMs != lastSummaryMs
                || !lastOsmBase.equals(saved.newestOsmBase)) {
            set(count, "수동·USB 저장 구역 " + saved.areas + "곳" + (saved.newestMs > 0
                    ? " · 최근 저장 " + date.format(new Date(saved.newestMs)) : "")
                    + (saved.newestOsmBase.isEmpty() ? "" : "\nOSM 자료 기준(UTC) "
                    + saved.newestOsmBase.replace('T', ' ').replace("Z", "")));
            lastSummaryCount = saved.areas;
            lastSummaryMs = saved.newestMs;
            lastOsmBase = saved.newestOsmBase;
        }
        boolean sim = "sim".equals(prefs.getString("mode", "auto"));
        NavInfo fix = active && !sim ? source.navigationFix() : NavInfo.EMPTY;
        if (fix.position) {
            lastLocation = String.format(Locale.US, "%.5f, %.5f", fix.latitude, fix.longitude);
            set(location, "현재 위치  " + lastLocation + (!saved.ready ? ""
                    : saved.covers(fix.latitude, fix.longitude) ? " · 저장 구역 안"
                    : prefs.getBoolean(DrivingScenery.OPTION, false) && DrivingScenery.shared.areaAt(fix.latitude, fix.longitude) != null
                            ? " · 주행 캐시 안" : " · 저장 구역 밖")
                    + (Float.isNaN(fix.headingDeg) ? " · 진행 방향 대기" : ""));
        } else if (sim) set(location, "시뮬레이션 중 · 실차 위치 대기");
        else set(location, lastLocation.isEmpty() ? "현재 위치 수신 대기"
                : "현재 위치 수신 대기 · 마지막 확인 " + lastLocation);
        boolean driving = prefs.getBoolean(DrivingScenery.OPTION, false);
        drivingStatus.setVisibility(driving ? View.VISIBLE : View.GONE);
        if (driving) set(drivingStatus, prefs.getBoolean("scenery_enabled", true)
                ? DrivingScenery.shared.status() : "주변 풍경 표시 꺼짐");
        boolean clearing = DrivingScenery.shared.clearingDisk();
        set(cacheStatus, clearing ? "자동 저장 구역 삭제 중…" : DrivingScenery.shared.cacheSummary());
        clearCache.setEnabled(!clearing);
        boolean auto = prefs.getBoolean(SceneryRefreshService.OPT_IN, false);
        autoStatus.setVisibility(auto ? View.VISIBLE : View.GONE);
        if (auto) set(autoStatus, SceneryRefreshService.status(prefs));
        boolean free = !SceneryFiles.busy() && !scanning;
        current.setEnabled(free && fix.position);
        saveManual.setEnabled(free);
        pick.setEnabled(free);
        usb.setEnabled(free);
        String status = notice.isEmpty() ? SceneryFiles.message() : notice;
        set(feedback, status);
        feedback.setVisibility(status.isEmpty() ? View.GONE : View.VISIBLE);
        if (active) main.postDelayed(this, 500);
    }

    private void set(TextView text, String value) {
        if (!TextUtils.equals(text.getText(), value)) text.setText(value);
    }

    void resume() { active = true; if (isOpen()) run(); }
    void pause() { active = false; main.removeCallbacks(this); }
    void destroy() {
        pause();
        if (usbChooser != null) usbChooser.dismiss();
        if (isOpen()) dialog.dismiss();
    }
}
