package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.regex.Pattern;

/** Settings opened from the full-screen navigation view. */
public final class MainActivity extends Activity {
    private static final int INK = Color.rgb(238, 242, 246);
    private static final int MUTED = Color.rgb(171, 185, 198);
    private static final int SURFACE = Color.rgb(19, 27, 35);
    private static final int ACCENT = Color.rgb(255, 171, 97);
    private static final Pattern HOST = Pattern.compile("[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*");
    private final Handler handler = new Handler();
    private SharedPreferences settings;
    private EditText hostInput, portInput;
    private Preview preview;
    private String displayedReplayStatus;
    private final DriveSource source = new DriveSource(this, false);
    private TextView activeMode, performanceText, hdImportStatus;
    private long nextDeviceSample;
    private boolean samplingDevice;
    private String deviceStatus = "기기 상태 측정 중…";
    private final Runnable refreshPerformance = new Runnable() {
        @Override public void run() {
            handler.removeCallbacks(this);
            if (!resumed || performanceText.getVisibility() != View.VISIBLE) return;
            if (!samplingDevice && SystemClock.elapsedRealtime() >= nextDeviceSample) sampleDevice();
            String text = deviceStatus + "\n\n" + RenderDiagnostics.display() + "\n\n" + HdLaneDiagnostics.display();
            if (!android.text.TextUtils.equals(performanceText.getText(), text)) performanceText.setText(text);
            handler.postDelayed(this, 1000);
        }
    };
    private void sampleDevice() {
        samplingDevice = true;
        nextDeviceSample = SystemClock.elapsedRealtime() + 60000;
        new Thread(new Runnable() {
            @Override public void run() {
                String result;
                try { result = DeviceDiagnostics.measure(getApplicationContext()).display(); }
                catch (RuntimeException unavailable) { result = "기기 상태를 읽을 수 없습니다."; }
                final String text = result;
                handler.post(new Runnable() {
                    @Override public void run() {
                        samplingDevice = false;
                        deviceStatus = text;
                        refreshPerformance.run();
                    }
                });
            }
        }, "tm-device-display").start();
    }

    private String displayedAddress;
    private boolean displayedSimulation, displayedAutomatic;
    private boolean resumed, automaticCamera;
    private HistoryDialog history;
    private ScenerySettings scenery;
    private RecordingSettings recording;
    private DiagnosticsSettings diagnosticExport;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("widget", MODE_PRIVATE);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        boolean wide = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        LinearLayout root = new LinearLayout(this);
        root.setBackgroundColor(Color.rgb(10, 16, 22));
        root.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        root.setFocusableInTouchMode(true);
        setContentView(root);

        preview = new Preview();
        preview.setContentDescription("3D 주행 미리보기");
        root.addView(preview, wide ? new LinearLayout.LayoutParams(0, -1, 1.0f)
                : new LinearLayout.LayoutParams(-1, 0, 0.48f));

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(SURFACE);
        root.addView(scroll, wide ? new LinearLayout.LayoutParams(0, -1, 1.18f)
                : new LinearLayout.LayoutParams(-1, 0, 0.52f));
        LinearLayout form = new LinearLayout(this);
        form.setPadding(dp(16), dp(14), dp(16), dp(14));
        form.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(form);
        TextView title = label("3D 내비 설정", 23, INK);
        form.addView(title);
        activeMode = label("", 15, ACCENT);
        form.addView(activeMode);
        Button orbit = button("3D 내비로 돌아가기");
        form.addView(orbit);
        orbit.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                finish();
            }
        });
        Button diagnostics = button("내비 수신 기록");
        form.addView(diagnostics);
        diagnostics.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openHistory(false, 0); }
        });
        Button performance = button("렌더링 성능 진단");
        form.addView(performance);
        performanceText = label("", 14, INK);
        form.addView(performanceText);
        performanceText.setVisibility(View.GONE);
        performance.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                nextDeviceSample = 0;
                performanceText.setVisibility(performanceText.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
                refreshPerformance.run();
            }
        });
        diagnosticExport = new DiagnosticsSettings(this, form);
        CheckBox minimalTheme = new CheckBox(this);
        minimalTheme.setText("미니멀 테마");
        minimalTheme.setTextSize(14);
        minimalTheme.setTextColor(INK);
        minimalTheme.setTypeface(UiFont.get(getResources()));
        minimalTheme.setMinHeight(dp(44));
        boolean minimal = settings.getBoolean(SceneTheme.MINIMAL_SETTING, false);
        minimalTheme.setChecked(minimal);
        preview.renderer.setTheme(SceneTheme.fromSetting(minimal));
        minimalTheme.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton button, boolean checked) {
                settings.edit().putBoolean(SceneTheme.MINIMAL_SETTING, checked).apply();
                preview.renderer.setTheme(SceneTheme.fromSetting(checked));
                preview.hasContent = false;
                frames.wake();
            }
        });
        form.addView(minimalTheme);
        automaticCamera = settings.getBoolean(AutoCamera.SETTING, true);
        addDisplayOption(form, "자동 시점", AutoCamera.SETTING);
        for (MotionOption effect : MotionOption.values()) addDisplayOption(form, effect.label, effect.key, true);
        preview.renderer.setMotionMask(MotionOption.mask(settings));
        addDisplayOption(form, "자동 낮·밤 테마", OrbitActivity.DAYLIGHT_SETTING);
        addDisplayOption(form, "조향각·제동압·P단 시점 표시", VehicleReadings.DISPLAY_SETTING);
        addDisplayOption(form, "다른 화면에서 3D 내비 복귀 버튼 표시", FloatingBar.SETTING);
        String floatingError = settings.getString(FloatingBar.LAST_ERROR, "");
        if (!floatingError.isEmpty())
            form.addView(label("복귀 버튼을 표시하지 못했습니다 (" + floatingError + "). 헤드유닛이 다른 앱 위 창을 막았을 수 있습니다.", 13, MUTED));
        scenery = new ScenerySettings(this, source, settings);
        scenery.addControls(form);
        form.addView(label("차선 지도 출처 · 국토교통부 국토지리정보원 정밀도로지도 (좌표 변환·단순화)", 14, MUTED));
        Button hdImport = button("USB 정밀차선 지도 가져오기");
        form.addView(hdImport);
        hdImportStatus = label("", 14, MUTED);
        form.addView(hdImportStatus);
        hdImport.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View view) { HdLaneStore.importUsb(getApplicationContext()); }
        });
        recording = new RecordingSettings(this, form);
        form.addView(label("CarrotNavi에서 콤마 IP를 자동으로 읽습니다.", 14, MUTED));
        Button automatic = button("자동 연결 사용");
        form.addView(automatic);
        automatic.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                int port = readPort();
                if (port < 1) return;
                settings.edit().putString("mode", "auto").putInt("port", port).apply();
                applyMode();
            }
        });
        Button sim = button("시뮬레이션 보기");
        form.addView(sim);
        sim.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                settings.edit().putString("mode", "sim").remove("replay_session").apply();
                applyMode();
            }
        });

        Button replay = button("저장된 주행 기록 재생");
        form.addView(replay);
        replay.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ReplayPicker.show(MainActivity.this, settings, new Runnable() {
                    @Override public void run() { finish(); }
                });
            }
        });

        TextView address = label("직접 연결할 주소", 16, INK);
        address.setPadding(0, dp(10), 0, dp(2));
        form.addView(address);
        hostInput = new EditText(this);
        hostInput.setId(0x100011);
        hostInput.setSingleLine();
        hostInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        hostInput.setTypeface(UiFont.get(getResources()));
        hostInput.setHint("수동 연결 시 콤마 IP 입력");
        hostInput.setText(settings.getString("host", ""));
        hostInput.setSelectAllOnFocus(true);
        hostInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(253)});
        address.setLabelFor(hostInput.getId());
        form.addView(hostInput);
        LinearLayout portRow = new LinearLayout(this);
        portRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView portLabel = label("포트", 16, INK);
        portRow.addView(portLabel);
        portInput = new EditText(this);
        portInput.setId(0x100012);
        portInput.setInputType(InputType.TYPE_CLASS_NUMBER);
        portInput.setSingleLine();
        portInput.setTypeface(UiFont.get(getResources()));
        portInput.setSelectAllOnFocus(true);
        portInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(5)});
        portInput.setText(String.valueOf(settings.getInt("port", 7000)));
        portLabel.setLabelFor(portInput.getId());
        portRow.addView(portInput, new LinearLayout.LayoutParams(dp(100), -2));
        form.addView(portRow);
        Button connect = button("직접 연결");
        form.addView(connect);
        connect.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { connect(); }
        });
        if (state != null && state.getBoolean("historyOpen")) {
            openHistory(state.getBoolean("historyPast"), state.getInt("historyIndex"));
        }
        if (state != null) scenery.restore(state);
    }

    private void addDisplayOption(LinearLayout form, String title, final String key) {
        addDisplayOption(form, title, key, false);
    }

    private void addDisplayOption(LinearLayout form, String title, final String key, final boolean motionOption) {
        CheckBox choice = new CheckBox(this);
        choice.setText(title);
        choice.setTextSize(14);
        choice.setTextColor(INK);
        choice.setTypeface(UiFont.get(getResources()));
        choice.setMinHeight(dp(44));
        final boolean cameraOption = AutoCamera.SETTING.equals(key);
        choice.setChecked(settings.getBoolean(key, cameraOption || motionOption || FloatingBar.SETTING.equals(key)));
        choice.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton button, boolean checked) {
                settings.edit().putBoolean(key, checked).apply();
                if (motionOption) {
                    preview.renderer.setMotionMask(MotionOption.mask(settings));
                    preview.hasContent = false;
                    frames.wake();
                }
                if (cameraOption) {
                    automaticCamera = checked;
                    if (!checked) preview.camera = new AutoCamera();
                    restartPreview();
                }
            }
        });
        form.addView(choice);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        scenery.save(out);
        if (history != null) {
            out.putBoolean("historyOpen", true);
            out.putBoolean("historyPast", history.past);
            out.putInt("historyIndex", history.index);
        }
    }

    private void openHistory(boolean past, int index) {
        if (history != null) return;
        history = new HistoryDialog(past, index);
        history.show();
    }

    private final class HistoryDialog implements Runnable {
        private final SimpleDateFormat time = new SimpleDateFormat("MM.dd HH:mm:ss", Locale.KOREA);
        private final LinearLayout content = new LinearLayout(MainActivity.this);
        private final TextView summary = label("", 15, ACCENT);
        private final TextView fields = label("", 15, INK);
        private final Button current = button("현재 실차 수신"), records = button("최근 연결 기록");
        private final Button newer = button("더 최근 기록"), older = button("더 이전 기록");
        private final LinearLayout pager = new LinearLayout(MainActivity.this);
        private final ScrollView scroll = new ScrollView(MainActivity.this);
        private AlertDialog dialog;
        private boolean past;
        private int index;

        HistoryDialog(boolean past, int index) { this.past = past; this.index = index; }

        void show() {
            LinearLayout root = new LinearLayout(MainActivity.this);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setPadding(dp(12), dp(8), dp(12), 0);
            root.setBackgroundColor(SURFACE);
            LinearLayout tabs = new LinearLayout(MainActivity.this);
            root.addView(tabs);
            addTab(tabs, current, false);
            addTab(tabs, records, true);
            root.addView(scroll, new LinearLayout.LayoutParams(-1, -2));
            content.setOrientation(LinearLayout.VERTICAL);
            content.setPadding(dp(4), dp(10), dp(4), dp(12));
            scroll.addView(content);
            content.addView(summary);
            fields.setPadding(0, dp(8), 0, dp(4));
            fields.setLineSpacing(dp(2), 1);
            content.addView(fields);
            content.addView(pager);
            pager.addView(newer);
            pager.addView(older);
            newer.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { select(index - 1); }
            });
            older.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { select(index + 1); }
            });
            dialog = new AlertDialog.Builder(MainActivity.this).setView(root)
                    .setPositiveButton("닫기", null).create();
            dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
                @Override public void onDismiss(DialogInterface d) {
                    handler.removeCallbacks(HistoryDialog.this);
                    if (history == HistoryDialog.this) history = null;
                    frames.wake();
                }
            });
            dialog.show();
            dialog.getButton(DialogInterface.BUTTON_POSITIVE).setTypeface(UiFont.get(getResources()));
            run();
        }

        void addTab(LinearLayout row, Button tab, final boolean historyPage) {
            row.addView(tab, new LinearLayout.LayoutParams(0, -2, 1));
            tab.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    past = historyPage;
                    select(0);
                }
            });
        }

        void select(int next) {
            index = Math.max(0, next);
            scroll.scrollTo(0, 0);
            run();
        }

        private void updateText(TextView view, CharSequence next) {
            if (!android.text.TextUtils.equals(view.getText(), next)) view.setText(next);
        }

        @Override public void run() {
            handler.removeCallbacks(this);
            if (history != this || !dialog.isShowing()) return;
            NavHistory.Snapshot data = NavHistory.snapshot(settings, SystemClock.elapsedRealtime());
            current.setEnabled(past);
            records.setEnabled(!past);
            pager.setVisibility(past && data.sessions.length > 1 ? View.VISIBLE : View.GONE);
            String heading;
            StringBuilder rows = new StringBuilder();
            if (!past) {
                boolean sim = "sim".equals(settings.getString("mode", "auto"));
                heading = sim ? "시뮬레이션 중 · 실차 기록 제외" : data.live ? "현재 실차 연결" : "실차 연결 대기";
                if (!sim) {
                    appendTunnelLoss(rows, data.sessions.length == 0 ? null : data.sessions[0]);
                    rows.append("콤마 추가 서비스 수신\n").append(source.surveyStatus()).append("\n\n");
                    appendCarSignals(rows, source.carSignalStatus());
                }
                if (data.live) appendReport(rows, data, data.sessions[0]);
                else rows.append("실차 연결 후 항목별 수신 여부를 표시합니다.");
            } else if (data.sessions.length == 0) {
                heading = "저장된 실차 연결 기록이 없습니다.";
            } else {
                index = Math.min(index, data.sessions.length - 1);
                NavHistory.Session session = data.sessions[index];
                heading = time.format(new Date(session.start)) + " – " + time.format(new Date(session.end));
                appendTunnelLoss(rows, session);
                appendReport(rows, data, session);
                newer.setEnabled(index > 0);
                older.setEnabled(index + 1 < data.sessions.length);
            }
            updateText(summary, heading);
            updateText(fields, rows.toString());
            if (resumed) handler.postDelayed(this, 1000);
        }

        private void appendTunnelLoss(StringBuilder rows, NavHistory.Session session) {
            rows.append("터널 안 위치 손실 시간 · GRT 순정 내비\n");
            if (session == null || session.tunnelState == 0) {
                rows.append("관측 기록 없음");
            } else {
                String status = session.tunnelState == TunnelSignalDiagnostics.COMPLETE ? "관측 완료"
                        : session.tunnelState == TunnelSignalDiagnostics.INTERRUPTED ? "관측 중단" : "중간 기록";
                rows.append("최근 구간 ").append(String.format(java.util.Locale.KOREA, "%.2f초", session.tunnelLossMs / 1000.0))
                        .append(" · ").append(status);
            }
            rows.append("\nGRT 패킷의 유효한 위치를 받지 못한 시간의 합계\n\n");
        }

        private void appendCarSignals(StringBuilder rows, int status) {
            rows.append("콤마 carState · 차량 신호   ");
            if (status < 0) {
                String reason = status == CompactParser.SIGNALS_UNSUPPORTED ? "지원하지 않는 레코드"
                        : status == CompactParser.SIGNALS_STALE ? "수신 지연 (1초 이상)" : "미수신";
                rows.append(reason).append('\n');
            } else {
                rows.append("수신\n");
                appendSignal(rows, "제동등", status, RoadFrame.BRAKE_LIGHTS);
                appendSignal(rows, "좌측 방향지시등", status, RoadFrame.BLINK_LEFT);
                appendSignal(rows, "우측 방향지시등", status, RoadFrame.BLINK_RIGHT);
                appendSignal(rows, "좌측 후측방", status, RoadFrame.BLIND_LEFT);
                appendSignal(rows, "우측 후측방", status, RoadFrame.BLIND_RIGHT);
            }
            rows.append('\n');
        }

        private void appendSignal(StringBuilder rows, String name, int status, int bit) {
            rows.append(name).append((status & bit) != 0 ? "   켜짐\n" : "   꺼짐\n");
        }

        private void appendReport(StringBuilder rows, NavHistory.Snapshot data, NavHistory.Session session) {
            appendSource(rows, "콤마 내비", NavHistory.COMMA, data, session);
            appendSource(rows, "GRT 순정 내비", NavHistory.GRT, data, session);
            appendSource(rows, "콤마 carrotMan (GRT 중계)", NavHistory.CARROTMAN, data, session);
            if (session.frames30 > 0 || session.frames20 > 0 || session.frames15 > 0) {
                rows.append("\n전체 화면 그리기 목표별 횟수\n30 FPS ").append(session.frames30)
                        .append("회 · 20 FPS ").append(session.frames20).append("회 · 15 FPS ")
                        .append(session.frames15).append("회\n");
                if (session.gaps > 0) {
                    long meanMs = Math.round((double) session.totalGapUs / session.gaps / 1000);
                    rows.append("연속 갱신 간격   평균 ").append(meanMs).append(" ms · ")
                            .append(session.gaps).append("구간\n");
                }
            }
            rows.append(past ? "\n항목별 마지막 확인" : "\n현재 수신 항목");
            for (int i = 0; i < NavHistory.LABELS.length; i++) {
                boolean comma = past ? session.fieldSeen(NavHistory.COMMA, i) > 0 : data.fieldPresent(NavHistory.COMMA, i);
                boolean grt = past ? session.fieldSeen(NavHistory.GRT, i) > 0 : data.fieldPresent(NavHistory.GRT, i);
                boolean relay = past ? session.fieldSeen(NavHistory.CARROTMAN, i) > 0 : data.fieldPresent(NavHistory.CARROTMAN, i);
                boolean merged = past ? session.fieldSeen(NavHistory.MERGED, i) > 0 : data.fieldPresent(NavHistory.MERGED, i);
                rows.append('\n').append(NavHistory.LABELS[i]).append("   ");
                if (!comma && !grt && !relay && !merged) {
                    rows.append(past && !session.tracksSources && i >= NavHistory.LEGACY_FIELDS ? "이전 버전 기록 없음" : "미수신");
                    continue;
                }
                rows.append("수신");
                if (comma) appendFieldSource(rows, "콤마", session.fieldSeen(NavHistory.COMMA, i));
                if (grt) appendFieldSource(rows, "GRT", session.fieldSeen(NavHistory.GRT, i));
                if (relay) appendFieldSource(rows, "carrotMan", session.fieldSeen(NavHistory.CARROTMAN, i));
                if (past && !comma && !grt && !relay) rows.append(" · ").append(time.format(new Date(session.fieldSeen(NavHistory.MERGED, i))));
                if (!past && !merged) rows.append(" · 통합 안내에서 제외");
            }
        }

        private void appendSource(StringBuilder rows, String title, int source,
                                  NavHistory.Snapshot data, NavHistory.Session session) {
            rows.append(title).append("   ");
            long last = session.sourceSeen(source);
            if (!past) rows.append(data.sourcePresent(source) ? "수신" : "미수신");
            if (last > 0) {
                if (!past) rows.append(" · ");
                rows.append("마지막 확인 ").append(time.format(new Date(last)));
            } else if (past) {
                rows.append("기록 없음");
            }
            rows.append('\n');
        }

        private void appendFieldSource(StringBuilder rows, String label, long when) {
            rows.append(" · ").append(label);
            if (past) rows.append(' ').append(time.format(new Date(when)));
        }

    }

    private void connect() {
        String host = hostInput.getText().toString().trim();
        if (!validHost(host)) {
            hostInput.setError("콤마 IP 또는 호스트 이름을 입력하세요.");
            hostInput.requestFocus();
            return;
        }
        int port = readPort();
        if (port < 1) return;
        settings.edit().putString("host", host).putInt("port", port).putString("mode", "manual").apply();
        applyMode();
    }

    private int readPort() {
        int port;
        try {
            port = Integer.parseInt(portInput.getText().toString());
        } catch (NumberFormatException e) {
            port = 0;
        }
        if (port < 1 || port > 65535) {
            portInput.setError("1부터 65535 사이의 포트를 입력하세요.");
            portInput.requestFocus();
            return -1;
        }
        return port;
    }

    static boolean validHost(String value) {
        if (value.length() > 253 || !HOST.matcher(value).matches()) return false;
        String[] labels = value.split("\\.");
        if (value.matches("[0-9.]+")) {
            if (labels.length != 4) return false;
            for (String octet : labels) {
                if (octet.length() > 3 || Integer.parseInt(octet) > 255) return false;
            }
        }
        for (String label : labels) if (label.length() > 63) return false;
        return true;
    }

    void applyMode() {
        restartPreview();
    }

    private void restartPreview() {
        preview.hasContent = false;
        preview.camera.pause(SystemClock.elapsedRealtime());
        preview.renderer.resetTransitions();
        if (resumed && preview.getWindowVisibility() == View.VISIBLE) frames.start();
    }

    private final UiFrameLoop frames = new UiFrameLoop(RenderDiagnostics.PREVIEW) {
        @Override int sample() {
            source.update(settings);
            String importStatus = HdLaneStore.message();
            if (!android.text.TextUtils.equals(hdImportStatus.getText(), importStatus)) hdImportStatus.setText(importStatus);
            boolean simulation = source.simulation();
            boolean automatic = source.automatic();
            String address = source.address();
            String replayStatus = source.replaying() ? source.status() : "";
            if (!replayStatus.equals(displayedReplayStatus) || simulation != displayedSimulation || automatic != displayedAutomatic
                    || !address.equals(displayedAddress)) {
                String label;
                if (source.replaying()) label = "주행 기록 · " + replayStatus;
                else if (simulation) label = "시뮬레이션 모드";
                else if (automatic) label = address.isEmpty() ? "자동 연결 · 콤마 IP 대기" : "자동 연결 · " + address;
                else label = "수동 연결 · " + address;
                activeMode.setText(label);
                displayedReplayStatus = replayStatus;
                displayedAddress = address;
                displayedSimulation = simulation;
                displayedAutomatic = automatic;
            }
            if ((history != null && history.dialog.isShowing()) || scenery.isOpen()) {
                if (!simulation) source.frame();
                return UiCadence.EMPTY;
            }
            if (preview.getWidth() <= 0 || preview.getHeight() <= 0) return UiCadence.EMPTY;
            RoadFrame frame = source.frame();
            preview.renderer.setReplayTime(source.replayTime());
            preview.renderer.setReplayWallTime(source.replayWallTime());
            if (preview.show(frame)) return UiCadence.CHANGED;
            return frame == null ? UiCadence.EMPTY : UiCadence.UNCHANGED;
        }
    };

    private final class Preview extends View {
        private RoadFrame frame;
        private AutoCamera camera = new AutoCamera();
        private final OrbitRenderer renderer = new OrbitRenderer();
        private boolean hasContent;
        private int width, height;

        Preview() { super(MainActivity.this); }

        @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) {
            super.onSizeChanged(w, h, oldw, oldh);
            DeviceDiagnostics.rememberView(settings, true, w, h);
            nextDeviceSample = 0;
        }

        boolean show(RoadFrame next) {
            boolean moved = camera.sample(automaticCamera, next, -1, SystemClock.elapsedRealtime());
            renderer.setCameraInMotion(camera.manualGestureActive());
            boolean motionChanged = renderer.sampleMotion(next, source.motionSource());
            boolean hdChanged = renderer.setHdLanes(source.hdLanes());
            if (!hdChanged && !motionChanged && !moved && hasContent && next == frame && width == getWidth() && height == getHeight()
                    && !renderer.animating()) return false;
            frame = next;
            width = getWidth();
            height = getHeight();
            hasContent = true;
            invalidate();
            return true;
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (!hasContent || !resumed) return;
            long started = System.nanoTime();
            int viewWidth = getWidth(), viewHeight = getHeight();
            if (viewWidth > 0 && viewHeight > 0) {
                float scale = Math.min(1f, Math.min(500f / viewWidth, 430f / viewHeight));
                int logicalWidth = Math.max(1, Math.round(viewWidth * scale));
                int logicalHeight = Math.max(1, Math.round(viewHeight * scale));
                int save = canvas.save();
                canvas.scale((float) viewWidth / logicalWidth, (float) viewHeight / logicalHeight);
                renderer.draw(canvas, logicalWidth, logicalHeight, frame, camera.yaw, camera.pitch, camera.zoom, getResources());
                canvas.restoreToCount(save);
                frames.drawn(started, renderer.stages);
            }
        }

        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            if (!resumed || preview != this) return;
            if (visibility == View.VISIBLE) restartPreview();
            else releasePreview();
        }
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW && preview != null) {
            source.trimScenery();
            preview.renderer.trimCaches();
            preview.frame = null;
            preview.hasContent = false;
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        applyMode();
        if (history != null) history.run();
        scenery.resume();
        recording.run();
        nextDeviceSample = 0;
        refreshPerformance.run();
        diagnosticExport.resume();
    }

    @Override protected void onPause() {
        resumed = false;
        if (history != null) handler.removeCallbacks(history);
        scenery.pause();
        recording.pause();
        handler.removeCallbacks(refreshPerformance);
        diagnosticExport.pause();
        releasePreview();
        super.onPause();
    }

    private void releasePreview() {
        frames.stop();
        preview.hasContent = false;
        preview.renderer.resetTransitions();
        preview.frame = null;
        source.closeAfterViewChange(this);
        NavHistory.flush(settings);
    }

    @Override protected void onDestroy() {
        if (history != null) history.dialog.dismiss();
        scenery.destroy();
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (scenery != null) scenery.result(request, result, data);
    }

    int dp(int n) { return Math.round(getResources().getDisplayMetrics().density * n); }

    TextView label(String text, int size, int color) {
        TextView view = new TextView(this);
        view.setTypeface(UiFont.get(getResources()));
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    Button button(String text) {
        Button b = new Button(this);
        b.setTypeface(UiFont.get(getResources()));
        b.setText(text);
        b.setTextSize(15);
        b.setTextColor(INK);
        b.setMinHeight(dp(44));
        return b;
    }
}
