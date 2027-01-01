package com.carrotvision3d.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.File;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Activity-scoped UI. Only the automatic metadata check can start without a tap. */
final class PhoneUpdater {
  private static final long RETRY = 30 * 60 * 1000L;
  private static final long HALF_DAY = 12 * 60 * 60 * 1000L;
  private final MainActivity activity;
  private final SharedPreferences prefs;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private volatile boolean closed;
  private boolean busy;
  private String state = "check";
  private PhoneRelease release;

  PhoneUpdater(MainActivity activity) {
    this.activity = activity;
    prefs = activity.getSharedPreferences("updates", Context.MODE_PRIVATE);
    if (PhoneRelease.APP.equals(activity.getPackageName())) worker.execute(this::tidy);
  }

  /** Removes a package that is installed by now and pieces of downloads that were cut off. */
  private void tidy() {
    try {
      File[] pieces = activity.getCacheDir().listFiles(
          (folder, name) -> name.startsWith("carrottm-") && name.endsWith(".apk"));
      // Downloads run on this same thread, so none is being written now.
      if (pieces != null) for (File piece : pieces) piece.delete();
      File ready = UpdateProvider.file(activity);
      if (!ready.isFile()) return;
      PackageInfo apk = activity.getPackageManager().getPackageArchiveInfo(ready.getPath(), 0);
      if (apk == null || code(apk) <= code(installed())) ready.delete();
    } catch (Exception unavailable) {
      // Only storage is at stake. The next start tries again.
    }
  }

  void close() {
    closed = true;
    worker.shutdownNow();
  }

  private void show(String next) {
    state = next;
    activity.updateStatus(this, next, release == null ? "" : release.version,
        release == null ? 0 : release.size);
  }

  // Compare the action with the one last shown. A double tap must not
  // turn a check into a download, or a download into an install.
  void request(String action) {
    if (closed || !PhoneRelease.APP.equals(activity.getPackageName())) return;
    if (busy) {
      show(state);
      return;
    }
    if ("auto".equals(action)) {
      if ("ready".equals(state) || "permission".equals(state)) {
        show(state);
        return;
      }
      long age = System.currentTimeMillis() - prefs.getLong("checked", 0);
      if (age >= 0 && age < HALF_DAY) {
        try {
          release = PhoneRelease.parse(prefs.getString("release", "{}"), installed().versionName);
          show(release == null ? "check" : "available");
          return;
        } catch (Exception invalid) {
          prefs.edit().clear().apply();
        }
      }
      long attempt = System.currentTimeMillis() - prefs.getLong("attempt", 0);
      if (attempt >= 0 && attempt < RETRY) {
        show("check");
        return;
      }
      check(false);
    } else if (!state.equals(action)) {
      show(state);
    } else if ("ready".equals(action) || "permission".equals(action)) {
      install();
    } else if ("available".equals(action) && release != null) {
      download();
    } else {
      check(true);
    }
  }

  private void check(boolean manual) {
    busy = true;
    prefs.edit().putLong("attempt", System.currentTimeMillis()).apply();
    show(manual ? "checking" : "check");
    worker.execute(() -> {
      try {
        PackageInfo local = installed();
        if (!PhoneRelease.CERT.equals(signer(local))) throw new SecurityException();
        PhoneRelease next = latest(local);
        if (closed) return;
        if (next == null && !closed) UpdateProvider.file(activity).delete();
        finish(next, next == null ? (manual ? "current" : "check") : "available");
      } catch (Exception unavailable) {
        finish(null, manual ? "offline" : "check");
      }
    });
  }

  /** Asks GitHub for the newest official release; null when this app already is that version. */
  private PhoneRelease latest(PackageInfo local) throws Exception {
    PhoneRelease next = PhoneRelease.parse(PhoneRelease.check(), local.versionName);
    if (closed) return next;
    // Cache only the fields used by the updater, never release notes or URLs.
    JSONObject cached = new JSONObject();
    cached.put("draft", false).put("prerelease", false)
        .put("tag_name", "phone-v" + (next == null ? local.versionName : next.version));
    if (next != null) {
      JSONObject apk = new JSONObject().put("name", "CarrotTM-" + next.version + ".apk")
          .put("size", next.size).put("state", "uploaded").put("digest", "sha256:" + next.sha);
      cached.put("assets", new org.json.JSONArray().put(apk));
    }
    prefs.edit().putLong("checked", System.currentTimeMillis()).putString("release", cached.toString()).apply();
    return next;
  }

  private void finish(PhoneRelease next, String message) {
    activity.runOnUiThread(() -> {
      if (closed) return;
      busy = false;
      release = next;
      show(message);
    });
  }

  private int flags() {
    return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
  }

  private PackageInfo installed() throws PackageManager.NameNotFoundException {
    return activity.getPackageManager().getPackageInfo(PhoneRelease.APP, flags());
  }

  private static String signer(PackageInfo info) throws Exception {
    Signature[] signers = Build.VERSION.SDK_INT >= 28
        ? info.signingInfo.getApkContentsSigners() : info.signatures;
    if (signers == null || signers.length != 1) throw new SecurityException();
    return PhoneRelease.hex(MessageDigest.getInstance("SHA-256").digest(signers[0].toByteArray()));
  }

  private static long code(PackageInfo info) {
    return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
  }

  // The offer on the button can be half a day old, so a tap always takes the release
  // that is the latest at that moment.
  private void download() {
    busy = true;
    show("downloading");
    worker.execute(() -> {
      File part = null;
      try {
        PackageInfo local = installed();
        if (!PhoneRelease.CERT.equals(signer(local))) throw new SecurityException();
        PhoneRelease target = latest(local);
        if (target == null) {
          finish(null, "current");
          return;
        }
        part = File.createTempFile("carrottm-", ".apk", activity.getCacheDir());
        target.download(part);
        PackageInfo apk = activity.getPackageManager().getPackageArchiveInfo(part.getPath(), flags());
        if (apk == null || !target.matches(apk.packageName, apk.versionName, code(apk), code(local), signer(apk)))
          throw new SecurityException();
        if (closed || !part.renameTo(UpdateProvider.file(activity))) throw new SecurityException();
        finish(target, "ready");
      } catch (Exception invalid) {
        prefs.edit().clear().apply();
        finish(null, "failed");
      } finally {
        if (part != null) part.delete();
      }
    });
  }

  private void install() {
    try {
      File apk = UpdateProvider.file(activity);
      if (release == null || !apk.isFile() || apk.length() != release.size) {
        show("failed");
        return;
      }
      if (!activity.getPackageManager().canRequestPackageInstalls()) {
        show("permission");
        activity.openingOwnScreen();
        activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + PhoneRelease.APP)));
        return;
      }
      show("ready");
      activity.openingOwnScreen();
      activity.startActivity(new Intent(Intent.ACTION_VIEW)
          .setDataAndType(UpdateProvider.URI, UpdateProvider.MIME)
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    } catch (RuntimeException unavailable) {
      show("failed");
    }
  }
}
