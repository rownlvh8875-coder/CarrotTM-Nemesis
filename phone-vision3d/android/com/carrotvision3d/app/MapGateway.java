package com.carrotvision3d.app;

import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

public final class MapGateway {
  private static final int MAX_BYTES = 12 * 1024 * 1024;
  private static final String HOST = "appassets.androidplatform.net";
  private static final String LIVE = "/__tm/map/vworld";
  private static final String OFFLINE = "/__tm/map/offline";

  private static final AtomicBoolean offlineBusy = new AtomicBoolean();

  private MapGateway() {}

  public static WebResourceResponse serve(Uri request) {
    if (!HOST.equals(request.getHost())) return null;
    String path = request.getPath();
    if (!LIVE.equals(path) && !OFFLINE.equals(path)) return null;

    try {
      String box = request.getQueryParameter("bbox");
      validateBox(box);
      if (LIVE.equals(path)) return vworld(request, box);
      return offline(box, request.getQueryParameter("provider"));
    } catch (IllegalArgumentException badInput) {
      return error(400, "Bad Request", "INVALID_REQUEST");
    } catch (IOException network) {
      return error(502, "Bad Gateway", "NETWORK_ERROR");
    }
  }

  static void validateBox(String box) {
    if (box == null || box.length() > 100) throw new IllegalArgumentException();
    String[] values = box.split(",", -1);
    if (values.length != 4) throw new IllegalArgumentException();
    double[] coords = new double[4];
    for (int i = 0; i < coords.length; i++) {
      if (!values[i].matches("-?[0-9]{1,3}(\\.[0-9]{1,7})?")) throw new IllegalArgumentException();
      coords[i] = Double.parseDouble(values[i]);
    }
    if (coords[0] < -180 || coords[2] > 180 || coords[1] < -85 || coords[3] > 85 ||
        !(coords[0] < coords[2] && coords[1] < coords[3])) throw new IllegalArgumentException();
    double centreLat = Math.toRadians((coords[1] + coords[3]) / 2);
    double width = (coords[2] - coords[0]) * 111320 * Math.cos(centreLat);
    double height = (coords[3] - coords[1]) * 111320;
    if (width > 1700 || height > 1700) throw new IllegalArgumentException();
  }

  private static WebResourceResponse vworld(Uri request, String box) throws IOException {
    String key = request.getQueryParameter("key");
    String domain = request.getQueryParameter("domain");
    if (key == null || !key.matches("[A-Za-z0-9_-]{8,128}")) throw new IllegalArgumentException();
    Uri.Builder endpoint = Uri.parse("https://api.vworld.kr/req/data").buildUpon()
        .appendQueryParameter("service", "data")
        .appendQueryParameter("request", "getfeature")
        .appendQueryParameter("version", "2.0")
        .appendQueryParameter("data", "LT_C_BLDGINFO")
        .appendQueryParameter("format", "json")
        .appendQueryParameter("crs", "EPSG:4326")
        .appendQueryParameter("geometry", "true")
        .appendQueryParameter("attribute", "true")
        .appendQueryParameter("geomfilter", "BOX(" + box + ")")
        .appendQueryParameter("key", key);
    if (domain != null && !domain.isEmpty()) {
      Uri registered = Uri.parse(domain);
      if (domain.length() > 256 || registered.getHost() == null ||
          registered.getUserInfo() != null || registered.getFragment() != null ||
          !("http".equals(registered.getScheme()) || "https".equals(registered.getScheme()))) {
        throw new IllegalArgumentException();
      }
      endpoint.appendQueryParameter("domain", domain);
    }
    String page = request.getQueryParameter("page");
    if (page == null || !page.matches("[1-4]")) throw new IllegalArgumentException();
    endpoint.appendQueryParameter("page", page);
    endpoint.appendQueryParameter("size", "true".equals(request.getQueryParameter("check")) ? "1" : "500");
    return get(endpoint.build(), 10000, null);
  }

  static String overpassQuery(String box) {
    validateBox(box);
    String[] c = box.split(",");
    String bounds = "(" + c[1] + "," + c[0] + "," + c[3] + "," + c[2] + ")";
    String road = "way[\"highway\"~\"^((motorway|trunk|primary|secondary|tertiary)(_link)?|unclassified|residential|living_street|service)$\"]";
    // Return ordinary roads as well as passages in the same bounded request.
    return "[out:json][timeout:15];(" + road + bounds + ";" +
        "node[\"highway\"~\"^(crossing|traffic_signals)$\"]" + bounds + ";" +
        "node[\"man_made\"=\"bridge_pier\"]" + bounds + ";" +
        "node[\"amenity\"=\"parking_entrance\"]" + bounds + ";" +
        "way[\"amenity\"~\"^(parking|parking_space)$\"][!\"building\"][!\"indoor\"]" + bounds + ";" +
        "node[\"barrier\"~\"^(gate|lift_gate)$\"]" + bounds + ";" +
        "node[\"barrier\"=\"toll_booth\"]" + bounds + ";" +
        "way[\"barrier\"~\"^(retaining_wall|noise_barrier)$\"]" + bounds + ";" +
        "way[\"barrier\"=\"wall\"][\"wall\"=\"noise_barrier\"]" + bounds + ";" +
        "way[\"road_marking\"=\"stop_line\"]" + bounds + ";" +
        "way[\"natural\"=\"water\"]" + bounds + ";" +
        "relation[\"natural\"=\"water\"][\"type\"=\"multipolygon\"]" + bounds + ";" +
        "way[\"waterway\"~\"^(riverbank|river|stream|canal)$\"]" + bounds + ";" +
        "way[\"landuse\"=\"reservoir\"]" + bounds + ";" +
        "way[\"natural\"=\"coastline\"]" + bounds + ";" +
        "node[~\"^traffic_sign(:(forward|backward))?$\"~\".\"]" + bounds + ";" +
        "node[\"highway\"~\"^(street_lamp|bus_stop)$\"]" + bounds + ";" +
        "way[\"barrier\"~\"^(guard_rail|jersey_barrier)$\"]" + bounds + ";" +
        "way[\"railway\"~\"^(rail|light_rail|tram)$\"]" + bounds + ";" +
        "way[\"man_made\"=\"embankment\"]" + bounds + ";" +
        "way[\"area:highway\"=\"traffic_island\"]" + bounds + ";" +
        "way[\"building\"]" + bounds + ";" +
        "relation[\"building\"][\"type\"=\"multipolygon\"]" + bounds + ";" +
        "way[\"footway\"~\"^(sidewalk|crossing)$\"]" + bounds + ";" +
        "relation[\"footway\"=\"sidewalk\"][\"type\"=\"multipolygon\"]" + bounds + ";);out geom;";
  }

  private static WebResourceResponse offline(String box, String provider) throws IOException {
    String host;
    if (provider == null || "coffee".equals(provider)) {
      host = "https://overpass.private.coffee/api/interpreter";
    } else if ("asia".equals(provider)) {
      host = "https://ovp.dresel.systems/api-as/interpreter";
    } else {
      throw new IllegalArgumentException();
    }
    if (!offlineBusy.compareAndSet(false, true)) return error(503, "Service Unavailable", "LOCAL_BUSY");
    try {
      byte[] query = ("data=" + Uri.encode(overpassQuery(box))).getBytes(StandardCharsets.UTF_8);
      return get(Uri.parse(host), 22000, query);
    } finally {
      offlineBusy.set(false);
    }
  }

  private static WebResourceResponse get(Uri url, int readTimeout, byte[] postBody) throws IOException {
    HttpsURLConnection connection = (HttpsURLConnection) URI.create(url.toString()).toURL().openConnection();
    connection.setConnectTimeout(9000);
    connection.setReadTimeout(readTimeout);
    connection.setInstanceFollowRedirects(false);
    connection.setUseCaches(false);
    connection.setRequestProperty("Accept", "application/json");
    connection.setRequestProperty("User-Agent", "Carrot-TM-Map (Android; +https://github.com/rownlvh8875-coder/CarrotTM-Nemesis)");
    try {
      if (postBody != null) {
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=utf-8");
        connection.setFixedLengthStreamingMode(postBody.length);
        try (OutputStream out = connection.getOutputStream()) { out.write(postBody); }
      }
      int status = connection.getResponseCode();
      String retry = connection.getHeaderField("Retry-After");
      if (status == 401 || status == 403) return error(status, "Unauthorized", "AUTH_ERROR");
      if (status == 429) return error(429, "Too Many Requests", "RATE_LIMIT", retry);
      if (status >= 500 || status == 408) return error(503, "Service Unavailable", "TEMPORARY", retry);
      if (status < 200 || status >= 300) return error(502, "Bad Gateway", "UPSTREAM_ERROR");
      try (InputStream input = connection.getInputStream();
          ByteArrayOutputStream data = new ByteArrayOutputStream()) {
        byte[] buffer = new byte[8192];
        int read;
        while ((read = input.read(buffer)) != -1) {
          if (data.size() + read > MAX_BYTES) return error(422, "Unprocessable Content", "SIZE_LIMIT");
          data.write(buffer, 0, read);
        }
        return response(200, "OK", data.toByteArray(), null);
      }
    } finally {
      connection.disconnect();
    }
  }

  private static WebResourceResponse error(int status, String reason, String code) {
    return error(status, reason, code, null);
  }

  private static WebResourceResponse error(int status, String reason, String code, String retry) {
    return response(status, reason, ("{\"gatewayError\":\"" + code + "\"}").getBytes(StandardCharsets.UTF_8), retry);
  }

  private static WebResourceResponse response(int status, String reason, byte[] payload, String retry) {
    Map<String, String> headers = new HashMap<>();
    headers.put("Cache-Control", "no-store");
    if (retry != null && retry.length() <= 80 && retry.matches("[A-Za-z0-9, :+\\-]+")) {
      headers.put("Retry-After", retry);
    }
    return new WebResourceResponse("application/json", "utf-8", status, reason,
        headers,
        new ByteArrayInputStream(payload));
  }
}
