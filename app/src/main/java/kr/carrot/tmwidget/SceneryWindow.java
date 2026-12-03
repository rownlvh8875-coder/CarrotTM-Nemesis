package kr.carrot.tmwidget;

/** Small rolling index in RAM. Tile margins also cover scenery visible across the next boundary. */
final class SceneryWindow {
    static final long NONE = -1;
    private static final double METRES = 111320.0;
    private final long[] keys = new long[3];
    private final Scenery.Area[] areas = new Scenery.Area[keys.length];
    private int size;

    static long key(double lat, double lon) {
        return kr.carrot.maplink.MapGrid.key(lat, lon);
    }

    static MapTileIO.Box box(long key) {
        double[] b = kr.carrot.maplink.MapGrid.bounds(key);
        return new MapTileIO.Box(b[0], b[1], b[2], b[3]);
    }

    long needed(double lat, double lon, float heading, int speedKph, SceneryStore.Status offline) {
        long here = key(lat, lon);
        if (here == NONE) return NONE;
        for (int i = 1; i < size; i++) {
            if (keys[i] == here) { put(here, areas[i]); break; }
        }
        if (!has(here) && (offline == null || !offline.covers(lat, lon))) return here;
        if (!(heading >= 0 && heading <= 360) || (speedKph >= 0 && speedKph < 4)) return NONE;
        double bearing = Math.toRadians(heading);
        double ahead = Math.min(400, Math.max(220, speedKph / 3.6 * 18));
        double north = lat + ahead * Math.cos(bearing) / METRES;
        double east = lon + ahead * Math.sin(bearing) / (METRES * Math.cos(Math.toRadians(lat)));
        long next = key(north, east);
        return !has(next) && (offline == null || !offline.covers(north, east)) ? next : NONE;
    }

    boolean has(long key) {
        for (int i = 0; i < size; i++) if (keys[i] == key) return true;
        return false;
    }

    Scenery.Area areaAt(double lat, double lon) {
        long here = key(lat, lon);
        for (int i = 0; i < size; i++) if (keys[i] == here) return areas[i];
        for (int i = 0; i < size; i++) if (areas[i].contains(lat, lon)) return areas[i];
        return null;
    }

    void put(long key, Scenery.Area area) {
        int pos = 0;
        while (pos < size && keys[pos] != key) pos++;
        if (pos == size && size < keys.length) size++;
        pos = Math.min(pos, keys.length - 1);
        System.arraycopy(keys, 0, keys, 1, pos);
        System.arraycopy(areas, 0, areas, 1, pos);
        keys[0] = key;
        areas[0] = area;
    }

    int size() { return size; }

    void clear() {
        java.util.Arrays.fill(areas, null);
        size = 0;
    }
}
