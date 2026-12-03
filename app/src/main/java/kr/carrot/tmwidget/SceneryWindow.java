package kr.carrot.tmwidget;

/** Small rolling index in RAM. Tile margins also cover scenery visible across the next boundary. */
final class SceneryWindow {
    static final long NONE = -1;
    private static final double METRES = 111320.0;
    private final long[] keys = new long[3];
    private final SceneryStore.Entry[] entries = new SceneryStore.Entry[keys.length];
    private final long[] diskMisses = new long[3];
    private int size;

    static long key(double lat, double lon) {
        return kr.carrot.maplink.MapGrid.key(lat, lon);
    }

    static MapTileIO.Box box(long key) {
        double[] b = kr.carrot.maplink.MapGrid.bounds(key);
        return new MapTileIO.Box(b[0], b[1], b[2], b[3]);
    }

    long needed(double lat, double lon, float heading, int speedKph, SceneryStore.Status offline,
                long wallTime, boolean canRequest) {
        long here = key(lat, lon);
        if (here == NONE) return NONE;
        for (int i = 1; i < size; i++) {
            if (keys[i] == here) { put(here, entries[i]); break; }
        }
        if ((offline == null || !offline.covers(lat, lon)) && needsLoad(here, wallTime, canRequest)) return here;
        if (!(heading >= 0 && heading <= 360) || (speedKph >= 0 && speedKph < 4)) return NONE;
        double bearing = Math.toRadians(heading);
        double ahead = Math.min(400, Math.max(220, speedKph / 3.6 * 18));
        double north = lat + ahead * Math.cos(bearing) / METRES;
        double east = lon + ahead * Math.sin(bearing) / (METRES * Math.cos(Math.toRadians(lat)));
        long next = key(north, east);
        return next != NONE && (offline == null || !offline.covers(north, east)) && needsLoad(next, wallTime, canRequest) ? next : NONE;
    }

    private boolean needsLoad(long key, long wallTime, boolean canRequest) {
        SceneryStore.Entry entry = entry(key);
        if (entry != null) return canRequest && !DrivingTileCache.fresh(entry.saved, wallTime);
        if (!canRequest) {
            for (long miss : diskMisses) if (miss == key) return false;
        }
        return true;
    }

    void rememberMiss(long key) {
        System.arraycopy(diskMisses, 0, diskMisses, 1, diskMisses.length - 1);
        diskMisses[0] = key;
    }

    SceneryStore.Entry entry(long key) {
        for (int i = 0; i < size; i++) if (keys[i] == key) return entries[i];
        return null;
    }

    Scenery.Area areaAt(double lat, double lon) {
        long here = key(lat, lon);
        for (int i = 0; i < size; i++) if (keys[i] == here) return entries[i].tile.area;
        for (int i = 0; i < size; i++) if (entries[i].tile.area.contains(lat, lon)) return entries[i].tile.area;
        return null;
    }

    void put(long key, SceneryStore.Entry entry) {
        int pos = 0;
        while (pos < size && keys[pos] != key) pos++;
        if (pos == size && size < keys.length) size++;
        pos = Math.min(pos, keys.length - 1);
        System.arraycopy(keys, 0, keys, 1, pos);
        System.arraycopy(entries, 0, entries, 1, pos);
        keys[0] = key;
        entries[0] = entry;
    }

    void measureGeometry(CacheFootprint.Payload out) {
        for (int i = 0; i < size; i++) entries[i].measureGeometry(out);
    }

    int size() { return size; }

    void clear() {
        java.util.Arrays.fill(entries, null);
        java.util.Arrays.fill(diskMisses, NONE);
        size = 0;
    }
}
