package kr.carrot.tmwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Looper;
import java.io.File;

/** Runs against KitKat's Bitmap allocator and the two ordinary OrbitRenderer instances. */
public final class RenderCacheAndroidTest {
    private static void check(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }

    public static void main(String[] args) throws Exception {
        if (Looper.getMainLooper() == null) Looper.prepareMainLooper();
        final File root = new File(args[0]);
        OrbitRenderer full = new OrbitRenderer(), preview = new OrbitRenderer();
        Canvas output = new Canvas(Bitmap.createBitmap(320, 240, Bitmap.Config.ARGB_8888));
        RoadFrame frame = new RoadFrame();
        float[] x = {18f}, y = {2f};
        frame.scenery = new Scenery(new Scenery.Item[]{
                new Scenery.Item(new Object(), Scenery.TREE, x, y, 6)
        }, false);
        full.draw(output, 320, 240, frame, 0, 22, 1, null);
        final CacheFootprint one = CacheFootprint.snapshot(root);
        check(one.vehicleBitmapBytes > 0 && one.vehicleBufferBytes > 2 * one.vehicleBitmapBytes,
                "bitmap, pixel/depth arrays and six vertex projections");
        check(one.sceneryBufferBytes > 8, "renderer commands and projected geometry");
        full.draw(output, 320, 240, frame, 0, 22, 1, null);
        CacheFootprint reused = CacheFootprint.snapshot(root);
        check(reused.vehicleBitmapBytes == one.vehicleBitmapBytes && reused.vehicleBufferBytes == one.vehicleBufferBytes,
                "unchanged pose reuses tile");
        preview.draw(output, 320, 240, frame, 0, 22, 1, null);
        CacheFootprint two = CacheFootprint.snapshot(root);
        check(two.vehicleBitmapBytes == 2 * one.vehicleBitmapBytes && two.vehicleBufferBytes == 2 * one.vehicleBufferBytes,
                "both views retain separate raster allocations");
        check(two.sceneryBufferBytes == 2 * one.sceneryBufferBytes - 8,
                "projected coordinate arrays shared by both views are counted once");
        frame.leadX = 12; frame.leadY = 0;
        frame.others = new float[]{17, 3};
        full.draw(output, 320, 240, frame, 0, 22, 1, null);
        check(CacheFootprint.snapshot(root).vehicleBitmapBytes > two.vehicleBitmapBytes, "lead and other vehicle tiles");
        full.trimCaches();
        CacheFootprint trimmed = CacheFootprint.snapshot(root);
        check(trimmed.vehicleBitmapBytes == one.vehicleBitmapBytes && trimmed.sceneryBufferBytes == one.sceneryBufferBytes,
                "only preview retains its tile and scenery after fullscreen trim");
        preview.trimCaches();
        CacheFootprint empty = CacheFootprint.snapshot(root);
        check(empty.vehicleBitmapBytes == 0 && empty.vehicleBufferBytes == 0 && empty.sceneryBufferBytes == 0,
                "both trims release raster and projected storage");
        frame.leadX = Float.NaN;
        frame.others = RadarTargets.NONE;
        preview.draw(output, 320, 240, frame, 0, 22, 1, null);
        final CacheFootprint[] stalled = new CacheFootprint[1];
        Thread waiting = new Thread(new Runnable() {
            @Override public void run() { stalled[0] = CacheFootprint.snapshot(root); }
        });
        waiting.start();
        waiting.join(5000);
        check(!waiting.isAlive() && stalled[0].vehicleBitmapBytes == -1 && stalled[0].mapDiskBytes == 0,
                "stalled UI leaves render sizes unavailable, disk sample survives");
        final OrbitRenderer keepViewAlive = preview;
        Thread worker = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    CacheFootprint measured = CacheFootprint.snapshot(root);
                    check(measured.vehicleBitmapBytes == one.vehicleBitmapBytes
                            && measured.sceneryBufferBytes == one.sceneryBufferBytes && keepViewAlive != null,
                            "worker dispatch returns actual live UI allocations");
                    System.out.println("PASS KitKat bitmap allocations, reused tile, shared geometry, two views, trim, worker sampling: "
                            + one.vehicleBitmapBytes + " bitmap / " + one.vehicleBufferBytes + " raster / "
                            + one.sceneryBufferBytes + " scenery bytes per single view");
                    System.exit(0);
                } catch (Throwable failure) {
                    failure.printStackTrace();
                    System.exit(1);
                }
            }
        });
        worker.start();
        Looper.loop();
    }
}
