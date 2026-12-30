package com.carrotvision3d.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;

/** JVM test. Supply an org.json implementation on the class path. No signing key needed. */
public final class PhoneReleaseTest {
  private static void expect(boolean value) {
    if (!value) throw new AssertionError();
  }

  private static void reject(String metadata) throws Exception {
    try {
      expect(PhoneRelease.parse(metadata, "2.32") == null);
    } catch (IOException | org.json.JSONException expected) {}
  }

  private static boolean copy(byte[] body, int length, String hash) throws Exception {
    try {
      PhoneRelease.copy(new ByteArrayInputStream(body), new ByteArrayOutputStream(), length, hash, System.nanoTime());
      return true;
    } catch (IOException expected) {
      return false;
    }
  }

  public static void main(String[] args) throws Exception {
    expect(PhoneRelease.newer("2.100", "2.99"));
    expect(PhoneRelease.newer("3.0", "2.99"));
    expect(PhoneRelease.newer("2.32.1", "2.32"));
    for (String value : new String[]{"2.32.0", "2.31", "2.32", "2.33-rc", "2.033", "../3.1", "3.1234567890"})
      expect(!PhoneRelease.newer(value, "2.32"));
    byte[] data = {4, 5, 6};
    String sha = PhoneRelease.hex(MessageDigest.getInstance("SHA-256").digest(data));
    String json = "{\"tag_name\":\"phone-v2.33\",\"draft\":false,\"prerelease\":false,\"assets\":"
        + "[{\"name\":\"CarrotTM-2.33.apk\",\"state\":\"uploaded\",\"size\":3,\"digest\":\"sha256:" + sha
        + "\",\"browser_download_url\":\"https://untrusted.example/a\"}]}";
    PhoneRelease next = PhoneRelease.parse(json, "2.32");
    expect(next.address().equals("https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/download/phone-v2.33/CarrotTM-2.33.apk"));
    expect(PhoneRelease.allowed(URI.create(next.address())));
    expect(PhoneRelease.allowed(URI.create("https://release-assets.githubusercontent.com/file?token=test")));
    for (String url : new String[]{"http://github.com/f", "https://github.com.evil.example/f",
        "https://untrusted.example@github.com/f", "https://github.com:8000/", "file:///temp", "//github.com/f"})
      expect(!PhoneRelease.allowed(URI.create(url)));
    reject(json.replace("\"draft\":false", "\"draft\":true"));
    reject(json.replace("\"prerelease\":false", "\"prerelease\":true"));
    reject(json.replace("CarrotTM-", "trial-"));
    reject(json.replace("phone-v", "v"));
    reject(json.replace("2.33", "2.31"));
    reject(json.replace("uploaded", "starter"));
    reject(json.replace(sha, "bad"));
    reject(json.replace("\"size\":3", "\"size\":2147483650"));
    expect(next.matches(PhoneRelease.APP, "2.33", 40, 39, PhoneRelease.CERT));
    expect(!next.matches(PhoneRelease.APP, "2.33", 40, 39, sha));
    expect(!next.matches(PhoneRelease.APP, "2.33", 39, 39, PhoneRelease.CERT));
    expect(!next.matches(PhoneRelease.APP, "2.34", 40, 39, PhoneRelease.CERT));
    expect(!next.matches("trial", "2.33", 40, 39, PhoneRelease.CERT));
    String release234 = json.replace("2.33", "2.34");
    PhoneRelease upgrade = PhoneRelease.parse(release234, "2.33");
    expect(upgrade.matches(PhoneRelease.APP, "2.34", 41, 40, PhoneRelease.CERT));
    expect(!upgrade.matches(PhoneRelease.APP, "2.34", 40, 40, PhoneRelease.CERT));
    expect(!upgrade.matches("trial", "2.34", 41, 40, PhoneRelease.CERT));
    expect(!upgrade.matches(PhoneRelease.APP, "2.34", 41, 40, sha));
    expect(PhoneRelease.parse(release234, "2.34") == null);
    String release235 = json.replace("2.33", "2.35");
    PhoneRelease latest235 = PhoneRelease.parse(release235, "2.34");
    expect(latest235.matches(PhoneRelease.APP, "2.35", 42, 41, PhoneRelease.CERT));
    expect(!latest235.matches(PhoneRelease.APP, "2.35", 41, 41, PhoneRelease.CERT));
    expect(!latest235.matches("trial", "2.35", 42, 41, PhoneRelease.CERT));
    expect(!latest235.matches(PhoneRelease.APP, "2.35", 42, 41, sha));
    expect(PhoneRelease.parse(release235, "2.35") == null);
    String release2368 = json.replace("2.33", "2.36.8");
    PhoneRelease latest2368 = PhoneRelease.parse(release2368, "2.35");
    expect(latest2368.address().endsWith("/phone-v2.36.8/CarrotTM-2.36.8.apk"));
    expect(latest2368.matches(PhoneRelease.APP, "2.36.8", 52, 42, PhoneRelease.CERT));
    expect(!latest2368.matches(PhoneRelease.APP, "2.36.8", 42, 42, PhoneRelease.CERT));
    expect(!latest2368.matches("com.carrotvision3d.stm.traffictrial", "2.36.8", 52, 42, PhoneRelease.CERT));
    expect(!latest2368.matches(PhoneRelease.APP, "2.36.8", 52, 42, sha));
    expect(PhoneRelease.parse(release2368, "2.36.8") == null);
    expect(PhoneRelease.parse(release2368, "2.36.9") == null);
    String release2369 = json.replace("2.33", "2.36.9");
    PhoneRelease latest2369 = PhoneRelease.parse(release2369, "2.36.8");
    expect(latest2369.address().endsWith("/phone-v2.36.9/CarrotTM-2.36.9.apk"));
    expect(latest2369.matches(PhoneRelease.APP, "2.36.9", 53, 52, PhoneRelease.CERT));
    expect(!latest2369.matches(PhoneRelease.APP, "2.36.9", 52, 52, PhoneRelease.CERT));
    expect(PhoneRelease.parse(release2369, "2.36.9") == null);
    String release23610 = json.replace("2.33", "2.36.10");
    PhoneRelease latest23610 = PhoneRelease.parse(release23610, "2.36.9");
    expect(latest23610.address().endsWith("/phone-v2.36.10/CarrotTM-2.36.10.apk"));
    expect(latest23610.matches(PhoneRelease.APP, "2.36.10", 54, 53, PhoneRelease.CERT));
    expect(!latest23610.matches(PhoneRelease.APP, "2.36.10", 53, 53, PhoneRelease.CERT));
    expect(PhoneRelease.parse(release2369, "2.36.10") == null);
    expect(copy(data, 3, sha));
    expect(!copy(data, 2, sha));
    expect(!copy(data, 4, sha));
    data[1]++;
    expect(!copy(data, 3, sha));
    System.out.println("Release checks passed");
    if (args.length == 3) {
      // Optional public round trip from an older version, without installing anything.
      String latest = PhoneRelease.check();
      PhoneRelease live = PhoneRelease.parse(latest, args[0]);
      expect(live != null && live.version.equals(args[1]));
      expect(PhoneRelease.parse(latest, args[1]) == null);
      live.download(new File(args[2]));
      System.out.println(live.version + " " + live.sha);
    }
  }
}
