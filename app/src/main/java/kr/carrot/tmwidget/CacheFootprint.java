package kr.carrot.tmwidget;

import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;
import java.io.File;
import java.io.IOException;
import java.util.IdentityHashMap;
import java.util.WeakHashMap;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** One worker sample of app-owned cache payloads. Excludes VM headers, native Paths and GPU copies. */
final class CacheFootprint {
    final long mapDiskBytes, mapGeometryBytes, sceneryBufferBytes, vehicleBitmapBytes, vehicleBufferBytes;

    interface Renderer { void measure(RenderBuffers out); }
    private static final WeakHashMap<Renderer, Boolean> renderers = new WeakHashMap<Renderer, Boolean>();

    static synchronized void register(Renderer renderer) { renderers.put(renderer, true); }

    private CacheFootprint(long disk, long geometry, RenderBuffers render) {
        mapDiskBytes = disk;
        mapGeometryBytes = geometry;
        sceneryBufferBytes = render == null ? -1 : render.scenery.bytes;
        vehicleBitmapBytes = render == null ? -1 : render.bitmaps.bytes;
        vehicleBufferBytes = render == null ? -1 : render.vehicle.bytes;
    }

    /** Once per minute on the recorder worker. Reads filesystem metadata without warming or loading tiles. */
    static CacheFootprint snapshot(File filesDir) {
        DrivingScenery driving = DrivingScenery.shared;
        Payload maps = new Payload();
        SceneryStore.measureGeometry(maps);
        driving.measureGeometry(maps);
        long disk = -1;
        try {
            if (filesDir != null && filesDir.isDirectory() && filesDir.canRead() && filesDir.canExecute()) {
                disk = SceneryStore.diskBytes(filesDir) + driving.diskBytes(filesDir);
            }
        } catch (IOException | SecurityException unavailable) { /* Preserve the RAM measurements. */ }
        return new CacheFootprint(disk, maps.bytes, rendererBuffers());
    }

    /** A renderer may be retired by configuration changes. Diagnostics never owns the View or its resources. */
    private static synchronized RenderBuffers measureRenderers() {
        RenderBuffers out = new RenderBuffers();
        for (Renderer renderer : renderers.keySet()) renderer.measure(out);
        return out;
    }

    private static RenderBuffers rendererBuffers() {
        synchronized (CacheFootprint.class) {
            if (renderers.isEmpty()) return new RenderBuffers();
        }
        Looper ui = Looper.getMainLooper();
        if (ui == null) return null;
        if (ui == Looper.myLooper()) return measureRenderers();
        Handler handler = new Handler(ui);
        FutureTask<RenderBuffers> read = new FutureTask<RenderBuffers>(new Callable<RenderBuffers>() {
            @Override public RenderBuffers call() { return measureRenderers(); }
        });
        if (!handler.post(read)) return null;
        try {
            return read.get(250, TimeUnit.MILLISECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (ExecutionException | TimeoutException unavailable) {
            // A stalled UI must not stall the recorder or appear to have an empty cache.
        } finally {
            handler.removeCallbacks(read);
            read.cancel(false);
        }
        return null;
    }

    /** Counts backing allocations by identity. The returned snapshot retains only byte totals. */
    static final class Payload {
        private final IdentityHashMap<Object, Boolean> seen = new IdentityHashMap<Object, Boolean>();
        long bytes;
        void add(Object allocation, long length) {
            if (allocation != null && length > 0 && seen.put(allocation, true) == null) bytes += length;
        }
        void add(float[] a) { if (a != null) add(a, 4L * a.length); }
        void add(double[] a) { if (a != null) add(a, 8L * a.length); }
        void add(int[] a) { if (a != null) add(a, 4L * a.length); }
        void add(long[] a) { if (a != null) add(a, 8L * a.length); }
    }

    static final class RenderBuffers {
        final Payload bitmaps = new Payload(), vehicle = new Payload(), scenery = new Payload();
        void bitmap(Bitmap tile) {
            if (tile != null) bitmaps.add(tile, tile.getAllocationByteCount());
        }
        void item(Scenery.Item item) {
            scenery.add(item.x);
            scenery.add(item.y);
        }
    }
}
