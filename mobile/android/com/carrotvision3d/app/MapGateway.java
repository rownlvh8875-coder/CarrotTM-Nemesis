package com.carrotvision3d.app;

import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import javax.net.ssl.HttpsURLConnection;

public final class MapGateway {
  private static final int MAX_BYTES = 12 * 1024 * 1024;
  private static final String HOST = "appassets.androidplatform.net";
  private static final String LIVE = "/__tm/map/vworld";
  private static final String OFFLINE = "/__tm/map/offline";

  private MapGateway() {}

  public static WebResourceResponse serve(Uri request) {
    if (!HOST.equals(request.getHost())) return null;
    String path = request.getPath();
    if (!LIVE.equals(path) && !OFFLINE.equals(path)) return null;

    try {
      String box = request.getQueryParameter("bbox");
      validateBox(box);
      if (LIVE.equals(path)) return vworld(request, box);
      return offline(box);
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
    return get(endpoint.build(), 10000);
  }

  static String overpassQuery(String box) {
    validateBox(box);
    String[] c = box.split(",");
    String bounds = "(" + c[1] + "," + c[0] + "," + c[3] + "," + c[2] + ")";
    return "[out:json][timeout:15];(way[\"building\"]" + bounds + ";" +
        "relation[\"building\"][\"type\"=\"multipolygon\"]" + bounds + ";" +
        "way[\"footway\"=\"sidewalk\"]" + bounds + ";" +
        "relation[\"footway\"=\"sidewalk\"][\"type\"=\"multipolygon\"]" + bounds + ";);out geom;";
  }

  private static WebResourceResponse offline(String box) throws IOException {
    Uri endpoint = Uri.parse("https://ovp.dresel.systems/api-as/interpreter").buildUpon()
        .appendQueryParameter("data", overpassQuery(box)).build();
    return get(endpoint, 22000);
  }

  private static WebResourceResponse get(Uri url, int readTimeout) throws IOException {
    HttpsURLConnection connection = (HttpsURLConnection) URI.create(url.toString()).toURL().openConnection();
    connection.setConnectTimeout(9000);
    connection.setReadTimeout(readTimeout);
    connection.setInstanceFollowRedirects(false);
    connection.setUseCaches(false);
    connection.setRequestProperty("Accept", "application/json");
    connection.setRequestProperty("User-Agent", "Carrot-TM-Map/2.15 (Android)");
    try {
      int status = connection.getResponseCode();
      if (status == 401 || status == 403) return error(status, "Unauthorized", "AUTH_ERROR");
      if (status == 429) return error(429, "Too Many Requests", "RATE_LIMIT");
      if (status < 200 || status >= 300) return error(502, "Bad Gateway", "UPSTREAM_ERROR");
      try (InputStream input = connection.getInputStream();
          ByteArrayOutputStream data = new ByteArrayOutputStream()) {
        byte[] buffer = new byte[8192];
        int read;
        while ((read = input.read(buffer)) != -1) {
          if (data.size() + read > MAX_BYTES) return error(422, "Unprocessable Content", "SIZE_LIMIT");
          data.write(buffer, 0, read);
        }
        return response(200, "OK", data.toByteArray());
      }
    } finally {
      connection.disconnect();
    }
  }

  private static WebResourceResponse error(int status, String reason, String code) {
    return response(status, reason, ("{\"gatewayError\":\"" + code + "\"}").getBytes(StandardCharsets.UTF_8));
  }

  private static WebResourceResponse response(int status, String reason, byte[] payload) {
    return new WebResourceResponse("application/json", "utf-8", status, reason,
        Collections.singletonMap("Cache-Control", "no-store"),
        new ByteArrayInputStream(payload));
  }
}
