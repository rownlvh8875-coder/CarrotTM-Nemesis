package kr.carrot.tmwidget;

import android.content.Context;
import android.content.ContextWrapper;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import okhttp3.*;

public final class DrivingCacheTest {
    private static final double LAT = 37.57, LON = 126.98;
    private static final long KEY = SceneryWindow.key(LAT, LON);

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static void await(BooleanSupplier ready, String message) throws Exception {
        long limit = System.nanoTime() + TimeUnit.SECONDS.toNanos(4);
        while (!ready.getAsBoolean() && System.nanoTime() < limit) Thread.sleep(5);
        check(ready.getAsBoolean(), message);
    }

    private static SceneryStore.Entry entry(long key, long saved, Scenery.Feature[] features) {
        MapTileIO.Box b = SceneryWindow.box(key);
        return new SceneryStore.Entry(saved, new MapTileIO.Tile(
                new Scenery.Area(b.south, b.west, b.north, b.east, features), MapIOTest.STAMP));
    }

    private static void retention(File root) throws Exception {
        DrivingTileCache cache = new DrivingTileCache(root);
        long now = System.currentTimeMillis();
        for (int i = 0; i < DrivingTileCache.MAX_TILES; i++) cache.save(KEY + i, entry(KEY + i, now, null));
        // Give the first two entries distinct access dates without depending on filesystem precision.
        check(cache.read(KEY, 1000).tile.area.features.length == 0, "empty tile survives a disk read");
        cache.read(KEY + 1, 2000);
        cache.read(KEY, now);
        long next = KEY + DrivingTileCache.MAX_TILES;
        cache.save(next, entry(next, now, null));
        check(cache.usage().tiles == DrivingTileCache.MAX_TILES && cache.read(KEY + 1, now) == null
                && cache.read(KEY, now) != null, "count cap evicts least recently accessed tile");
        File dir = new File(root, "driving-scenery-v1");
        File tile = new File(dir, KEY + ".tile");
        File pending = new File(dir, "pending.tmp");
        Files.write(pending.toPath(), new byte[]{1});
        check(new DrivingTileCache(root).read(KEY, now).saved == now, "interrupted write preserves previous committed tile");
        Files.copy(tile.toPath(), new File(dir, (KEY + 1) + ".tile").toPath());
        check(cache.read(KEY + 1, now) == null, "mismatched key rejected in isolation");
        Files.write(tile.toPath(), new byte[]{0, 0, 1});
        check(cache.read(KEY, now) == null && cache.read(KEY + 2, now) != null, "truncated tile is an isolated miss");

        cache.clear();
        check(!pending.exists() && cache.usage().bytes == 0, "clear removes interrupted staging file");
        // Use dense but valid KitKat geometry to reach the byte bound before the count bound.
        double[] lat = new double[8000], lon = new double[8000];
        for (int p = 0; p < lat.length; p++) { lat[p] = LAT + .0000001 * p; lon[p] = LON; }
        Scenery.Feature road = new Scenery.Feature(Scenery.TUNNEL, lat, lon, 0);
        Scenery.Feature[] dense = {road, road, road};
        for (int i = 0; i < 68; i++) {
            DrivingTileCache.Usage size = cache.save(KEY + i, entry(KEY + i, now, dense));
            check(size.bytes <= DrivingTileCache.MAX_BYTES, "byte quota after every commit");
        }
        check(cache.usage().tiles < 68 && cache.read(KEY + 67, now).tile.area.features.length == 3,
                "dense maps fit the byte quota and latest survives");
    }

    private static NavInfo fix(double lat, double lon) {
        NavInfo.Builder builder = new NavInfo.Builder();
        builder.position = true; builder.latitude = lat; builder.longitude = lon;
        return builder.build();
    }

    private static final class Source implements DrivingScenery.TileRequests, DrivingScenery.Clock {
        long elapsed = 2000;
        volatile int calls;
        volatile boolean offline;
        volatile String json = MapIOTest.doc(MapIOTest.TREE);
        volatile CountDownLatch release;
        volatile Thread worker;
        private final OkHttpClient server = new OkHttpClient.Builder().addInterceptor(chain -> {
            if (offline) throw new IOException("offline");
            return new Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                    .body(ResponseBody.create(MediaType.parse("application/json"), json)).build();
        }).build();
        public long elapsedRealtime() { return elapsed; }
        public Call open(Context app, long key, MapTileIO.Box bounds) throws IOException {
            worker = Thread.currentThread();
            calls++;
            CountDownLatch wait = release;
            if (wait != null) {
                try { if (!wait.await(4, TimeUnit.SECONDS)) throw new IOException("timed out"); }
                catch (InterruptedException interrupted) { throw new IOException(interrupted); }
            }
            return server.newCall(new Request.Builder().url("http://localhost/tile/" + key).build());
        }
        DrivingScenery start() { return new DrivingScenery(this, this); }
    }

    private static Context appFiles(File root) {
        Thread caller = Thread.currentThread();
        return new ContextWrapper(null) {
            @Override public Context getApplicationContext() { return this; }
            @Override public File getFilesDir() {
                check(Thread.currentThread() != caller, "filesystem accessed from display thread");
                return root;
            }
        };
    }

    private static void trips(File root) throws Exception {
        Context app = appFiles(root);
        SceneryStore.due(new File(root, "scenery-v1.bin"), 0); // manual catalogue ready
        Source source = new Source();
        NavInfo here = fix(LAT, LON);
        DrivingScenery first = source.start();
        first.update(app, here, 0, source.elapsed);
        await(() -> first.cacheSummary().contains("1곳"), "first trip downloaded and persisted");
        check(first.areaAt(LAT, LON).features.length == 1 && source.calls == 1, "real response parsed for renderer");

        DrivingScenery restarted = source.start();
        source.offline = true;
        restarted.update(app, here, 0, source.elapsed);
        await(() -> restarted.areaAt(LAT, LON) != null, "restart restores cached area offline");
        check(source.calls == 1 && restarted.areaAt(LAT, LON).features.length == 1, "repeat trip opens no request");
        restarted.inspectCache(app);
        await(() -> restarted.cacheSummary().contains("1곳"), "settings re-entry scans persisted usage");

        DrivingTileCache cache = new DrivingTileCache(root);
        long now = System.currentTimeMillis(), old = now - DrivingTileCache.FRESH_MS;
        check(DrivingTileCache.fresh(old + 1, now) && !DrivingTileCache.fresh(old, now)
                && !DrivingTileCache.fresh(now + 1, now), "exact freshness boundary and clock rollback");
        SceneryStore.Entry hit = cache.read(KEY, now);
        cache.save(KEY, new SceneryStore.Entry(old, hit.tile));
        DrivingScenery stale = source.start();
        stale.update(app, here, 0, source.elapsed);
        await(() -> stale.status().contains("재시도"), "stale refresh fails offline");
        check(stale.areaAt(LAT, LON).features.length == 1 && cache.read(KEY, now).saved == old,
                "offline stale tile remains visible and eligible to refresh");
        long neighbour = KEY + 3;
        cache.save(neighbour, entry(neighbour, now, null));
        MapTileIO.Box b = SceneryWindow.box(neighbour);
        NavInfo nearby = fix((b.south + b.north) / 2, (b.west + b.east) / 2);
        source.elapsed += 1200;
        stale.update(app, nearby, 0, source.elapsed);
        await(() -> stale.areaAt(nearby.latitude, nearby.longitude) != null, "cache loads during network cooldown");
        check(source.calls == 2, "cooldown does not transmit");

        source.offline = false;
        source.elapsed += 16000;
        source.json = MapIOTest.doc("");
        stale.update(app, here, 0, source.elapsed);
        await(() -> stale.areaAt(LAT, LON).features.length == 0 && stale.cacheSummary().contains("2곳"),
                "backoff expiry refreshes previously stale area even while it remains in RAM");
        check(source.calls == 3 && cache.read(KEY, now).saved > old, "successful empty refresh persisted");
        DrivingScenery emptyTrip = source.start();
        emptyTrip.update(app, here, 0, source.elapsed);
        await(() -> emptyTrip.areaAt(LAT, LON) != null, "empty tile restored on restart");
        check(source.calls == 3, "empty area triggers no repeat request");

        // Preserve the independent manual catalogue and cancel a pending automatic request.
        File manual = new File(root, "scenery-v1.bin");
        SceneryStore.save(manual, hit.tile, now);
        DrivingScenery clearing = source.start();
        String idle = clearing.status();
        clearing.update(app, here, 0, source.elapsed);
        check(clearing.status().equals(idle) && source.calls == 3, "manual coverage takes priority");
        NavInfo elsewhere = fix(LAT + .04, LON);
        source.elapsed += 2000;
        source.release = new CountDownLatch(1);
        clearing.update(app, elsewhere, 0, source.elapsed);
        await(() -> source.calls == 4, "fetch in flight");
        clearing.clearDisk(app);
        await(() -> !clearing.clearingDisk(), "cache cleared during fetch");
        source.release.countDown();
        source.worker.join(4000);
        check(!source.worker.isAlive() && cache.usage().tiles == 0 && clearing.areaAt(elsewhere.latitude, LON) == null,
                "worker from previous generation cannot resurrect cleared tiles");
        check(SceneryStore.read(manual).covers(LAT, LON), "clearing automatic tiles preserves manual map");
    }

    private static void cachedRoadDuringFetch(File root) throws Exception {
        Context app = appFiles(root);
        SceneryStore.due(new File(root, "scenery-v1.bin"), 0);
        long next = KEY + 1;
        MapTileIO.Box bounds = SceneryWindow.box(next);
        NavInfo road = fix((bounds.south + bounds.north) / 2, (bounds.east + bounds.west) / 2);
        Scenery.Feature tree = new Scenery.Feature(Scenery.TREE,
                new double[]{road.latitude}, new double[]{road.longitude}, 6);
        DrivingTileCache cache = new DrivingTileCache(root);
        cache.save(next, entry(next, System.currentTimeMillis(), new Scenery.Feature[]{tree}));

        Source source = new Source();
        source.release = new CountDownLatch(1);
        DrivingScenery driving = source.start();
        driving.update(app, fix(LAT, LON), 0, source.elapsed);
        await(() -> source.calls == 1, "network request started on the uncached road");
        try {
            source.elapsed += 2000;
            driving.update(app, road, 0, source.elapsed);
            await(() -> driving.areaAt(road.latitude, road.longitude) != null,
                    "next cached road appears while the previous network request is pending");
            check(driving.areaAt(road.latitude, road.longitude).features.length == 1 && source.calls == 1,
                    "cached geometry renders with a single network request");
        } finally {
            source.release.countDown();
            source.worker.join(4000);
        }
    }

    private static void commute(File root) throws Exception {
        Context app = appFiles(root);
        Source source = new Source();
        source.json = MapIOTest.doc("");
        // At this latitude 130 neighbouring grid cells span roughly 60 km.
        final int cells = 130;
        for (int trip = 0; trip < 2; trip++) {
            DrivingScenery driving = source.start();
            source.offline = trip == 1;
            for (int i = 0; i < cells; i++) {
                int col = trip == 0 ? i : cells - 1 - i;
                MapTileIO.Box b = SceneryWindow.box(SceneryWindow.key(36.7, LON) + col);
                NavInfo fix = fix((b.south + b.north) / 2, (b.west + b.east) / 2);
                source.elapsed += 7000;
                await(() -> {
                    driving.update(app, fix, 0, source.elapsed);
                    return driving.areaAt(fix.latitude, fix.longitude) != null;
                }, "commute tile " + col + " on trip " + trip);
            }
            if (trip == 0) await(() -> driving.cacheSummary().contains(cells + "곳"), "first commute saved");
            check(source.calls == cells, "second drive after restart must need zero network calls");
        }
    }

    public static void main(String[] args) throws Exception {
        File root = new File(args[0]);
        File quota = new File(root, "quota"), route = new File(root, "route");
        check(quota.mkdir() && route.mkdir(), "create test directories");
        retention(quota);
        File crossing = new File(root, "crossing");
        check(crossing.mkdir(), "create crossing cache");
        cachedRoadDuringFetch(crossing);
        trips(route);
        File commute = new File(root, "commute");
        check(commute.mkdir(), "create commute cache");
        commute(commute);
        System.out.println("PASS automatic scenery cold trips, empty/stale/offline, foreground worker, clear, LRU and disk limits");
    }
}
