package kr.carrot.tmwidget;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Full-screen navigation display. Touch changes the local camera. */
public final class OrbitActivity extends Activity {
    private static final long CONTROLS_IDLE_MS = 5000;
    static final String DAYLIGHT_SETTING = "automatic_daylight";
    private static final int TUNE_UP = vendorKey("KEYCODE_TUNE_UP");
    private static final int TUNE_DOWN = vendorKey("KEYCODE_TUNE_DOWN");
    private static final int TUNE_ENTER = vendorKey("KEYCODE_TUNE_ENTER");
    private final AutoCamera camera = new AutoCamera();
    private final DriveSource source = new DriveSource(this, true);
    private final VehicleReadings vehicle = new VehicleReadings();
    private final SpeedReadout speedReadout = new SpeedReadout();
    private final GradientDrawable signBackground = new GradientDrawable();
    private SharedPreferences settings;
    private SceneTheme theme, baseTheme;
    private long nextDaylightCheck;
    private boolean automaticCamera, automaticDaylight, vehicleDisplay, started, parkingView;
    private float normalYaw, normalPitch, normalZoom;
    private FrameLayout root;
    private OrbitView scene;
    private LinearLayout sourceBox, bottom, actions, places;
    private TextView currentPlace, destination;
    private String lastRoad, lastDestination;
    private String exitAction;
    private long exitActionAt;

    void markedExit(String action) {
        exitAction = action;
        exitActionAt = SystemClock.elapsedRealtime();
    }

    String takeExitAction() {
        String action = exitAction;
        exitAction = null;
        if (action != null && SystemClock.elapsedRealtime() - exitActionAt <= 3000) return action;
        return isFinishing() ? "3D 화면 닫힘" : "앱 내 조작 미확인";
    }
    private long lastLat = Long.MIN_VALUE, lastLon = Long.MIN_VALUE;
    private TextView mode, connection, laneSourceLabel, guidance, speed, speedUnit, limit, limitSign, alert, advanceAlert, hint;
    private View speedRow, metrics;
    private Button replayAction, rateAction;
    private int displayedRate;
    private AccessibilityManager accessibility;
    private final Runnable hideControls = new Runnable() {
        @Override public void run() {
            if (resumed && canHideControls()) bottom.setVisibility(View.GONE);
        }
    };
    private boolean resumed, previousSimulation, guidanceActive;
    private String displayedStatus, displayedGuidance;
    private int displayedLaneSource = -1;
    private int displayedMode = -1, displayedSpeed = -2, displayedLimit = -2;
    private int displayedGuideState = -1;
    private int displayedAlert = -2, displayedAlertM = -2, displayedAlertLimit = -2;
    private boolean displayedLimitSign, displayedSdiTarget;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        settings = getSharedPreferences("widget", MODE_PRIVATE);
        accessibility = (AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE);
        root = new FrameLayout(this);
        setContentView(root);
        scene = new OrbitView(this);
        root.addView(scene, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.TOP);
        FrameLayout.LayoutParams topLayout = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP);
        topLayout.setMargins(dp(12), dp(12), dp(12), 0);
        root.addView(top, topLayout);
        sourceBox = box();
        mode = text(14);
        connection = text(13);
        connection.setSingleLine(true);
        connection.setEllipsize(TextUtils.TruncateAt.END);
        connection.setMaxWidth(dp(156));
        sourceBox.addView(mode);
        sourceBox.addView(connection);
        laneSourceLabel = text(13);
        sourceBox.addView(laneSourceLabel);
        guidance = text(12);
        guidance.setPadding(0, dp(3), 0, 0);
        sourceBox.addView(guidance);
        top.addView(sourceBox);
        advanceAlert = text(13);
        advanceAlert.setSingleLine(true);
        advanceAlert.setPadding(dp(8), dp(4), dp(8), dp(4));
        LinearLayout.LayoutParams advanceLayout = new LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT);
        advanceLayout.leftMargin = dp(4);
        top.addView(advanceAlert, advanceLayout);
        advanceAlert.setVisibility(View.GONE);
        top.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1f));

        LinearLayout readouts = box();
        readouts.setGravity(Gravity.RIGHT);
        metrics = readouts;
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        speedRow = row;
        speed = text(27);
        row.addView(speed);
        speedUnit = text(12);
        speedUnit.setText("km/h");
        speedUnit.setSingleLine(true);
        speedUnit.setPadding(dp(4), 0, 0, 0);
        row.addView(speedUnit);
        readouts.addView(row, WRAP_CONTENT, WRAP_CONTENT);
        limit = text(13);
        readouts.addView(limit, WRAP_CONTENT, WRAP_CONTENT);
        limitSign = text(19);
        limitSign.setGravity(Gravity.CENTER);
        limitSign.setSingleLine(true);
        signBackground.setShape(GradientDrawable.OVAL);
        signBackground.setStroke(dp(4),0xffcf363b);
        limitSign.setBackground(signBackground);
        LinearLayout.LayoutParams signLayout = new LinearLayout.LayoutParams(dp(46),dp(46));
        signLayout.gravity = Gravity.RIGHT;
        signLayout.topMargin = dp(4);
        readouts.addView(limitSign, signLayout);
        limitSign.setVisibility(View.GONE);
        alert = text(13);
        alert.setPadding(0,dp(4),0,0);
        alert.setGravity(Gravity.RIGHT);
        readouts.addView(alert, WRAP_CONTENT, WRAP_CONTENT);
        alert.setVisibility(View.GONE);
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.RIGHT);
        right.addView(readouts, WRAP_CONTENT, WRAP_CONTENT);
        places = box();
        currentPlace = placeLine();
        destination = placeLine();
        places.addView(currentPlace);
        places.addView(destination);
        LinearLayout.LayoutParams placesLayout = new LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT);
        placesLayout.topMargin = dp(4);
        places.setVisibility(View.GONE);
        right.addView(places, placesLayout);
        top.addView(right);
        metrics.setVisibility(View.GONE);

        bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setGravity(Gravity.CENTER_HORIZONTAL);
        FrameLayout.LayoutParams bottomLayout = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        bottomLayout.setMargins(dp(4), 0, dp(4), dp(8));
        root.addView(bottom, bottomLayout);
        hint = text(12);
        hint.setText("화면 터치로 버튼 표시 · 드래그로 회전 · 두 손가락으로 확대/축소");
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(dp(10), dp(3), dp(10), dp(3));
        bottom.addView(hint, new LinearLayout.LayoutParams(-2, -2));
        actions = new LinearLayout(this);
        actions.setGravity(Gravity.CENTER);
        bottom.addView(actions);
        addAction(actions, "닫기", new View.OnClickListener() {
            @Override public void onClick(View view) { finish(); }
        });
        addAction(actions, "기본 시점", new View.OnClickListener() {
            @Override public void onClick(View view) {
                camera.yaw = 0;
                camera.pitch = OrbitRenderer.DEFAULT_PITCH;
                camera.zoom = OrbitRenderer.DEFAULT_ZOOM;
                scene.manualCameraChanged(false);
            }
        });
        addAction(actions, "설정", new View.OnClickListener() {
            @Override public void onClick(View view) {
                startActivity(new Intent(OrbitActivity.this, MainActivity.class));
                markedExit("설정 열기");
            }
        });

        addAction(actions, "목적지 검색", new View.OnClickListener() {
            @Override public void onClick(View view) { StockDestinationSearch.open(OrbitActivity.this); }
        });
        replayAction = addAction(actions, "기록 재생", new View.OnClickListener() {
            @Override public void onClick(View view) {
                ReplayPicker.show(OrbitActivity.this, settings, new Runnable() {
                    @Override public void run() { scene.renderer.resetTransitions(); frames.wake(); }
                });
            }
        });
        replayAction.setVisibility(View.GONE);
        rateAction = addAction(actions, "", new View.OnClickListener() {
            @Override public void onClick(View view) {
                int current = settings.getInt("replay_rate", 1);
                settings.edit().putInt("replay_rate", current == 4 ? 1 : 4).apply();
                frames.wake();
            }
        });
        rateAction.setVisibility(View.GONE);

        if (state != null) {
            camera.yaw = state.getFloat("yaw", 0f);
            camera.pitch = state.getFloat("pitch", OrbitRenderer.DEFAULT_PITCH);
            camera.zoom = state.getFloat("zoom", OrbitRenderer.DEFAULT_ZOOM);
            camera.manualUntil = state.getLong("manualCameraUntil", 0);
            if (state.getBoolean("explored")) hideHint();
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putFloat("yaw", parkingView ? normalYaw : camera.yaw);
        state.putLong("manualCameraUntil", camera.manualUntil);
        state.putFloat("pitch", parkingView ? normalPitch : camera.pitch);
        state.putFloat("zoom", parkingView ? normalZoom : camera.zoom);
        state.putBoolean("explored", hint.getVisibility() != View.VISIBLE);
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW && scene != null) {
            source.trimScenery();
            scene.renderer.trimCaches();
            scene.frame = null;
            scene.hasSample = false;
        }
    }

    @Override protected void onResume() {
        super.onResume();
        baseTheme = SceneTheme.fromSetting(settings.getBoolean(SceneTheme.MINIMAL_SETTING, false));
        scene.renderer.setMotionMask(MotionOption.mask(settings));
        automaticCamera = settings.getBoolean(AutoCamera.SETTING, true);
        automaticDaylight = settings.getBoolean(DAYLIGHT_SETTING, false);
        vehicleDisplay = settings.getBoolean(VehicleReadings.DISPLAY_SETTING, false);
        nextDaylightCheck = 0;
        if (!automaticDaylight || theme != SceneTheme.DAY) applyTheme(baseTheme);
        resumed = true;
        showControls();
        resumeUpdates();
    }

    @Override protected void onStart() {
        super.onStart();
        started = true;
    }

    @Override protected void onStop() {
        started = false;
        super.onStop();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (started && hasWindowFocus() && intent.getComponent() != null
                && (getPackageName()+".WheelShortcut").equals(intent.getComponent().getClassName())) {
            finish();
        }
    }

    private void applyTheme(SceneTheme next) {
        if (theme == next) return;
        theme = next;
        scene.renderer.setTheme(next);
        SceneTheme.Overlay colors = next.overlay;
        root.setBackgroundColor(colors.background);
        sourceBox.setBackground(rounded(colors.panel, true));
        places.setBackground(rounded(colors.panel, true));
        currentPlace.setTextColor(colors.muted);
        destination.setTextColor(colors.text);
        metrics.setBackground(rounded(colors.panel, true));
        hint.setBackground(rounded(colors.panel, false));
        mode.setTextColor(modeColor(displayedMode));
        connection.setTextColor(colors.muted);
        laneSourceLabel.setTextColor(colors.text);
        guidance.setTextColor(guidanceActive ? colors.active : colors.muted);
        applySpeedColors();
        speedUnit.setTextColor(colors.muted);
        limit.setTextColor(colors.secondaryStatus);
        alert.setTextColor(colors.secondaryStatus);
        advanceAlert.setTextColor(colors.secondaryStatus);
        advanceAlert.setBackground(rounded(colors.panel, true));
        hint.setTextColor(colors.muted);
        for (int i = 0; i < actions.getChildCount(); i++) {
            Button button = (Button) actions.getChildAt(i);
            StateListDrawable states = new StateListDrawable();
            states.addState(new int[]{android.R.attr.state_pressed}, rounded(colors.pressed, true));
            states.addState(new int[]{android.R.attr.state_focused}, rounded(colors.focused, true));
            states.addState(new int[0], rounded(colors.panel, true));
            button.setBackground(states);
            button.setTextColor(colors.text);
        }
    }

    private void applySpeedColors() {
        int red = theme == SceneTheme.DAY ? 0xffad192b : 0xffff777d;
        speed.setTextColor(speedReadout.overspeed ? red : theme.overlay.text);
        signBackground.setColor(speedReadout.overspeed ? 0xffb82130 : 0xfffafafa);
        limitSign.setTextColor(speedReadout.overspeed ? 0xffffffff : 0xff161616);
    }

    private int modeColor(int currentMode) {
        SceneTheme.Overlay colors = theme.overlay;
        return currentMode >= 2 ? colors.secondaryStatus : currentMode == 1 ? colors.active : colors.muted;
    }

    @Override protected void onPause() {
        resumed = false;
        vehicle.stop();
        bottom.removeCallbacks(hideControls);
        pauseUpdates();
        super.onPause();
    }

    private void resumeUpdates() {
        if (resumed && scene.getWindowVisibility() == View.VISIBLE) frames.start();
    }

    private void pauseUpdates() {
        frames.stop();
        camera.pause(SystemClock.elapsedRealtime());
        scene.pointer = MotionEvent.INVALID_POINTER_ID;
        scene.renderer.setCameraInMotion(false);
        scene.renderer.resetTransitions();
        scene.frame = null;
        scene.hasSample = false;
        source.closeAfterViewChange(this);
    }

    private final UiFrameLoop frames = new UiFrameLoop(RenderDiagnostics.FULLSCREEN) {
        @Override int sample() {
            source.update(settings);
            RoadFrame next = source.frame();
            scene.renderer.setReplayTime(source.replayTime());
            scene.renderer.setReplayWallTime(source.replayWallTime());
            boolean simulation = source.simulation();
            long now = SystemClock.elapsedRealtime();
            if (!simulation) vehicle.sample(now);
            VehicleReadings.Values readings = simulation ? VehicleReadings.EMPTY : vehicle.snapshot(now);
            applyDaylight(next, simulation, now);
            updateVehicleView(readings, simulation);
            if (camera.sample(automaticCamera && !parkingView, next, readings.speedKph, now)) scene.cameraDirty = true;
            scene.renderer.setCameraInMotion(camera.manualGestureActive());
            if (scene.hasSample && previousSimulation != simulation) scene.renderer.resetTransitions();
            previousSimulation = simulation;
            updateReadouts(next, simulation, source.status(), readings);
            boolean motionChanged = scene.renderer.sampleMotion(next, source.motionSource());
            boolean hdChanged = scene.renderer.setHdLanes(source.hdLanes());
            boolean changed = hdChanged || motionChanged || !scene.hasSample || scene.frame != next || scene.cameraDirty
                    || scene.renderer.animating();
            scene.frame = next;
            scene.hasSample = true;
            if (scene.getWidth() <= 0 || scene.getHeight() <= 0) return UiCadence.EMPTY;
            if (changed) {
                scene.cameraDirty = false;
                scene.invalidate();
                return UiCadence.CHANGED;
            }
            return next == null ? UiCadence.EMPTY : UiCadence.UNCHANGED;
        }

        @Override void measured(int targetFps, long activeGapNanos) {
            NavHistory.recordFrame(settings, targetFps, activeGapNanos);
        }
    };

    private void applyDaylight(RoadFrame frame, boolean simulation, long now) {
        if (simulation || !automaticDaylight) {
            if (theme != baseTheme) { applyTheme(baseTheme); scene.cameraDirty = true; }
            return;
        }
        if (frame == null || !frame.nav.position || now < nextDaylightCheck) return;
        nextDaylightCheck = now + 60_000;
        SceneTheme dayOrNight = Daylight.isDay(System.currentTimeMillis(),frame.nav.latitude,frame.nav.longitude)
                ? SceneTheme.DAY : baseTheme;
        if (theme != dayOrNight) { applyTheme(dayOrNight); scene.cameraDirty = true; }
    }

    private void updateVehicleView(VehicleReadings.Values readings, boolean simulation) {
        float steer = vehicleDisplay ? readings.steering : Float.NaN;
        float brake = vehicleDisplay ? readings.brake : Float.NaN;
        if (scene.renderer.setVehicleVisuals(steer,brake)) scene.cameraDirty = true;
        boolean parked = vehicleDisplay && !simulation && readings.park == 1;
        if (parked && !parkingView) {
            normalYaw = camera.yaw;
            normalPitch = camera.pitch;
            normalZoom = camera.zoom;
            camera.yaw = 0f;
            camera.pitch = 72f;
            camera.zoom = OrbitRenderer.DEFAULT_ZOOM;
            parkingView = true;
            scene.cameraDirty = true;
        } else if (!parked && parkingView) {
            camera.yaw = normalYaw;
            camera.pitch = normalPitch;
            camera.zoom = normalZoom;
            parkingView = false;
            scene.cameraDirty = true;
        }
    }

    private void updateReadouts(RoadFrame frame, boolean simulation, String status, VehicleReadings.Values readings) {
        boolean replay = source.replaying();
        int currentMode = replay ? 3 : simulation ? 2 : frame != null ? 1 : 0;
        int rate = replay ? settings.getInt("replay_rate", 1) : 0;
        if (displayedRate != rate) {
            rateAction.setText(rate == 1 ? "4배로 전환" : "1배로 전환");
            displayedRate = rate;
        }
        if (currentMode != displayedMode) {
            replayAction.setVisibility(simulation ? View.VISIBLE : View.GONE);
            rateAction.setVisibility(replay ? View.VISIBLE : View.GONE);
            mode.setText(replay ? "주행 기록 재생" : simulation ? "시뮬레이션" : "실시간 3D");
            mode.setTextColor(modeColor(currentMode));
            displayedMode = currentMode;
        }
        if (!status.equals(displayedStatus)) {
            connection.setText(status);
            connection.setVisibility(!simulation || replay ? View.VISIBLE : View.GONE);
            displayedStatus = status;
        }
        HdLaneMatch.Result hd = source.hdLanes();
        int laneSource = 0;
        if (hd != null && frame != null) {
            if (hd.matched) laneSource = 2;
            else for (float probability : frame.laneProb) if (probability >= .5f) { laneSource = 1; break; }
        }
        if (laneSource != displayedLaneSource) {
            laneSourceLabel.setVisibility(laneSource == 0 ? View.GONE : View.VISIBLE);
            laneSourceLabel.setText(laneSource == 2 ? "정밀차선 맞춤" : "콤마 차선");
            displayedLaneSource = laneSource;
        }
        NavInfo nav = frame == null ? NavInfo.EMPTY : frame.nav;
        int guideState = frame == null ? GuidanceDisplay.WAITING : frame.guidanceState;
        boolean hasGuidance = guideState == GuidanceDisplay.GUIDING;
        updatePlaces(nav, hasGuidance);
        String noticeTitle = GuidanceDisplay.noticeTitle(guideState);
        boolean notice = !noticeTitle.isEmpty();
        if (guideState != displayedGuideState) {
            scene.setContentDescription(notice ? noticeTitle + ". " + GuidanceDisplay.noticeDetail(guideState) : null);
            displayedGuideState = guideState;
        }
        String guide = simulation || notice ? "" : hasGuidance ? "길안내 수신" : "길안내 대기";
        if (!guide.equals(displayedGuidance)) {
            guidanceActive = !simulation && hasGuidance;
            guidance.setText(guide);
            guidance.setTextColor(guidanceActive ? theme.overlay.active : theme.overlay.muted);
            guidance.setVisibility(guide.isEmpty() ? View.GONE : View.VISIBLE);
            displayedGuidance = guide;
        }
        boolean wasSpeeding = speedReadout.overspeed;
        speedReadout.update(frame, readings.speedKph);
        if (wasSpeeding != speedReadout.overspeed) applySpeedColors();
        int actual = speedReadout.speedKph, maximum = speedReadout.limitKph;
        boolean showSign = speedReadout.showSign;
        if (actual != displayedSpeed) {
            speedRow.setVisibility(actual >= 0 ? View.VISIBLE : View.GONE);
            if (actual >= 0) speed.setText(String.valueOf(actual));
            displayedSpeed = actual;
        }
        if (maximum != displayedLimit || showSign != displayedLimitSign) {
            limit.setVisibility(maximum > 0 && !showSign ? View.VISIBLE : View.GONE);
            limitSign.setVisibility(showSign ? View.VISIBLE : View.GONE);
            if (showSign) {
                limitSign.setTextSize(maximum >= 100 ? 16 : 19);
                limitSign.setText(String.valueOf(maximum));
                limitSign.setContentDescription("제한속도 " + maximum + " km/h");
            } else if (maximum > 0) limit.setText("제한 " + maximum + " km/h");
            displayedLimit = maximum;
            displayedLimitSign = showSign;
        }
        int type = nav.sdiPresent ? nav.sdiType : -1;
        if (type != displayedAlert || nav.sdiM != displayedAlertM || nav.sdiLimitKph != displayedAlertLimit
                || nav.sdiControlTarget != displayedSdiTarget) {
            boolean shown = nav.sdiPresent && nav.sdiM > 0 && nav.sdiM <= 1000;
            boolean advance = shown && nav.sdiM > SpeedReadout.CAMERA_APPROACH_M;
            advanceAlert.setVisibility(advance ? View.VISIBLE : View.GONE);
            alert.setVisibility(shown && !advance ? View.VISIBLE : View.GONE);
            if (shown) {
                TextView label = advance ? advanceAlert : alert;
                String prefix = nav.sdiControlTarget ? " · 목표 " : " · ";
                label.setText(roadAlert(type) + " " + nav.sdiM + " m"
                        + (nav.sdiLimitKph > 0 ? prefix + nav.sdiLimitKph + " km/h" : ""));
            }
            displayedSdiTarget = nav.sdiControlTarget;
            displayedAlert = type;
            displayedAlertM = nav.sdiM;
            displayedAlertLimit = nav.sdiLimitKph;
        }
        metrics.setVisibility(actual >= 0 || maximum > 0 || alert.getVisibility() == View.VISIBLE ? View.VISIBLE : View.GONE);
    }

    private TextView placeLine() {
        TextView line = text(14);
        int viewport = getResources().getDisplayMetrics().widthPixels;
        line.setMaxWidth(Math.min(dp(242), viewport / 3 - dp(22)));
        line.setSingleLine(true);
        line.setEllipsize(TextUtils.TruncateAt.END);
        return line;
    }

    private void updatePlaces(NavInfo nav, boolean guiding) {
        String road = nav.position || nav.source == NavInfo.SIM ? nav.road : "";
        boolean coordinates = road.isEmpty() && nav.position;
        long lat = coordinates ? Math.round(nav.latitude * 10000) : Long.MIN_VALUE;
        long lon = coordinates ? Math.round(nav.longitude * 10000) : Long.MIN_VALUE;
        String goal = guiding ? nav.destinationName : "";
        if (road.equals(lastRoad) && goal.equals(lastDestination) && lat == lastLat && lon == lastLon) return;
        lastRoad = road;
        lastDestination = goal;
        lastLat = lat;
        lastLon = lon;
        if (coordinates) {
            currentPlace.setText(String.format(java.util.Locale.ROOT, "현재 좌표  %.4f, %.4f", lat / 10000.0, lon / 10000.0));
        } else if (!road.isEmpty()) {
            currentPlace.setText("현재 위치  " + road);
        }
        currentPlace.setVisibility(!road.isEmpty() || coordinates ? View.VISIBLE : View.GONE);
        if (!goal.isEmpty()) destination.setText("목적지  " + goal);
        destination.setVisibility(goal.isEmpty() ? View.GONE : View.VISIBLE);
        places.setVisibility(!road.isEmpty() || coordinates || !goal.isEmpty() ? View.VISIBLE : View.GONE);
    }

    private static String roadAlert(int type) {
        switch (type) {
            case 22: return "과속방지턱";
            case 4: return "구간단속";
            case 20: return "어린이 보호구역";
            case 0: case 1: case 7: case 8: case 75: case 76: return "단속 안내";
            default: return "도로 알림";
        }
    }

    private void hideHint() {
        if (hint.getVisibility() == View.VISIBLE) hint.setVisibility(View.GONE);
    }

    private boolean canHideControls() {
        return accessibility == null || !accessibility.isTouchExplorationEnabled();
    }

    private void scheduleControlsHide() {
        bottom.removeCallbacks(hideControls);
        if (resumed && bottom.getVisibility() == View.VISIBLE && canHideControls()) {
            bottom.postDelayed(hideControls, CONTROLS_IDLE_MS);
        }
    }

    private void showControls() {
        bottom.setVisibility(View.VISIBLE);
        scheduleControlsHide();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) bottom.removeCallbacks(hideControls);
        boolean handled = super.dispatchTouchEvent(event);
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) scheduleControlsHide();
        return handled;
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        if ((key == TUNE_UP || key == TUNE_DOWN) && key >= 0) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                camera.zoom = Math.max(OrbitRenderer.MIN_ZOOM, Math.min(2.2f, camera.zoom * (key == TUNE_UP ? 1.08f : 1f/1.08f)));
                scene.manualCameraChanged(false);
            }
            return true;
        }
        if (key == TUNE_ENTER && key >= 0 && event.getAction() == KeyEvent.ACTION_UP
                && event.getEventTime() - event.getDownTime() >= 800 && !event.isCanceled()) {
            actions.getChildAt(1).performClick();
            return true;
        }
        if (event.getAction() == KeyEvent.ACTION_DOWN && (key == KeyEvent.KEYCODE_TAB
                || key == KeyEvent.KEYCODE_ENTER || (key >= KeyEvent.KEYCODE_DPAD_UP && key <= KeyEvent.KEYCODE_DPAD_CENTER))) {
            boolean hidden = bottom.getVisibility() != View.VISIBLE;
            showControls();
            if (hidden) {
                actions.getChildAt(1).requestFocus();
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private static int vendorKey(String name) {
        try { return KeyEvent.class.getField(name).getInt(null); }
        catch (Exception unavailable) { return -1; }
    }

    private final class OrbitView extends View {
        private final OrbitRenderer renderer = new OrbitRenderer();
        private final ScaleGestureDetector pinch;
        private final int slop;
        private RoadFrame frame;
        private float startX, startY, lastX, lastY;
        private int pointer = MotionEvent.INVALID_POINTER_ID;
        private boolean dragging, hadMultiple, hasSample, cameraDirty;

        OrbitView(Context context) {
            super(context);
            setContentDescription("3D 주행 화면 · 탭하여 조작 버튼 표시");
            setClickable(true);
            slop = ViewConfiguration.get(context).getScaledTouchSlop();
            pinch = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                @Override public boolean onScale(ScaleGestureDetector detector) {
                    float factor = detector.getScaleFactor();
                    if (!(factor > 0) || Float.isInfinite(factor)) return false;
                    if (factor == 1f) return true;
                    camera.zoom = Math.max(OrbitRenderer.MIN_ZOOM, Math.min(2.2f, camera.zoom * factor));
                    hideHint();
                    manualCameraChanged(true);
                    return true;
                }
            });
            pinch.setQuickScaleEnabled(false);
        }

        @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) {
            super.onSizeChanged(w, h, oldw, oldh);
            DeviceDiagnostics.rememberView(settings, false, w, h);
        }

        void manualCameraChanged(boolean gesture) {
            camera.manualInput(SystemClock.elapsedRealtime(), gesture);
            cameraChanged();
        }

        void cameraChanged() {
            cameraDirty = true;
            frames.wake();
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (!resumed || getWidth() <= 0 || getHeight() <= 0) return;
            long started = System.nanoTime();
            renderer.draw(canvas, getWidth(), getHeight(), frame, camera.yaw, camera.pitch, camera.zoom, getResources());
            frames.drawn(started, renderer.stages);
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
            int action = event.getActionMasked();
            if (action != MotionEvent.ACTION_DOWN && pointer == MotionEvent.INVALID_POINTER_ID) return true;
            pinch.onTouchEvent(event);
            switch (action) {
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
                    float next = (camera.yaw - (x-lastX) * 300f / Math.max(1, getWidth())) % 360f;
                    camera.yaw = next < 0 ? next + 360f : next;
                    camera.pitch = Math.max(10f, Math.min(82f, camera.pitch + (y-lastY) * 100f / Math.max(1, getHeight())));
                    lastX = x;
                    lastY = y;
                    hideHint();
                    manualCameraChanged(true);
                    return true;
                case MotionEvent.ACTION_UP:
                    if (!dragging && !hadMultiple) performClick();
                    // fall through
                case MotionEvent.ACTION_CANCEL:
                    pointer = MotionEvent.INVALID_POINTER_ID;
                    camera.endGesture(SystemClock.elapsedRealtime());
                    cameraChanged();
                    return true;
                default:
                    return true;
            }
        }

        @Override public boolean performClick() {
            super.performClick();
            showControls();
            return true;
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView text(int size) {
        TextView label = new TextView(this);
        label.setTypeface(UiFont.get(getResources()));
        label.setTextSize(size);
        label.setIncludeFontPadding(false);
        return label;
    }

    private GradientDrawable rounded(int color, boolean border) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(10));
        if (border) drawable.setStroke(dp(1), theme.overlay.border);
        return drawable;
    }

    private LinearLayout box() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(11), dp(7), dp(11), dp(7));
        return box;
    }

    private Button addAction(LinearLayout parent, String name, View.OnClickListener click) {
        Button button = new Button(this);
        button.setText(name);
        button.setTextSize(14);
        button.setTypeface(UiFont.get(getResources()));
        button.setMinHeight(dp(44));
        button.setMinWidth(dp(62));
        button.setPadding(dp(11), 0, dp(11), 0);
        button.setOnClickListener(click);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(44));
        params.setMargins(dp(3), dp(5), dp(3), 0);
        parent.addView(button, params);
        return button;
    }
}
