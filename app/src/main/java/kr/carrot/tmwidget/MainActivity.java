package kr.carrot.tmwidget;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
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
    private ImageView preview;
    private TextView activeMode;
    private final DriveSource source = new DriveSource();
    private String displayedMode;
    private String lastEmptyStatus;
    private int drawnWidth, drawnHeight;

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

        preview = new ImageView(this);
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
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
        handler.removeCallbacks(tick);
        lastEmptyStatus = null;
        handler.post(tick);
        RoadWidget.refresh(this);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            source.update(settings);
            boolean simulation = source.simulation();
            String label;
            if (simulation) label = "시뮬레이션 모드";
            else if (source.automatic()) label = source.address().isEmpty() ? "자동 연결 · 콤마 IP 대기" : "자동 연결 · " + source.address();
            else label = "수동 연결 · " + source.address();
            if (!label.equals(displayedMode)) {
                activeMode.setText(label);
                displayedMode = label;
            }
            int viewWidth = preview.getWidth(), viewHeight = preview.getHeight();
            if (viewWidth > 0 && viewHeight > 0) {
                float scale = Math.min(1f, Math.min(500f / viewWidth, 430f / viewHeight));
                int width = Math.max(1, Math.round(viewWidth * scale));
                int height = Math.max(1, Math.round(viewHeight * scale));
                RoadFrame frame = source.frame();
                String status = source.status();
                if (frame != null || !status.equals(lastEmptyStatus) || width != drawnWidth || height != drawnHeight) {
                    Bitmap image = RoadRenderer.draw(getResources(), width, height, frame, simulation, status);
                    preview.setImageBitmap(image);
                    drawnWidth = width;
                    drawnHeight = height;
                }
                lastEmptyStatus = frame == null ? status : null;
            }
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onResume() {
        super.onResume();
        applyMode();
    }

    @Override protected void onPause() {
        releasePreview();
        super.onPause();
    }

    private void releasePreview() {
        handler.removeCallbacks(tick);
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
