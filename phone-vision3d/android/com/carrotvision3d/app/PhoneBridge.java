package com.carrotvision3d.app;

import android.content.ContentResolver;
import android.content.ContentValues;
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
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;

/** JavaScript contract used by the packaged driving screen since 2.18. */
public final class PhoneBridge {
  private final MainActivity activity;
  private final ContentResolver resolver;
  private final AtomicBoolean finding = new AtomicBoolean(false);
  private final AtomicBoolean offering = new AtomicBoolean(false);
  private final ConcurrentHashMap<String, Link> links = new ConcurrentHashMap<>();
  private volatile boolean closed;
  private OutputStream out;
  private Uri pendingUri;
  private File pendingFile;
  private File finalFile;
  private String savedTo;

  PhoneBridge(MainActivity activity) {
    this.activity = activity;
    resolver = activity.getContentResolver();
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
  public void openSmallWindow() {
    if (!closed) activity.openSmallWindow(this);
  }

  @JavascriptInterface
  public void autoSmallWindow(boolean wanted) {
    if (!closed) activity.autoSmallWindow(this, wanted);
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

  private static final class Link {
    StateSocket socket;
    StateRelay relay;

    void stop() {
      relay.stop();
      socket.stop();
    }
  }

  /** Driving state only. The page cannot choose the port, path or headers. */
  @JavascriptInterface
  public boolean stateOpen(String id, String host, String services) {
    return StateSocket.valid(host, services) && open(id, host, services);
  }

  /** Road camera pictures for recognition on this phone. Read only, nothing is stored. */
  @JavascriptInterface
  public boolean cameraOpen(String id, String host) {
    return StateSocket.valid(host, "camera") && open(id, host, null);
  }

  private boolean open(String id, String host, String services) {
    if (closed || !StateRelay.valid(id) || links.size() >= 4) return false;
    Link link = new Link();
    link.relay = new StateRelay(id, (script, done) -> activity.deliverState(this, script, done),
        () -> links.remove(id, link), services == null);
    link.socket = new StateSocket(host, services, link.relay);
    if (links.putIfAbsent(id, link) != null) return false;
    new Thread(link.socket, services == null ? "camera-socket" : "state-socket").start();
    if (closed) stateClose(id);
    return true;
  }

  @JavascriptInterface
  public void stateClose(String id) {
    Link link = id == null ? null : links.remove(id);
    if (link != null) link.stop();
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
    for (String id : links.keySet()) stateClose(id);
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
