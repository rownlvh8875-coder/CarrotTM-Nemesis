package kr.carrot.tmwidget;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Full-screen view opened from the panel. Touch only changes the local camera. */
public final class OrbitActivity extends Activity {
    private static final int TEXT = 0xffedf3f3;
    private static final int MUTED = 0xffb2c3ca;
    private static final int PANEL = 0xe213202a;
    private static final int EDGE = 0xff384951;
    private static final int SIM = 0xffffb576;
    private static final int LIVE = 0xff73dfcd;
    private static final float DEFAULT_PITCH = 28f;

    private final DriveSource source = new DriveSource();
    private final Handler handler = new Handler();
    private final FramePacer pacer = new FramePacer();
    private SharedPreferences settings;
    private OrbitView scene;
    private TextView mode, connection, speed, limit, hint;
    private View speedRow, metrics;
    private boolean resumed;
    private String displayedStatus;
    private int displayedMode = -1, displayedSpeed = -2, displayedLimit = -2;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        settings = getSharedPreferences("widget", MODE_PRIVATE);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff101b26);
        setContentView(root);
        scene = new OrbitView(this);
        root.addView(scene, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.TOP);
        FrameLayout.LayoutParams topLayout = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP);
        topLayout.setMargins(dp(12), dp(12), dp(12), 0);
        root.addView(top, topLayout);
        LinearLayout sourceBox = box();
        mode = text(14, TEXT);
        mode.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        connection = text(13, MUTED);
        connection.setSingleLine(true);
        connection.setEllipsize(TextUtils.TruncateAt.END);
        connection.setMaxWidth(dp(156));
        sourceBox.addView(mode);
        sourceBox.addView(connection);
        top.addView(sourceBox);
        top.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1f));

        LinearLayout readouts = box();
        readouts.setGravity(Gravity.RIGHT);
        metrics = readouts;
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        speedRow = row;
        speed = text(27, TEXT);
        speed.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        row.addView(speed);
        TextView unit = text(12, MUTED);
        unit.setText("km/h");
        unit.setPadding(dp(4), 0, 0, 0);
        row.addView(unit);
        readouts.addView(row);
        limit = text(13, SIM);
        readouts.addView(limit);
        top.addView(readouts);
        metrics.setVisibility(View.GONE);

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setGravity(Gravity.CENTER_HORIZONTAL);
        FrameLayout.LayoutParams bottomLayout = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        bottomLayout.setMargins(dp(4), 0, dp(4), dp(8));
        root.addView(bottom, bottomLayout);
        hint = text(12, MUTED);
        hint.setText("한 손가락으로 회전 · 두 손가락으로 확대/축소");
        hint.setPadding(dp(10), dp(3), dp(10), dp(3));
        hint.setBackground(rounded(PANEL, false));
        bottom.addView(hint);
        LinearLayout actions = new LinearLayout(this);
        actions.setGravity(Gravity.CENTER);
        bottom.addView(actions);
        addAction(actions, "뒤로", new View.OnClickListener() {
            @Override public void onClick(View view) { finish(); }
        });
        addAction(actions, "기본 시점", new View.OnClickListener() {
            @Override public void onClick(View view) {
                scene.yaw = 0;
                scene.pitch = DEFAULT_PITCH;
                scene.zoom = 1;
                scene.postInvalidateOnAnimation();
            }
        });
        addAction(actions, "설정", new View.OnClickListener() {
            @Override public void onClick(View view) {
                startActivity(new Intent(OrbitActivity.this, MainActivity.class)
                        .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            }
        });

        if (state != null) {
            scene.yaw = state.getFloat("yaw", 0f);
            scene.pitch = state.getFloat("pitch", DEFAULT_PITCH);
            scene.zoom = state.getFloat("zoom", 1f);
            if (state.getBoolean("explored")) hideHint();
        } else applyPanelView(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyPanelView(intent);
    }

    private void applyPanelView(Intent intent) {
        if (!intent.hasExtra(RoadWidget.EXTRA_VIEW)) return;
        scene.yaw = RoadWidget.yawDegrees(intent.getIntExtra(RoadWidget.EXTRA_VIEW, 0));
        scene.pitch = DEFAULT_PITCH;
        scene.zoom = 1;
        scene.postInvalidateOnAnimation();
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putFloat("yaw", scene.yaw);
        state.putFloat("pitch", scene.pitch);
        state.putFloat("zoom", scene.zoom);
        state.putBoolean("explored", hint.getVisibility() != View.VISIBLE);
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        resumeUpdates();
    }

    @Override protected void onPause() {
        resumed = false;
        pauseUpdates();
        super.onPause();
    }

    private void resumeUpdates() {
        handler.removeCallbacks(sample);
        scene.pendingSample = false;
        pacer.reset();
        if (resumed && scene.getWindowVisibility() == View.VISIBLE) handler.post(sample);
    }

    private void pauseUpdates() {
        handler.removeCallbacks(sample);
        scene.renderer.setCameraInMotion(false);
        scene.frame = null;
        scene.pendingSample = false;
        scene.hasSample = false;
        source.close();
    }

    private final Runnable sample = new Runnable() {
        @Override public void run() {
            if (!resumed || scene.getWindowVisibility() != View.VISIBLE) return;
            long started = SystemClock.uptimeMillis();
            source.update(settings);
            RoadFrame next = source.frame();
            updateReadouts(next, source.simulation(), source.status());
            if (!scene.hasSample || scene.frame != next) {
                scene.frame = next;
                scene.hasSample = true;
                if (scene.getWidth() > 0 && scene.getHeight() > 0) {
                    scene.sampleStart = started;
                    scene.pendingSample = true;
                    scene.postInvalidateOnAnimation();
                    return;
                }
            }
            schedule(started, false);
        }
    };

    private void schedule(long started, boolean published) {
        if (resumed && scene.getWindowVisibility() == View.VISIBLE) {
            handler.postAtTime(sample, pacer.next(started, SystemClock.uptimeMillis(),
                    published, scene.frame != null));
        }
    }

    private void updateReadouts(RoadFrame frame, boolean simulation, String status) {
        int currentMode = simulation ? 2 : frame != null ? 1 : 0;
        if (currentMode != displayedMode) {
            mode.setText(simulation ? "SIM" : "LIVE");
            mode.setTextColor(simulation ? SIM : currentMode == 1 ? LIVE : MUTED);
            displayedMode = currentMode;
        }
        if (!status.equals(displayedStatus)) {
            connection.setText(status);
            displayedStatus = status;
        }
        int actual = frame == null ? -1 : frame.speedKph;
        int maximum = frame == null ? -1 : frame.limitKph;
        if (actual == displayedSpeed && maximum == displayedLimit) return;
        if (actual != displayedSpeed) {
            speedRow.setVisibility(actual >= 0 ? View.VISIBLE : View.GONE);
            if (actual >= 0) speed.setText(String.valueOf(actual));
            displayedSpeed = actual;
        }
        if (maximum != displayedLimit) {
            limit.setVisibility(maximum > 0 ? View.VISIBLE : View.GONE);
            if (maximum > 0) limit.setText("제한 " + maximum + " km/h");
            displayedLimit = maximum;
        }
        metrics.setVisibility(actual >= 0 || maximum > 0 ? View.VISIBLE : View.GONE);
    }

    private void hideHint() {
        if (hint.getVisibility() == View.VISIBLE) hint.setVisibility(View.GONE);
    }

    private final class OrbitView extends View {
        private final OrbitRenderer renderer = new OrbitRenderer();
        private final ScaleGestureDetector pinch;
        private final int slop;
        private RoadFrame frame;
        private float yaw, pitch = DEFAULT_PITCH, zoom = 1;
        private float startX, startY, lastX, lastY;
        private int pointer = MotionEvent.INVALID_POINTER_ID;
        private boolean dragging, hadMultiple, pendingSample, hasSample;
        private long sampleStart;

        OrbitView(Context context) {
            super(context);
            setContentDescription("회전 가능한 3D 주행 화면");
            setClickable(true);
            slop = ViewConfiguration.get(context).getScaledTouchSlop();
            pinch = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                @Override public boolean onScale(ScaleGestureDetector detector) {
                    float factor = detector.getScaleFactor();
                    if (!(factor > 0) || Float.isInfinite(factor)) return false;
                    renderer.setCameraInMotion(true);
                    zoom = Math.max(.55f, Math.min(2.2f, zoom * factor));
                    hideHint();
                    postInvalidateOnAnimation();
                    return true;
                }
            });
            pinch.setQuickScaleEnabled(false);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (!resumed) return;
            renderer.draw(canvas, getWidth(), getHeight(), frame, yaw, pitch, zoom, getResources());
            if (pendingSample) {
                pendingSample = false;
                schedule(sampleStart, true);
            }
        }

        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            if (!resumed || scene != this) return;
            if (visibility == View.VISIBLE) resumeUpdates();
            else pauseUpdates();
        }

        private void track(MotionEvent event, int index) {
            pointer = event.getPointerId(index);
            startX = lastX = event.getX(index);
            startY = lastY = event.getY(index);
            dragging = false;
        }

        @Override public boolean onTouchEvent(MotionEvent event) {
            pinch.onTouchEvent(event);
            switch (event.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    track(event, 0);
                    hadMultiple = false;
                    return true;
                case MotionEvent.ACTION_POINTER_DOWN:
                    hadMultiple = true;
                    return true;
                case MotionEvent.ACTION_POINTER_UP:
                    if (event.getPointerCount() == 2) {
                        track(event, event.getActionIndex() == 0 ? 1 : 0);
                    }
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (event.getPointerCount() != 1 || pinch.isInProgress()) return true;
                    int index = event.findPointerIndex(pointer);
                    if (index < 0) return true;
                    float x = event.getX(index);
                    float y = event.getY(index);
                    if (!dragging && Math.abs(x-startX) < slop && Math.abs(y-startY) < slop) return true;
                    dragging = true;
                    renderer.setCameraInMotion(true);
                    float next = (yaw - (x-lastX) * 300f / Math.max(1, getWidth())) % 360f;
                    yaw = next < 0 ? next + 360f : next;
                    pitch = Math.max(10f, Math.min(82f, pitch + (y-lastY) * 100f / Math.max(1, getHeight())));
                    lastX = x;
                    lastY = y;
                    hideHint();
                    postInvalidateOnAnimation();
                    return true;
                case MotionEvent.ACTION_UP:
                    if (!dragging && !hadMultiple) performClick();
                    // fall through
                case MotionEvent.ACTION_CANCEL:
                    pointer = MotionEvent.INVALID_POINTER_ID;
                    renderer.setCameraInMotion(false);
                    postInvalidateOnAnimation();
                    return true;
                default:
                    return true;
            }
        }

        @Override public boolean performClick() {
            super.performClick();
            return true;
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView text(int size, int color) {
        TextView label = new TextView(this);
        label.setTypeface(UiFont.get(getResources()));
        label.setTextSize(size);
        label.setTextColor(color);
        label.setIncludeFontPadding(false);
        return label;
    }

    private GradientDrawable rounded(int color, boolean border) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(10));
        if (border) drawable.setStroke(dp(1), EDGE);
        return drawable;
    }

    private LinearLayout box() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(11), dp(7), dp(11), dp(7));
        box.setBackground(rounded(PANEL, true));
        return box;
    }

    private void addAction(LinearLayout parent, String name, View.OnClickListener click) {
        Button button = new Button(this);
        button.setText(name);
        button.setTextSize(14);
        button.setTypeface(UiFont.get(getResources()));
        button.setTextColor(TEXT);
        button.setMinHeight(dp(44));
        button.setMinWidth(dp(62));
        button.setPadding(dp(11), 0, dp(11), 0);
        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_pressed}, rounded(0xff37505d, true));
        states.addState(new int[]{android.R.attr.state_focused}, rounded(0xff293f4b, true));
        states.addState(new int[0], rounded(PANEL, true));
        button.setBackground(states);
        button.setOnClickListener(click);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(44));
        params.setMargins(dp(3), dp(5), dp(3), 0);
        parent.addView(button, params);
    }
}
