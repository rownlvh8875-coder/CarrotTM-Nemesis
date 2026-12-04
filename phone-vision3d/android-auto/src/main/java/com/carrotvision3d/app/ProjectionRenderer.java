package com.carrotvision3d.app;

import android.app.Presentation;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

/** Owns one private display, presentation and WebView for the currently attached host surface. */
final class ProjectionRenderer {
  interface FailureListener { void failed(String reason); }
  private static final String TAG = "CarrotProjection";
  private static final long FIRST_FRAME_TIMEOUT_MS = 30_000;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Context context;
  private final FailureListener listener;
  private final Rect visible = new Rect();
  private final Rect stable = new Rect();
  private Surface target;
  private int width, height, dpi;
  private VirtualDisplay display;
  private Presentation presentation;
  private WebView web;
  private boolean dark, failed, querying, visualPending, visualReady;
  private long layoutVersion, appliedLayout = -1, replayMs, pendingSeek = -1;
  private long seekVersion, openedAt, lastLog;
  private final Runnable poll = this::poll;

  ProjectionRenderer(Context context, FailureListener listener) {
    this.context = context.getApplicationContext();
    this.listener = listener;
  }

  void attach(Surface next, int w, int h, int density, boolean canRender) {
    if (next == null || !next.isValid() || w <= 0 || h <= 0 || density <= 0) {
      if (target != null) detach(next);
      else if (next != null) next.release();
      return;
    }
    Surface previous = target;
    boolean resized = width != w || height != h || dpi != density;
    if (resized) {
      closeRenderer();
      // The host can send occlusion bounds before providing the first usable buffer.
      // Only bounds from a previously sized surface are invalidated by a resize.
      if (width > 0 && height > 0) {
        visible.setEmpty();
        stable.setEmpty();
      }
      layoutVersion++;
    }
    width = w;
    height = h;
    dpi = density;
    target = next;
    try {
      if (display != null && previous != next) display.setSurface(next);
      if (web == null && canRender && !failed) open();
    } catch (RuntimeException unavailable) {
      fail("차량 화면에 3D 지도를 열 수 없습니다.", unavailable);
    } finally {
      if (previous != null && previous != next) previous.release();
    }
  }

  void detach(Surface returnedByHost) {
    closeRenderer();
    if (target != null) target.release();
    if (returnedByHost != null && returnedByHost != target) returnedByHost.release();
    target = null;
    width = height = dpi = 0;
    visible.setEmpty();
    stable.setEmpty();
    layoutVersion++;
  }

  void setVisible(Rect rect) {
    if (!visible.equals(rect)) {
      visible.set(rect);
      layoutChanged();
    }
  }

  void setStable(Rect rect) {
    if (!stable.equals(rect)) {
      stable.set(rect);
      layoutChanged();
    }
  }

  void setDark(boolean value) {
    if (dark != value) {
      dark = value;
      layoutChanged();
    }
  }

  private void layoutChanged() {
    layoutVersion++;
    if (web != null && !querying) {
      main.removeCallbacks(poll);
      main.post(poll);
    }
  }

  void retry() {
    failed = false;
    if (target != null) attach(target, width, height, dpi, true);
  }

  void restartReplay() {
    replayMs = 0;
    pendingSeek = 0;
    seekVersion++;
    layoutChanged();
  }

  private void open() {
    DisplayManager manager = (DisplayManager) context.getSystemService(Context.DISPLAY_SERVICE);
    int flags = DisplayManager.VIRTUAL_DISPLAY_FLAG_PRESENTATION
        | DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY;
    display = manager.createVirtualDisplay("CarrotTM replay", width, height, dpi, target, flags);
    if (display == null) throw new IllegalStateException("Virtual display unavailable");
    presentation = new Presentation(context, display.getDisplay(),
        android.R.style.Theme_Material_NoActionBar_Fullscreen);
    Window window = presentation.getWindow();
    if (window == null) throw new IllegalStateException("Presentation window unavailable");
    window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
    window.setBackgroundDrawableResource(android.R.color.black);
    Presentation current = presentation;
    presentation.setOnDismissListener(dialog -> {
      if (presentation == current) fail("차량 표시 화면의 연결이 끊겼습니다.", null);
    });

    web = new WebView(presentation.getContext());
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setSupportZoom(false);
    settings.setTextZoom(100);
    web.setLongClickable(false);
    web.setFocusable(false);
    web.setBackgroundColor(Color.BLACK);
    web.setWebViewClient(new ProjectionAssets(context, this));
    FrameLayout root = new FrameLayout(presentation.getContext());
    root.addView(web, new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    presentation.setContentView(root);
    presentation.show();
    window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
    openedAt = SystemClock.uptimeMillis();
    lastLog = 0;
    pendingSeek = replayMs;
    seekVersion++;
    appliedLayout = -1;
    layoutVersion++;
    web.loadUrl(ProjectionAssets.entry(dark));
    main.post(poll);
    Log.i(TAG, "Attached replay surface " + width + "x" + height + " @ " + dpi + "dpi");
  }

  void pageFinished(WebView sender) {
    if (sender == web) layoutChanged();
  }

  void processGone(WebView sender) {
    if (sender == web) fail("3D 렌더러가 종료되었습니다. 녹화 화면을 다시 열어 주세요.", null);
  }

  private void fail(String message, RuntimeException reason) {
    if (failed) return;
    failed = true;
    if (reason == null) Log.w(TAG, message);
    else Log.w(TAG, message, reason);
    closeRenderer();
    listener.failed(message);
  }

  private void closeRenderer() {
    main.removeCallbacks(poll);
    querying = visualPending = visualReady = false;
    WebView oldWeb = web;
    web = null;
    if (oldWeb != null) {
      if (oldWeb.getParent() instanceof ViewGroup) ((ViewGroup) oldWeb.getParent()).removeView(oldWeb);
      oldWeb.destroy();
    }
    Presentation oldWindow = presentation;
    presentation = null;
    if (oldWindow != null) oldWindow.dismiss();
    if (display != null) {
      display.release();
      display = null;
    }
  }

  // Empty rectangles from the host indicate that the area is unknown. JSON coordinates
  // stay in surface pixels (including density changes); the WebView scales to CSS pixels.
  private String rectJson(Rect rect) {
    Rect clipped = new Rect(0, 0, width, height);
    if (!rect.isEmpty() && !clipped.intersect(rect)) clipped.setEmpty();
    return "{left:" + clipped.left + ",top:" + clipped.top
        + ",right:" + clipped.right + ",bottom:" + clipped.bottom + "}";
  }

  private void poll() {
    WebView sender = web;
    if (sender == null) return;
    if (!visualReady && SystemClock.uptimeMillis() - openedAt > FIRST_FRAME_TIMEOUT_MS) {
      fail("녹화된 3D 화면을 그리지 못했습니다. 렌더러를 다시 열어 주세요.", null);
      return;
    }
    main.removeCallbacks(poll);
    main.postDelayed(poll, 1000);
    if (querying) return;
    querying = true;
    long version = layoutVersion, seek = pendingSeek, command = seekVersion;
    String update = "";
    if (appliedLayout != version) {
      update = "p.update({dark:" + dark + ",widthPx:" + width + ",heightPx:" + height + ",dpi:" + dpi
          + ",visible:" + rectJson(visible) + ",stable:" + rectJson(stable)
          + (seek >= 0 ? ",seekMs:" + seek : "") + "});";
    }
    // Only typed native numbers/booleans enter the script. No callable Java object
    // or permission to navigate is exposed to scripts in the projected page.
    String script = "(function(p){if(!p)return null;" + update
        + "return p.snapshot();})(window.__carProjection)";
    sender.evaluateJavascript(script, encoded -> {
      if (sender != web) return;
      querying = false;
      if (encoded == null || "null".equals(encoded)) return;
      try {
        JSONObject snapshot = new JSONObject(encoded);
        if (!snapshot.isNull("error")) {
          fail("녹화된 지도나 3D 장면을 불러오지 못했습니다.", null);
          return;
        }
        if (!"replay".equals(snapshot.optString("source")) || !"map-demo".equals(snapshot.optString("replayId"))) return;
        appliedLayout = version;
        if (seekVersion == command) pendingSeek = -1;
        if (snapshot.optBoolean("ready") && snapshot.optLong("frame", 0) > 0) {
          replayMs = Math.max(0, snapshot.optLong("replayTimeMs", 0));
          if (!visualReady && !visualPending) {
            visualPending = true;
            sender.postVisualStateCallback(0, new WebView.VisualStateCallback() {
              @Override public void onComplete(long requestId) {
                if (sender != web) return;
                visualReady = true;
                Log.i(TAG, "First replay frame composed");
              }
            });
          }
          long now = SystemClock.uptimeMillis();
          if (visualReady && now - lastLog >= 5000) {
            Log.i(TAG, "map-demo replayMs=" + replayMs + " modelFrameId=" + snapshot.optLong("modelFrameId", -1)
                + " frame=" + snapshot.optLong("frame") + " loop=" + snapshot.optInt("loop"));
            lastLog = now;
          }
        }
      } catch (JSONException invalid) {
        fail("녹화 렌더러의 상태를 확인하지 못했습니다.", null);
      }
    });
  }
}
