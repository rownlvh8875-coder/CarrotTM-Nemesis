package com.carrotvision3d.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** Only a stable GitHub release of this app may supply an installer. */
final class PhoneRelease {
  static final String APP = "com.carrottm.nemesis";
  static final String CERT = "2847b7d414f03845144d7d38851fed70384345bc6a3c4c5447be9b150499a0d9";
  static final String REPO = "rownlvh8875-coder/CarrotTM-Nemesis";
  static final String LATEST = "https://api.github.com/repos/" + REPO + "/releases/latest";
  private static final int MAX_APK = 180 * 1024 * 1024;
  final String version;
  final String sha;
  final int size;

  private PhoneRelease(String version, String sha, int size) {
    this.version = version;
    this.sha = sha;
    this.size = size;
  }

  static boolean newer(String next, String current) {
    String pattern = "(?:0|[1-9][0-9]{0,5})(?:\\.(?:0|[1-9][0-9]{0,5})){1,2}";
    if (next == null || !next.matches(pattern) || current == null || !current.matches(pattern)) return false;
    String[] a = next.split("\\."), b = current.split("\\.");
    for (int i = 0; i < 3; i++) {
      int left = i < a.length ? Integer.parseInt(a[i]) : 0;
      int right = i < b.length ? Integer.parseInt(b[i]) : 0;
      if (left != right) return left > right;
    }
    return false;
  }

  static PhoneRelease parse(String text, String current) throws Exception {
    JSONObject json = new JSONObject(text);
    if (json.getBoolean("draft") || json.getBoolean("prerelease")) return null;
    String tag = json.getString("tag_name");
    if (!tag.startsWith("phone-v")) return null;
    String version = tag.substring(7);
    if (!newer(version, current)) return null;
    JSONArray assets = json.getJSONArray("assets");
    for (int i = 0; i < assets.length(); i++) {
      JSONObject item = assets.getJSONObject(i);
      if (!("CarrotTM-" + version + ".apk").equals(item.getString("name"))) continue;
      long length = item.getLong("size");
      String digest = item.getString("digest");
      if (!"uploaded".equals(item.getString("state")) || length <= 0 || length > MAX_APK
          || !digest.matches("sha256:[0-9a-f]{64}")) throw new IOException("Invalid APK metadata");
      // Neither a web page nor release notes may supply the URL.
      return new PhoneRelease(version, digest.substring(7), (int) length);
    }
    return null;
  }

  String address() {
    return "https://github.com/" + REPO + "/releases/download/phone-v" + version
        + "/CarrotTM-" + version + ".apk";
  }

  boolean matches(String packageName, String name, long code, long currentCode, String signer) {
    return APP.equals(packageName) && version.equals(name) && code > currentCode && CERT.equals(signer);
  }

  static boolean allowed(URI uri) {
    String host = uri.getHost();
    return "https".equals(uri.getScheme()) && uri.getPort() == -1 && uri.getRawUserInfo() == null
        && uri.getFragment() == null && host != null && host.equals(uri.getRawAuthority())
        && ("github.com".equals(host) || "api.github.com".equals(host)
        || "release-assets.githubusercontent.com".equals(host) || "objects.githubusercontent.com".equals(host));
  }

  static String check() throws Exception {
    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    fetch(LATEST, buffer, 512 * 1024, null);
    return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
  }

  void download(File target) throws Exception {
    try (FileOutputStream out = new FileOutputStream(target)) {
      fetch(address(), out, size, sha);
    }
  }

  private static void fetch(String address, OutputStream out, int cap, String hash) throws Exception {
    URI url = URI.create(address);
    long start = System.nanoTime();
    for (int n = 0; n <= 4 && allowed(url); n++) {
      HttpsURLConnection http = (HttpsURLConnection) url.toURL().openConnection();
      try {
        http.setInstanceFollowRedirects(false);
        http.setUseCaches(false);
        http.setConnectTimeout(9000);
        http.setReadTimeout(15000);
        http.setRequestProperty("User-Agent", "CarrotTM-Android");
        http.setRequestProperty("Accept-Encoding", "identity");
        int status = http.getResponseCode();
        if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
          url = url.resolve(http.getHeaderField("Location"));
          continue;
        }
        if (status != 200 || http.getContentLengthLong() > cap) throw new IOException("Unavailable");
        try (InputStream in = http.getInputStream()) {
          copy(in, out, cap, hash, start);
          return;
        }
      } finally {
        http.disconnect();
      }
    }
    throw new IOException("Invalid redirect");
  }

  static void copy(InputStream in, OutputStream out, int limit, String hash, long start) throws Exception {
    byte[] chunk = new byte[32768];
    int count = 0;
    MessageDigest md = MessageDigest.getInstance("SHA-256");
    for (int n; (n = in.read(chunk)) != -1;) {
      if ((count += n) > limit || Thread.currentThread().isInterrupted()
          || System.nanoTime() - start > (hash == null ? 25L : 240L) * 1000000000L)
        throw new IOException("Transfer limit");
      md.update(chunk, 0, n);
      out.write(chunk, 0, n);
    }
    if (hash != null && (count != limit || !hash.equals(hex(md.digest()))))
      throw new IOException("Wrong APK size or digest");
  }

  static String hex(byte[] data) {
    StringBuilder s = new StringBuilder();
    for (byte b : data) s.append(String.format(Locale.ROOT, "%02x", b & 255));
    return s.toString();
  }
}
