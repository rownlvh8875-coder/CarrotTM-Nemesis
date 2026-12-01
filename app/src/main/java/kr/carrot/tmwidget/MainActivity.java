package kr.carrot.tmwidget;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.regex.Pattern;

/** An ordinary launcher activity, also opened by tapping the panel. */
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
    private TextView activeMode;
    private final DriveSource source = new DriveSource();
    private final FramePacer pacer = new FramePacer();
    private String displayedAddress;
    private boolean displayedSimulation, displayedAutomatic;
    private boolean resumed;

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
        preview.setContentDescription("분할 화면 미리보기");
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
        TextView title = label("당근 TM", 23, INK);
        title.setTypeface(UiFont.get(getResources()), Typeface.BOLD);
        form.addView(title);
        activeMode = label("", 15, ACCENT);
        form.addView(activeMode);
        Button orbit = button("3D 주행 화면");
        form.addView(orbit);
        orbit.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                startActivity(new Intent(MainActivity.this, OrbitActivity.class)
                        .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            }
        });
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
                settings.edit().putString("mode", "sim").apply();
                applyMode();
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

    private void applyMode() {
        restartPreview();
        RoadWidget.refresh(this);
    }

    private void restartPreview() {
        handler.removeCallbacks(tick);
        pacer.reset();
        preview.hasContent = false;
        preview.pendingDraw = false;
        if (resumed && preview.getWindowVisibility() == View.VISIBLE) handler.post(tick);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!resumed || preview.getWindowVisibility() != View.VISIBLE) return;
            long started = SystemClock.uptimeMillis();
            source.update(settings);
            boolean simulation = source.simulation();
            boolean automatic = source.automatic();
            String address = source.address();
            if (simulation != displayedSimulation || automatic != displayedAutomatic
                    || !address.equals(displayedAddress)) {
                String label;
                if (simulation) label = "시뮬레이션 모드";
                else if (automatic) label = address.isEmpty() ? "자동 연결 · 콤마 IP 대기" : "자동 연결 · " + address;
                else label = "수동 연결 · " + address;
                activeMode.setText(label);
                displayedAddress = address;
                displayedSimulation = simulation;
                displayedAutomatic = automatic;
            }
            if (preview.getWidth() == 0 || preview.getHeight() == 0) {
                schedule(started, false, false);
                return;
            }
            RoadFrame frame = source.frame();
            if (!preview.show(frame, simulation, source.status(), started)) {
                schedule(started, false, frame != null);
            }
        }
    };

    private void schedule(long started, boolean published, boolean hasScene) {
        if (resumed && preview.getWindowVisibility() == View.VISIBLE) {
            handler.postAtTime(tick, pacer.next(started, SystemClock.uptimeMillis(), published, hasScene));
        }
    }

    private final class Preview extends View {
        private RoadFrame frame;
        private String status;
        private boolean simulation, hasContent, pendingDraw;
        private int width, height;
        private long started;

        Preview() { super(MainActivity.this); }

        boolean show(RoadFrame next, boolean sim, String message, long sampleStart) {
            if (hasContent && next == frame && simulation == sim && message.equals(status)
                    && width == getWidth() && height == getHeight()) return false;
            frame = next;
            simulation = sim;
            status = message;
            width = getWidth();
            height = getHeight();
            hasContent = true;
            pendingDraw = true;
            started = sampleStart;
            invalidate();
            return true;
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (!hasContent || !resumed) return;
            int viewWidth = getWidth(), viewHeight = getHeight();
            if (viewWidth > 0 && viewHeight > 0) {
                float scale = Math.min(1f, Math.min(500f / viewWidth, 430f / viewHeight));
                int logicalWidth = Math.max(1, Math.round(viewWidth * scale));
                int logicalHeight = Math.max(1, Math.round(viewHeight * scale));
                int save = canvas.save();
                canvas.scale((float) viewWidth / logicalWidth, (float) viewHeight / logicalHeight);
                RoadRenderer.paintInto(getResources(), canvas, logicalWidth, logicalHeight,
                        frame, simulation, status);
                canvas.restoreToCount(save);
            }
            if (pendingDraw) {
                pendingDraw = false;
                schedule(started, viewWidth > 0 && viewHeight > 0, frame != null);
            }
        }

        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            if (!resumed || preview != this) return;
            if (visibility == View.VISIBLE) restartPreview();
            else releasePreview();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        applyMode();
    }

    @Override protected void onPause() {
        resumed = false;
        releasePreview();
        super.onPause();
    }

    private void releasePreview() {
        handler.removeCallbacks(tick);
        preview.pendingDraw = false;
        preview.hasContent = false;
        preview.frame = null;
        source.close();
    }

    private int dp(int n) { return Math.round(getResources().getDisplayMetrics().density * n); }

    private TextView label(String text, int size, int color) {
        TextView view = new TextView(this);
        view.setTypeface(UiFont.get(getResources()));
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    private Button button(String text) {
        Button b = new Button(this);
        b.setTypeface(UiFont.get(getResources()));
        b.setText(text);
        b.setTextSize(15);
        b.setTextColor(INK);
        b.setMinHeight(dp(44));
        return b;
    }
}
