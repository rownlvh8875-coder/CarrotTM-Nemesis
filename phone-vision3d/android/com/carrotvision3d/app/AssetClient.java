package com.carrotvision3d.app;

import android.content.Context;
import android.net.Uri;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Keeps executable content and native endpoints on the installed app's origin. */
final class AssetClient extends WebViewClient {
  static final String HOST = "appassets.androidplatform.net";
  static final String START_URL = "http://" + HOST + "/index.html";
  private static final String POLICY = "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; frame-src 'none'; "
      + "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  private final Context context;
  private final MainActivity activity;

  AssetClient(MainActivity activity) {
    this.activity = activity;
    this.context = activity.getApplicationContext();
  }

  @Override
  public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
    activity.rendererGone(view);
    return true;
  }

  private static boolean isAppOrigin(Uri url) {
    return "http".equals(url.getScheme()) && HOST.equals(url.getEncodedAuthority());
  }

  static boolean isEntryPage(Uri url) {
    String path = url.getEncodedPath();
    return isAppOrigin(url) && ("/index.html".equals(path) || "/".equals(path) || "".equals(path));
  }

  @Override
  public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
    return !request.isForMainFrame() || !isEntryPage(request.getUrl());
  }

  @Override
  public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
    Uri url = request.getUrl();
    if (request.isForMainFrame() && !isEntryPage(url)) return notFound();
    if (!isAppOrigin(url)) return null; // Ordinary network data, e.g. weather.
    if (!"GET".equals(request.getMethod())) return notFound();
    WebResourceResponse response = ThermalGateway.serve(context, request);
    if (response != null) return response;
    response = MapGateway.serve(url);
    if (response != null) return response;

    String path = url.getPath();
    if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
    if (path.contains("..") || path.indexOf('\\') >= 0 || path.indexOf(0) >= 0) return notFound();
    try {
      InputStream data = context.getAssets().open("www" + path);
      String mime = mimeOf(path);
      Map<String, String> headers = new HashMap<>();
      headers.put("Cache-Control", "no-cache");
      headers.put("Content-Security-Policy", POLICY);
      headers.put("X-Content-Type-Options", "nosniff");
      String encoding = mime.startsWith("text/") || mime.contains("json") || mime.contains("svg")
          ? "UTF-8" : null;
      return new WebResourceResponse(mime, encoding, 200, "OK", headers, data);
    } catch (IOException missing) {
      return notFound();
    }
  }

  private static WebResourceResponse notFound() {
    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
        Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
  }

  private static String mimeOf(String path) {
    String lower = path.toLowerCase(Locale.ROOT);
    if (lower.endsWith(".html")) return "text/html";
    if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
    if (lower.endsWith(".css")) return "text/css";
    if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
    if (lower.endsWith(".geojson")) return "application/geo+json";
    if (lower.endsWith(".ndjson") || lower.endsWith(".jsonl")) return "application/x-ndjson";
    if (lower.endsWith(".svg")) return "image/svg+xml";
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".woff2")) return "font/woff2";
    if (lower.endsWith(".glb")) return "model/gltf-binary";
    if (lower.endsWith(".wasm")) return "application/wasm";
    return "application/octet-stream";
  }
}
