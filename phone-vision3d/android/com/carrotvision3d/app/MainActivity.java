package com.carrotvision3d.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.TextView;

public final class MainActivity extends Activity {
  private static final int OPEN_DOCUMENT = 18;
  private WebView web;
  private PhoneBridge bridge;
  private ValueCallback<Uri[]> fileSelection;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams layout = getWindow().getAttributes();
      layout.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(layout);
    }
    try {
      web = new WebView(this);
    } catch (RuntimeException unavailable) {
      if (WebView.getCurrentWebViewPackage() != null) throw unavailable;
      TextView recovery = new TextView(this);
      recovery.setGravity(Gravity.CENTER);
      recovery.setPadding(32, 32, 32, 32);
      recovery.setTextColor(0xfff3f4f5);
      recovery.setBackgroundColor(0xff0c0f12);
      recovery.setTextSize(18);
      recovery.setText("주행 화면을 열려면 Android 시스템 WebView가 필요합니다.\n"
          + "휴대폰에서 WebView 또는 Chrome을 사용 설정하고 업데이트한 뒤 당근 TM을 다시 여세요.");
      setContentView(recovery);
      getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      return;
    }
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
    bridge = new PhoneBridge(this);
    web.addJavascriptInterface(bridge, "CarrotNative");
    if (saved == null || web.restoreState(saved) == null) web.loadUrl(AssetClient.START_URL);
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

  void deliverDevices(String json) {
    runOnUiThread(() -> {
      if (web != null) web.evaluateJavascript("window.__cvDevices&&window.__cvDevices(" + json + ")", null);
    });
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

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (focused) hideSystemBars();
  }

  @Override
  protected void onStart() {
    super.onStart();
    if (web != null) web.onResume();
  }

  @Override
  protected void onStop() {
    if (web != null) web.onPause();
    super.onStop();
  }

  @Override
  protected void onSaveInstanceState(Bundle saved) {
    super.onSaveInstanceState(saved);
    if (web != null) web.saveState(saved);
  }

  @Override
  protected void onDestroy() {
    finishSelection(null);
    if (web != null) {
      web.removeJavascriptInterface("CarrotNative");
      bridge.cancelSave();
      web.destroy();
      web = null;
    }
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
