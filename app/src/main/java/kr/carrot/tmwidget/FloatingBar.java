package kr.carrot.tmwidget;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Small draggable "3D 내비" button drawn over other apps while none of this app's screens is
 * visible. Tap brings the 3D view back; drag moves it (it rests on the nearer screen edge);
 * long-press hides it until the 3D view is opened again.
 */
public final class FloatingBar extends Service {
    static final String SETTING = "floating_bar";
    static final String LAST_ERROR = "floating_bar_error";
    private static final String HIDDEN = "floating_bar_hidden";
    private static final String X = "floating_bar_x", Y = "floating_bar_y";
    private static final long LONG_PRESS_MS = 700;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private View bar;
    private WindowManager.LayoutParams params;

    static SharedPreferences settings(Context c) {
        return c.getSharedPreferences("widget", MODE_PRIVATE);
    }

    static boolean enabled(Context c) {
        return settings(c).getBoolean(SETTING, true);
    }

    /** Called when the app's last visible screen goes away. */
    static void show(Context c) {
        SharedPreferences s = settings(c);
        if (!s.getBoolean(SETTING, true) || s.getBoolean(HIDDEN, false)) return;
        try {
            c.startService(new Intent(c, FloatingBar.class));
        } catch (RuntimeException e) {
            s.edit().putString(LAST_ERROR, e.getClass().getSimpleName()).apply();
        }
    }

    /** Called when any app screen becomes visible; opening the 3D view also lifts a long-press hide. */
    static void hide(Context c, boolean threeDOpened) {
        if (threeDOpened) settings(c).edit().putBoolean(HIDDEN, false).apply();
        c.stopService(new Intent(c, FloatingBar.class));
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (bar == null && !attach()) stopSelf();
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (bar != null) {
            try {
                windows.removeView(bar);
            } catch (RuntimeException ignored) {
                // Already detached by the system.
            }
            bar = null;
        }
        super.onDestroy();
    }

    private boolean attach() {
        windows = (WindowManager) getSystemService(WINDOW_SERVICE);
        bar = build();
        params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.LEFT;
        bar.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        SharedPreferences s = settings(this);
        int[] spot = rest(s.getInt(X, -1), s.getInt(Y, -1));
        params.x = spot[0];
        params.y = spot[1];
        try {
            windows.addView(bar, params);
            s.edit().remove(LAST_ERROR).apply();
            return true;
        } catch (RuntimeException e) {
            // BadTokenException or SecurityException when the head unit refuses overlay windows.
            s.edit().putString(LAST_ERROR, e.getClass().getSimpleName()).apply();
            bar = null;
            return false;
        }
    }

    private View build() {
        LinearLayout pill = new LinearLayout(this);
        pill.setOrientation(LinearLayout.HORIZONTAL);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.setPadding(dp(10), dp(8), dp(16), dp(8));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(0xe6101b26);
        shape.setCornerRadius(dp(28));
        shape.setStroke(dp(1), 0xff4a6170);
        pill.setBackground(shape);

        ImageView icon = new ImageView(this);
        icon.setImageResource(getApplicationInfo().icon);
        pill.addView(icon, new LinearLayout.LayoutParams(dp(36), dp(36)));

        TextView label = new TextView(this);
        label.setText("3D 내비");
        label.setTextSize(16);
        label.setTextColor(0xffeef3f6);
        label.setTypeface(UiFont.get(getResources()));
        LinearLayout.LayoutParams text = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        text.leftMargin = dp(8);
        pill.addView(label, text);
        pill.setContentDescription("3D 내비로 돌아가기");
        pill.setOnTouchListener(new Touch());
        return pill;
    }

    private final class Touch implements View.OnTouchListener {
        private final int slop = ViewConfiguration.get(FloatingBar.this).getScaledTouchSlop();
        private float downX, downY;
        private int startX, startY;
        private boolean moved, longPressed;
        private final Runnable longPress = new Runnable() {
            @Override public void run() {
                longPressed = true;
                settings(FloatingBar.this).edit().putBoolean(HIDDEN, true).apply();
                Toast.makeText(FloatingBar.this, "3D 내비를 다시 열면 버튼이 표시됩니다.", Toast.LENGTH_SHORT).show();
                stopSelf();
            }
        };

        @Override public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getRawX(); downY = e.getRawY();
                    startX = params.x; startY = params.y;
                    moved = false; longPressed = false;
                    v.setAlpha(.75f);
                    main.postDelayed(longPress, LONG_PRESS_MS);
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                    if (!moved && FloatingBarGeometry.dragging(dx, dy, slop)) {
                        moved = true;
                        main.removeCallbacks(longPress);
                    }
                    if (moved && bar != null) {
                        int[] screen = screen();
                        int[] p = FloatingBarGeometry.drag(startX, startY, dx, dy,
                                v.getWidth(), v.getHeight(), screen[0], screen[1]);
                        params.x = p[0]; params.y = p[1];
                        windows.updateViewLayout(bar, params);
                    }
                    return true;
                }
                case MotionEvent.ACTION_UP:
                    main.removeCallbacks(longPress);
                    v.setAlpha(1f);
                    if (longPressed) return true;
                    if (moved) settle();
                    else open();
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    main.removeCallbacks(longPress);
                    v.setAlpha(1f);
                    if (moved) settle();
                    return true;
                default:
                    return false;
            }
        }
    }

    private void settle() {
        if (bar == null) return;
        int[] spot = rest(params.x, params.y);
        params.x = spot[0];
        params.y = spot[1];
        windows.updateViewLayout(bar, params);
        settings(this).edit().putInt(X, spot[0]).putInt(Y, spot[1]).apply();
    }

    private void open() {
        Intent intent = new Intent(this, OrbitActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(intent);
    }

    private int[] rest(int x, int y) {
        int[] screen = screen();
        return FloatingBarGeometry.rest(x, y, bar.getMeasuredWidth(), bar.getMeasuredHeight(),
                screen[0], screen[1], dp(8));
    }

    private int[] screen() {
        DisplayMetrics metrics = new DisplayMetrics();
        windows.getDefaultDisplay().getMetrics(metrics);
        return new int[]{metrics.widthPixels, metrics.heightPixels};
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
