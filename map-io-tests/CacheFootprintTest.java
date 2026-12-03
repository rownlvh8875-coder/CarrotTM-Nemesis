package kr.carrot.tmwidget;

import java.io.File;
import java.io.FileOutputStream;

/** Measurements use retained coordinates and committed file lengths, including after memory pressure. */
public final class CacheFootprintTest {
    private static void check(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }

    public static void main(String[] args) throws Exception {
        File root = new File(args[0], "footprint");
        check(root.mkdir(), "create isolated store");
        CacheFootprint empty = CacheFootprint.snapshot(root);
        check(empty.mapDiskBytes == 0 && empty.mapGeometryBytes == 0 && empty.sceneryBufferBytes == 0
                && empty.vehicleBitmapBytes == 0 && empty.vehicleBufferBytes == 0, "empty process caches");

        long key = SceneryWindow.key(37.57, 126.98);
        MapTileIO.Box b = SceneryWindow.box(key);
        Scenery.Feature tree = new Scenery.Feature(Scenery.TREE, new double[]{37.57}, new double[]{126.98}, 4);
        Scenery.Feature tunnel = new Scenery.Feature(Scenery.TUNNEL, new double[]{37.57, 37.571},
                new double[]{126.98, 126.98}, 0);
        MapTileIO.Tile tile = new MapTileIO.Tile(new Scenery.Area(b.south, b.west, b.north, b.east,
                new Scenery.Feature[]{tree, tunnel}), "");
        File manual = new File(root, "scenery-v1.bin");
        SceneryStore.save(manual, tile, 1);
        DrivingTileCache auto = new DrivingTileCache(root);
        auto.save(key, new SceneryStore.Entry(1, tile));
        File folder = new File(root, "driving-scenery-v1");
        try (FileOutputStream out = new FileOutputStream(new File(folder, "pending.tmp"))) { out.write(new byte[100]); }
        long committed = manual.length() + new File(folder, key + ".tile").length();
        CacheFootprint full = CacheFootprint.snapshot(root);
        check(full.mapDiskBytes == committed && committed > 0, "only committed map files on disk");
        check(full.mapGeometryBytes == 88, "tree (24) and tunnel (64) retained by manual catalogue");

        SceneryWindow window = new SceneryWindow();
        window.put(key, new SceneryStore.Entry(1, tile));
        CacheFootprint.Payload both = new CacheFootprint.Payload();
        SceneryStore.measureGeometry(both);
        window.measureGeometry(both);
        check(both.bytes == 88, "same in-memory area in both indexes is counted once");
        MapTileIO.Tile bare = new MapTileIO.Tile(new Scenery.Area(b.south, b.west, b.north, b.east, null), "");
        for (int i = 1; i <= 3; i++) window.put(key + i, new SceneryStore.Entry(1, bare));
        CacheFootprint.Payload evicted = new CacheFootprint.Payload();
        window.measureGeometry(evicted);
        check(evicted.bytes == 0, "evicted active tile is no longer retained");

        SceneryStore.trimCache();
        long deadline = System.nanoTime() + 3000000000L;
        while (CacheFootprint.snapshot(root).mapGeometryBytes != 0 && System.nanoTime() < deadline) Thread.sleep(5);
        CacheFootprint trimmed = CacheFootprint.snapshot(root);
        check(trimmed.mapGeometryBytes == 0 && trimmed.mapDiskBytes == committed, "trim does not reload from disk");
        auto.clear();
        check(CacheFootprint.snapshot(root).mapDiskBytes == manual.length(), "clear preserves manual map");
        check(CacheFootprint.snapshot(manual).mapDiskBytes == -1, "invalid storage is unavailable");
        System.out.println("PASS committed map file lengths, geometry payload, trim and unavailable storage");
    }
}
