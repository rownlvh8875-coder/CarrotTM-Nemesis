package com.carrotvision3d.app;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentSkipListSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Recognizes the present and the earlier Carrot Web on the phone's LAN. */
final class DeviceFinder {
  private static final String[] SKIP = {"lo", "rmnet", "ccmni", "pdp", "clat", "v4-", "tun",
      "ppp", "ims", "epdg", "radio", "dummy", "sit", "ip6"};
  private static final String[] LAN = {"wlan", "wl", "ap", "swlan", "softap", "eth", "en", "rndis", "usb", "br"};
  private static final String MARKER = "CarrotVisionCompact";
  private static final String MODERN_MARKER = "\"server_build_id\"";
  private static final int MAX_BYTES = 256 * 1024;

  private DeviceFinder() {}

  static List<String> find(long timeoutMs) {
    Set<String> hosts = candidateHosts();
    if (hosts.isEmpty()) return Collections.emptyList();
    Set<String> found = new ConcurrentSkipListSet<>();
    ExecutorService pool = Executors.newFixedThreadPool(48);
    try {
      for (String host : hosts) {
        pool.execute(() -> {
          if (isCarrotWeb(host)) found.add(host);
        });
      }
      pool.shutdown();
      pool.awaitTermination(timeoutMs, TimeUnit.MILLISECONDS);
    } catch (InterruptedException interrupted) {
      Thread.currentThread().interrupt();
    } finally {
      pool.shutdownNow();
    }
    return new ArrayList<>(found);
  }

  private static boolean startsWithAny(String name, String[] prefixes) {
    for (String prefix : prefixes) if (name.startsWith(prefix)) return true;
    return false;
  }

  private static Set<String> candidateHosts() {
    Set<String> hosts = new LinkedHashSet<>();
    try {
      Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
      while (interfaces != null && interfaces.hasMoreElements()) {
        NetworkInterface net = interfaces.nextElement();
        String name = net.getName().toLowerCase(Locale.ROOT);
        if (!net.isUp() || net.isLoopback() || net.isPointToPoint() || startsWithAny(name, SKIP)) continue;
        for (InterfaceAddress iface : net.getInterfaceAddresses()) {
          InetAddress ip = iface.getAddress();
          if (!(ip instanceof Inet4Address) || ip.isLinkLocalAddress() || ip.isLoopbackAddress()
              || ip.isMulticastAddress()) continue;
          boolean hotspot = startsWithAny(name, LAN) && iface.getNetworkPrefixLength() >= 22;
          if (!ip.isSiteLocalAddress() && !hotspot) continue;
          byte[] bytes = ip.getAddress();
          String prefix = (bytes[0] & 255) + "." + (bytes[1] & 255) + "." + (bytes[2] & 255) + ".";
          for (int suffix = 1; suffix <= 254; suffix++) hosts.add(prefix + suffix);
        }
      }
    } catch (SocketException | SecurityException unavailable) {
      // Some phones hide individual network interfaces from applications.
    }
    return hosts;
  }

  private static boolean isCarrotWeb(String host) {
    try {
      return answers(host, "/api/v1/health", MODERN_MARKER)
          || answers(host, "/js/realtime/vision_compact.js", MARKER);
    } catch (IOException | SecurityException unavailable) {
      return false; // No matching service on this hotspot address.
    }
  }

  private static boolean answers(String host, String path, String marker) throws IOException {
    HttpURLConnection connection = null;
    try {
      URL url = new URL("http", host, 7000, path);
      connection = (HttpURLConnection) url.openConnection();
      connection.setConnectTimeout(400);
      connection.setReadTimeout(1500);
      connection.setInstanceFollowRedirects(false);
      connection.setUseCaches(false);
      if (connection.getResponseCode() != 200) return false;
      try (InputStream stream = connection.getInputStream()) {
        byte[] buffer = new byte[8192];
        String tail = "";
        for (int remaining = MAX_BYTES; remaining > 0 && !Thread.currentThread().isInterrupted();) {
          int n = stream.read(buffer, 0, Math.min(remaining, buffer.length));
          if (n <= 0) break;
          remaining -= n;
          String part = tail + new String(buffer, 0, n, StandardCharsets.ISO_8859_1);
          if (part.contains(marker)) return true;
          tail = part.substring(Math.max(0, part.length() - marker.length() + 1));
        }
      }
    } finally {
      if (connection != null) connection.disconnect();
    }
    return false;
  }
}
