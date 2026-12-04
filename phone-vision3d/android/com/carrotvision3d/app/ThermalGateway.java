package com.carrotvision3d.app;

import android.content.Context;
import android.os.Build;
import android.os.PowerManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Read-only thermal status for the packaged WebView page. */
public final class ThermalGateway {
  private static final String ORIGIN = "http://appassets.androidplatform.net";
  private static final String URL = ORIGIN + "/__tm/device/thermal";

  private ThermalGateway() {}

  public static WebResourceResponse serve(Context context, WebResourceRequest request) {
    if (!URL.equals(request.getUrl().toString())) return null;
    if (!"GET".equals(request.getMethod())) return response(405, "Method Not Allowed", "{}");
    Map<String, String> headers = request.getRequestHeaders();
    String origin = header(headers, "Origin");
    if (request.isForMainFrame() || !"thermal".equals(header(headers, "X-TM-Diagnostics"))
        || (origin != null && !ORIGIN.equals(origin))) {
      return response(403, "Forbidden", "{}");
    }
    Integer status = null;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
      if (power != null) {
        try {
          int value = power.getCurrentThermalStatus();
          if (value >= PowerManager.THERMAL_STATUS_NONE
              && value <= PowerManager.THERMAL_STATUS_SHUTDOWN) status = value;
        } catch (RuntimeException unavailable) {
          // Service unavailable. The client distinguishes null from THERMAL_STATUS_NONE.
        }
      }
    }
    return response(200, "OK", "{\"status\":" + status + "}");
  }

  private static String header(Map<String, String> headers, String name) {
    for (Map.Entry<String, String> entry : headers.entrySet()) {
      if (name.equalsIgnoreCase(entry.getKey())) return entry.getValue();
    }
    return null;
  }

  private static WebResourceResponse response(int status, String reason, String json) {
    Map<String, String> headers = new HashMap<>();
    headers.put("Cache-Control", "no-store");
    headers.put("X-Content-Type-Options", "nosniff");
    return new WebResourceResponse("application/json", "UTF-8", status, reason, headers,
        new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
  }
}
