package com.carrotvision3d.app;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
  private static final int OPEN_DOCUMENT = 18;
  private static final String RENDERER_STOPPED = "rendererStopped";
  private boolean rendererStopped;
  private boolean started;
  private boolean smallWindowAudioRequested;
  private WebView web;
  private PhoneBridge bridge;
  private PhoneUpdater updater;
  private ValueCallback<Uri[]> fileSelection;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams layout = getWindow().getAttributes();
      layout.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(layout);
    }
    if (saved != null && saved.getBoolean(RENDERER_STOPPED)) {
      rendererStopped = true;
      showRecovery(true);
    } else {
      openWebView(saved);
    }
  }

  private void openWebView(Bundle saved) {
    rendererStopped = false;
    try {
      web = new WebView(this);
    } catch (RuntimeException unavailable) {
      if (WebView.getCurrentWebViewPackage() != null) throw unavailable;
      showRecovery(false);
      return;
    }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web.setBackgroundColor(0xff0c0f12);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    setContentView(web);
    hideSystemBars();

    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setSupportZoom(false);
    settings.setBuiltInZoomControls(false);
    settings.setDisplayZoomControls(false);
    settings.setTextZoom(100);
    web.setWebViewClient(new AssetClient(this));
    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
          FileChooserParams params) {
        finishSelection(null);
        fileSelection = callback;
        if (view.getUrl() == null || !AssetClient.isEntryPage(Uri.parse(view.getUrl()))) {
          finishSelection(null);
          return true;
        }
        // Downloads can report JSONL/GeoJSON as text, JSON or an unknown binary type.
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try {
          startActivityForResult(picker, OPEN_DOCUMENT);
        } catch (ActivityNotFoundException unavailable) {
          finishSelection(null);
        }
        return true;
      }
    });
    if (PhoneRelease.APP.equals(getPackageName())) updater = new PhoneUpdater(this);
    bridge = new PhoneBridge(this);
    bridge.setVisible(started);
    web.addJavascriptInterface(bridge, "CarrotNative");
    if (saved == null || web.restoreState(saved) == null) web.loadUrl(AssetClient.START_URL);
  }

  void rendererGone(WebView failed) {
    if (failed != web) return;
    rendererStopped = true;
    // The file chooser callback belongs to a renderer that can no longer receive a result.
    if (fileSelection != null) finishActivity(OPEN_DOCUMENT);
    fileSelection = null;
    disposeWebView();
    if (!isFinishing() && !isDestroyed()) showRecovery(true);
  }

  private void disposeWebView() {
    stopSmallWindowAudio();
    if (web == null) return;
    if (updater != null) updater.close();
    updater = null;
    bridge.close();
    bridge = null;
    WebView previous = web;
    web = null;
    if (previous.getParent() instanceof ViewGroup) {
      ((ViewGroup) previous.getParent()).removeView(previous);
    }
    previous.destroy();
  }

  private void showRecovery(boolean canRetry) {
    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    LinearLayout panel = new LinearLayout(this);
    panel.setOrientation(LinearLayout.VERTICAL);
    panel.setGravity(Gravity.CENTER);
    panel.setPadding(32, 32, 32, 32);
    panel.setBackgroundColor(0xff0c0f12);
    TextView message = new TextView(this);
    message.setGravity(Gravity.CENTER);
    message.setTextColor(0xfff3f4f5);
    message.setTextSize(18);
    message.setText(canRetry ? "주행 화면이 종료되었습니다."
        : "주행 화면을 열려면 Android 시스템 WebView가 필요합니다.\n"
          + "휴대폰에서 WebView 또는 Chrome을 사용 설정하고 업데이트한 뒤 당근 TM을 다시 여세요.");
    panel.addView(message);
    if (canRetry) {
      Button retry = new Button(this);
      retry.setText("주행 화면 다시 열기");
      retry.setOnClickListener(button -> {
        button.setEnabled(false);
        openWebView(null);
      });
      panel.addView(retry);
    }
    setContentView(panel);
  }

  private void finishSelection(Uri selected) {
    if (fileSelection != null) {
      fileSelection.onReceiveValue(selected == null ? null : new Uri[] {selected});
      fileSelection = null;
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == OPEN_DOCUMENT) {
      Uri selected = result == RESULT_OK && data != null ? data.getData() : null;
      finishSelection(selected != null && "content".equals(selected.getScheme()) ? selected : null);
    }
  }

  void deliverVision(PhoneBridge sender, String id, int status, String answer) {
    runOnUiThread(() -> {
      if (sender == bridge && web != null) {
        web.evaluateJavascript("window.__cvRoadAnswer?.(" + org.json.JSONObject.quote(id)
            + "," + status + "," + org.json.JSONObject.quote(answer) + ")", null);
      }
    });
  }

  void deliverDevices(PhoneBridge sender, String json) {
    runOnUiThread(() -> {
      if (sender == bridge && web != null) {
        web.evaluateJavascript("window.__cvDevices&&window.__cvDevices(" + json + ")", null);
      }
    });
  }

  void requestUpdate(PhoneBridge from, String action) {
    runOnUiThread(() -> {
      if (from != bridge || web == null || updater == null || web.getUrl() == null ||
          !AssetClient.isEntryPage(Uri.parse(web.getUrl()))) return;
      if (!"auto".equals(action) && (!started || !hasWindowFocus() || isInPictureInPictureMode())) return;
      updater.request(action);
    });
  }

  void updateStatus(PhoneUpdater sender, String state, String version, int size) {
    if (updater != sender || web == null) return;
    web.evaluateJavascript("window.__cvUpdate?.(" + org.json.JSONObject.quote(state)
        + "," + org.json.JSONObject.quote(version) + "," + size + ")", null);
  }

  private void hideSystemBars() {
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      WindowInsetsController controller = getWindow().getInsetsController();
      if (controller != null) {
        controller.hide(WindowInsets.Type.systemBars());
        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      }
    } else {
      getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
          | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
  }

  boolean supportsSmallWindow() {
    return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
  }

  void openSmallWindow(PhoneBridge from, boolean withSpeech) {
    runOnUiThread(() -> {
      if (bridge != from || !started || !supportsSmallWindow() || isInPictureInPictureMode()) return;
      if (withSpeech && Build.VERSION.SDK_INT >= 35) {
        try {
          smallWindowAudioRequested = startService(new Intent(this, SmallWindowAudioService.class)) != null;
        } catch (IllegalStateException | SecurityException unavailable) {
          smallWindowAudioRequested = false;
        }
      }
      boolean entered;
      try {
        entered = enterPictureInPictureMode(new PictureInPictureParams.Builder()
            .setAspectRatio(new Rational(16, 9)).build());
      } catch (IllegalStateException | SecurityException unavailable) {
        entered = false;
      }
      if (!entered) {
        stopSmallWindowAudio();
        if (web != null) web.evaluateJavascript("window.__cvPipRejected?.()", null);
      }
    });
  }

  @Override
  public void onPictureInPictureModeChanged(boolean inPip, Configuration configuration) {
    super.onPictureInPictureModeChanged(inPip, configuration);
    if (!inPip) stopSmallWindowAudio();
    if (web != null) web.evaluateJavascript("window.__cvPipChanged?.(" + inPip + ")", null);
  }

  private void stopSmallWindowAudio() {
    if (smallWindowAudioRequested) {
      smallWindowAudioRequested = false;
      stopService(new Intent(this, SmallWindowAudioService.class));
    }
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (focused) hideSystemBars();
  }

  @Override
  protected void onStart() {
    super.onStart();
    started = true;
    if (bridge != null) bridge.setVisible(true);
    if (web != null) web.onResume();
  }

  @Override
  protected void onStop() {
    started = false;
    stopSmallWindowAudio();
    if (bridge != null) bridge.setVisible(false);
    if (web != null) web.onPause();
    super.onStop();
  }

  @Override
  protected void onSaveInstanceState(Bundle saved) {
    super.onSaveInstanceState(saved);
    saved.putBoolean(RENDERER_STOPPED, rendererStopped);
    if (web != null) web.saveState(saved);
  }

  @Override
  protected void onDestroy() {
    stopSmallWindowAudio();
    finishSelection(null);
    disposeWebView();
    super.onDestroy();
  }

  @Override
  public void onBackPressed() {
    if (web == null) {
      finish();
      return;
    }
    web.evaluateJavascript("(window.__cvBack && window.__cvBack()) === true", handled -> {
      if (!"true".equals(handled)) finish();
    });
  }
}
