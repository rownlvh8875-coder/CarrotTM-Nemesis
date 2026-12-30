package com.carrotvision3d.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;

/** JavaScript contract used by the packaged driving screen since 2.18. */
public final class PhoneBridge {
  private final MainActivity activity;
  private final ContentResolver resolver;
  private final NavigationSpeech speech;
  private final AtomicBoolean finding = new AtomicBoolean(false);
  private final AtomicBoolean offering = new AtomicBoolean(false);
  private volatile boolean closed;
  private OutputStream out;
  private Uri pendingUri;
  private File pendingFile;
  private File finalFile;
  private String savedTo;

  PhoneBridge(MainActivity activity) {
    this.activity = activity;
    resolver = activity.getContentResolver();
    speech = new NavigationSpeech(activity);
  }

  void setVisible(boolean visible) {
    speech.setForeground(visible);
  }

  @JavascriptInterface
  public boolean supportsUpdates() {
    return !closed && PhoneRelease.APP.equals(activity.getPackageName());
  }

  @JavascriptInterface
  public void requestUpdate(String action) {
    if (supportsUpdates() && action != null) activity.requestUpdate(this, action);
  }

  @JavascriptInterface
  public boolean supportsSmallWindow() {
    return !closed && activity.supportsSmallWindow();
  }

  @JavascriptInterface
  public boolean isInSmallWindow() {
    return !closed && activity.isInPictureInPictureMode();
  }

  @JavascriptInterface
  public void openSmallWindow(boolean withSpeech) {
    if (!closed) activity.openSmallWindow(this, withSpeech);
  }

  @JavascriptInterface
  public boolean speakNavigation(String text, int volume) {
    return !closed && speech.speak(text, volume);
  }

  @JavascriptInterface
  public void stopNavigationSpeech() {
    speech.requestStop();
  }

  @JavascriptInterface
  public boolean roadOffer(String host, String id, String device, String sdp) {
    if (closed || !RoadSignal.valid(host, id, device, sdp)
        || !offering.compareAndSet(false, true)) return false;
    new Thread(() -> {
      RoadSignal reply = new RoadSignal();
      try {
        reply.post(host, id, device, sdp);
      } catch (Exception ignored) {
        // Camera signalling must not interrupt compact-state reception.
      } finally {
        offering.set(false);
        if (!closed) activity.deliverVision(this, id, reply.status, reply.sdp);
      }
    }, "road-offer").start();
    return true;
  }

  @JavascriptInterface
  public void findDevices() {
    if (closed || !finding.compareAndSet(false, true)) return;
    new Thread(() -> {
      String result = "[]";
      try {
        result = new JSONArray(DeviceFinder.find(6000)).toString();
      } catch (RuntimeException unavailable) {
        // Manual IP entry stays available when Android limits discovery.
      } finally {
        finding.set(false);
        activity.deliverDevices(this, result);
      }
    }, "device-finder").start();
  }

  @JavascriptInterface
  public boolean openNavi(boolean adjacent) {
    return openNaviApp("tmap", adjacent);
  }

  @JavascriptInterface
  public boolean openNaviApp(String app, boolean adjacent) {
    if (closed) return false;
    String pkg;
    if ("tmap".equals(app)) pkg = "com.skt.tmap.ku";
    else if ("naver".equals(app)) pkg = "com.nhn.android.nmap";
    else return false;
    Intent intent = activity.getPackageManager().getLaunchIntentForPackage(pkg);
    if (intent == null) return false;
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    if (adjacent) intent.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT);
    activity.runOnUiThread(() -> {
      try {
        if (!closed) activity.startActivity(intent);
      } catch (RuntimeException unavailable) {
        // The package may have been disabled between resolving and launching.
      }
    });
    return true;
  }

  @JavascriptInterface
  public synchronized boolean saveBegin(String filename) {
    if (closed) return false;
    cancelSave();
    String name = filename == null ? "" : filename.replaceAll("[^A-Za-z0-9._-]", "_");
    if (name.isEmpty() || name.length() > 80 || name.startsWith(".")) name = "carrot-rec.jsonl";
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CarrotVision3D");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        pendingUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (pendingUri == null) throw new IOException("Downloads unavailable");
        out = resolver.openOutputStream(pendingUri);
        if (out == null) throw new IOException("Downloads unavailable");
        savedTo = "Download/CarrotVision3D/" + name;
      } else {
        File folder = activity.getExternalFilesDir("recordings");
        if (folder == null) return false;
        finalFile = new File(folder, name);
        pendingFile = File.createTempFile("record-", ".partial", folder);
        out = new FileOutputStream(pendingFile);
        savedTo = finalFile.getAbsolutePath();
      }
      return true;
    } catch (IOException | RuntimeException failure) {
      cancelSave();
      return false;
    }
  }

  @JavascriptInterface
  public synchronized boolean saveChunk(String base64) {
    if (out == null || base64 == null) return false;
    try {
      out.write(Base64.decode(base64, Base64.DEFAULT));
      return true;
    } catch (IOException | RuntimeException failure) {
      cancelSave();
      return false;
    }
  }

  @JavascriptInterface
  public synchronized String saveEnd() {
    if (out == null) return "";
    try {
      out.close();
      out = null;
      if (pendingUri != null && Build.VERSION.SDK_INT >= 29) {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        if (resolver.update(pendingUri, values, null, null) == 0) throw new IOException("Missing recording");
      } else if (!pendingFile.renameTo(finalFile)) {
        throw new IOException("Recording could not be published");
      }
      pendingUri = null;
      pendingFile = null;
      finalFile = null;
      return savedTo;
    } catch (IOException | RuntimeException failure) {
      cancelSave();
      return "";
    }
  }

  synchronized void close() {
    closed = true;
    speech.close();
    cancelSave();
  }

  private void cancelSave() {
    if (out != null) {
      try { out.close(); } catch (IOException ignored) { }
      out = null;
    }
    if (pendingUri != null) {
      try { resolver.delete(pendingUri, null, null); } catch (RuntimeException ignored) { }
      pendingUri = null;
    }
    if (pendingFile != null) pendingFile.delete();
    pendingFile = null;
    finalFile = null;
    savedTo = "";
  }
}
