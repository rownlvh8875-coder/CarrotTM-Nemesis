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
import java.util.HashMap;
import java.util.Map;

/** Serves just packaged renderer assets and the replay under a distinct HTTPS origin. */
final class ProjectionAssets extends WebViewClient {
  private static final String AUTHORITY = "car-projection.local";
  private static final String ENTRY = "https://" + AUTHORITY + "/index.html?projection=1";
  private static final String POLICY = "default-src 'none'; script-src 'self'; "
      + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; "
      + "connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; "
      + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  private final Context context;
  private final ProjectionRenderer renderer;

  ProjectionAssets(Context context, ProjectionRenderer renderer) {
    this.context = context.getApplicationContext();
    this.renderer = renderer;
  }

  static String entry(boolean dark) {
    return ENTRY + (dark ? "&dark=1" : "&dark=0");
  }

  @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
    return true;
  }

  @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
    Uri uri = request.getUrl();
    String path = uri.getPath();
    if (!"https".equals(uri.getScheme()) || !AUTHORITY.equals(uri.getEncodedAuthority())
        || !"GET".equals(request.getMethod()) || path == null || !path.equals(uri.getEncodedPath())
        || path.contains("..") || path.indexOf('\\') >= 0
        || (request.isForMainFrame() && !"/index.html".equals(path))) return blocked();
    String mime = mimeType(path);
    if (mime == null) return blocked();
    try {
      InputStream body = context.getAssets().open("www" + path);
      Map<String, String> headers = new HashMap<>();
      headers.put("Cache-Control", "no-cache");
      headers.put("Content-Security-Policy", POLICY);
      headers.put("X-Content-Type-Options", "nosniff");
      String encoding = mime.startsWith("text/") || mime.contains("json") || mime.contains("svg")
          ? "UTF-8" : null;
      return new WebResourceResponse(mime, encoding, 200, "OK", headers, body);
    } catch (IOException missing) {
      return blocked();
    }
  }

  private static String mimeType(String path) {
    if ("/index.html".equals(path)) return "text/html";
    if ("/demo/map-demo.ndjson".equals(path)) return "application/x-ndjson";
    if ("/demo/map-demo.geojson".equals(path)) return "application/geo+json";
    if ("/hdlanes/manifest.json".equals(path)) return "application/json";
    if (path.startsWith("/hdlanes/") && path.endsWith(".hlt")) return "application/octet-stream";
    if (path.startsWith("/assets/")) {
      if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
      if (path.endsWith(".css")) return "text/css";
      if (path.endsWith(".woff2")) return "font/woff2";
    }
    if (path.startsWith("/models/") && path.endsWith(".glb")) return "model/gltf-binary";
    if ("/icon.svg".equals(path)) return "image/svg+xml";
    if ("/icon-180.png".equals(path) || "/icon-512.png".equals(path)) return "image/png";
    if ("/manifest.webmanifest".equals(path)) return "application/manifest+json";
    return null;
  }

  private static WebResourceResponse blocked() {
    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
        java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
  }

  @Override public void onPageFinished(WebView view, String url) {
    renderer.pageFinished(view);
  }

  @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
    renderer.processGone(view);
    return true;
  }
}
