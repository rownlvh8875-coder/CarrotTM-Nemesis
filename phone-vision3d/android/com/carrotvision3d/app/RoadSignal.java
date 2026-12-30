package com.carrotvision3d.app;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/** Fixed local road-camera offer only. No command services or forced takeover. */
final class RoadSignal {
  int status;
  String sdp = "";

  static boolean valid(String host, String id, String device, String offer) {
    if (host == null || id == null || device == null || offer == null
        || !id.matches("[a-z0-9-]{8,64}") || !device.matches("[a-z0-9-]{8,64}")
        || offer.length() > 65536 || !offer.startsWith("v=0")
        || !offer.contains("m=video ") || !offer.contains("a=recvonly")
        || offer.contains("m=audio ") || !host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) return false;
    String[] parts = host.split("\\.");
    for (String octet : parts) {
      if ((octet.length() > 1 && octet.startsWith("0")) || Integer.parseInt(octet) > 255) return false;
    }
    int second = Integer.parseInt(parts[1]);
    return "10".equals(parts[0]) || ("192".equals(parts[0]) && second == 168)
        || ("172".equals(parts[0]) && second >= 16 && second <= 31);
  }

  void post(String host, String id, String device, String offer) throws Exception {
    JSONObject payload = new JSONObject().put("sdp", offer)
        .put("cameras", new JSONArray().put("road"))
        .put("bridge_services_in", new JSONArray()).put("bridge_services_out", new JSONArray())
        .put("client_id", device).put("device_id", device).put("tab_id", device)
        .put("attempt_id", id).put("takeover", false).put("carrot_state", true);
    byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
    HttpURLConnection http = (HttpURLConnection) new URL("http://" + host + ":7000/stream")
        .openConnection(Proxy.NO_PROXY);
    try {
      http.setInstanceFollowRedirects(false);
      http.setConnectTimeout(2500);
      http.setReadTimeout(5000);
      http.setRequestMethod("POST");
      http.setDoOutput(true);
      http.setRequestProperty("Content-Type", "application/json");
      http.setFixedLengthStreamingMode(body.length);
      try (OutputStream out = http.getOutputStream()) { out.write(body); }
      status = http.getResponseCode();
      if (status != 200) return;
      ByteArrayOutputStream bytes = new ByteArrayOutputStream();
      try (InputStream in = http.getInputStream()) {
        byte[] chunk = new byte[4096];
        for (int n; (n = in.read(chunk)) != -1;) {
          if (bytes.size() + n > 65536) return;
          bytes.write(chunk, 0, n);
        }
      }
      JSONObject reply = new JSONObject(bytes.toString("UTF-8"));
      if (!id.equals(reply.optString("attempt_id", id))) return;
      sdp = reply.optString("sdp", "");
    } finally {
      http.disconnect();
    }
  }
}
