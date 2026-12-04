package com.carrotvision3d.app;

import static org.junit.Assert.*;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.util.Collections;
import java.util.Map;
import androidx.car.app.CarAppService;
import androidx.car.app.Screen;
import androidx.car.app.ScreenManager;
import androidx.car.app.Session;
import androidx.car.app.SessionInfo;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.car.app.testing.ScreenController;
import androidx.car.app.testing.SessionController;
import androidx.car.app.testing.TestAppManager;
import androidx.car.app.testing.TestCarContext;
import androidx.car.app.testing.navigation.TestNavigationManager;
import androidx.lifecycle.Lifecycle;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 29)
public class ProjectionServiceTest {
    @Test public void hostCanDiscoverNavigationServiceAndBothRequiredPermissions() {
        Context app = RuntimeEnvironment.getApplication();
        Intent intent = new Intent(CarAppService.SERVICE_INTERFACE)
                .addCategory(CarAppService.CATEGORY_NAVIGATION_APP).setPackage(app.getPackageName());
        ResolveInfo match = app.getPackageManager().resolveService(intent, 0);
        assertNotNull(match);
        assertEquals(ProjectionService.class.getName(), match.serviceInfo.name);
        assertTrue(match.serviceInfo.exported);
        for (String permission : new String[]{"androidx.car.app.NAVIGATION_TEMPLATES",
                "androidx.car.app.ACCESS_SURFACE"}) {
            assertEquals(PackageManager.PERMISSION_GRANTED,
                    app.getPackageManager().checkPermission(permission, app.getPackageName()));
        }
    }

    private static WebResourceRequest request(String url, boolean mainFrame) {
        return new WebResourceRequest() {
            public Uri getUrl() { return Uri.parse(url); }
            public boolean isForMainFrame() { return mainFrame; }
            public boolean isRedirect() { return false; }
            public boolean hasGesture() { return false; }
            public String getMethod() { return "GET"; }
            public Map<String, String> getRequestHeaders() { return Collections.emptyMap(); }
        };
    }

    @Test public void projectionLoadsPackagedModulesAndReplayOnlyFromItsPrivateOrigin() throws Exception {
        ProjectionAssets client = new ProjectionAssets(RuntimeEnvironment.getApplication(), null);
        String local = "https://car-projection.local";
        WebResourceResponse index = client.shouldInterceptRequest(null, request(ProjectionAssets.entry(true), true));
        assertEquals(200, index.getStatusCode());
        assertTrue(index.getResponseHeaders().get("Content-Security-Policy").contains("connect-src 'self'"));
        index.getData().close();
        for (String path : new String[]{"/assets/drive-app.js", "/assets/hd-lanes/overlay.mjs",
                "/demo/map-demo.ndjson", "/demo/map-demo.geojson"}) {
            WebResourceResponse asset = client.shouldInterceptRequest(null, request(local + path, false));
            assertEquals(path, 200, asset.getStatusCode());
            if (path.endsWith("js")) assertEquals("text/javascript", asset.getMimeType());
            asset.getData().close();
        }
        for (String url : new String[]{"https://example.org/assets/drive-app.js",
                local + "/assets/%2e%2e/index.html", "file:///android_asset/www/index.html"}) {
            assertEquals(404, client.shouldInterceptRequest(null, request(url, false)).getStatusCode());
        }
        assertEquals(404, client.shouldInterceptRequest(null,
                request(local + "/assets/drive-app.js", true)).getStatusCode());
    }

    @Test public void previewSessionOwnsOneSurfaceCallbackAndDoesNotStartNavigation() {
        ProjectionService service = Robolectric.buildService(ProjectionService.class).create().get();
        TestCarContext car = TestCarContext.createCarContext(service);
        Session session = service.onCreateSession(SessionInfo.DEFAULT_SESSION_INFO);
        SessionController controller = new SessionController(session, car, new Intent());
        controller.moveToState(Lifecycle.State.RESUMED);
        Shadows.shadowOf(Looper.getMainLooper()).idle();

        Screen screen = car.getCarService(ScreenManager.class).getTop();
        ScreenController foreground = new ScreenController(screen);
        foreground.moveToState(Lifecycle.State.RESUMED);
        assertTrue(screen.onGetTemplate() instanceof NavigationTemplate);
        assertNotNull(((NavigationTemplate) screen.onGetTemplate()).getActionStrip());
        TestAppManager surfaces = car.getCarService(TestAppManager.class);
        SurfaceCallback callback = surfaces.getSurfaceCallback();
        assertNotNull(callback);
        // Hosts may report insets or revoke a surface before a usable buffer arrives.
        callback.onVisibleAreaChanged(new Rect());
        callback.onStableAreaChanged(new Rect(120, 0, 800, 430));
        SurfaceContainer absent = new SurfaceContainer(null, 0, 0, 0);
        callback.onSurfaceAvailable(absent);
        callback.onSurfaceDestroyed(absent);
        Configuration dark = new Configuration(car.getResources().getConfiguration());
        dark.uiMode = (dark.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | Configuration.UI_MODE_NIGHT_YES;
        session.onCarConfigurationChanged(dark);
        assertEquals(0, car.getCarService(TestNavigationManager.class).getNavigationStartedCount());
        assertTrue(car.getCarService(TestNavigationManager.class).getTripsSent().isEmpty());

        foreground.moveToState(Lifecycle.State.DESTROYED);
        controller.moveToState(Lifecycle.State.DESTROYED);
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        assertNull(surfaces.getSurfaceCallback());
    }
}
