package kr.carrot.tmwidget;

public final class DrivingSceneryTest {
    private static void check(boolean passed, String message) {
        if (!passed) throw new AssertionError(message);
    }

    public static void main(String[] args) throws Exception {
        SceneryWindow window = new SceneryWindow();
        double lat = 37.5 + 0.1 / 240, lon = 127 + 0.8 / 192;
        long here = SceneryWindow.key(lat, lon);
        long east = SceneryWindow.key(lat, lon + 1.0 / 192);
        check(window.needed(lat, lon, Float.NaN, 0, null, 0, true) == here, "fetch here without a heading");
        window.put(here, empty(here));
        check(window.needed(lat, lon, Float.NaN, 0, null, 0, true) == SceneryWindow.NONE, "no repeat on empty tile");
        check(window.needed(lat, lon, 90, 60, null, 0, true) == east, "fetch before crossing east boundary");
        check(window.needed(lat, lon, 90, 0, null, 0, true) == SceneryWindow.NONE, "stationary heading doesn't trigger lookahead");
        check(window.areaAt(lat, lon + 0.22 / 192) != null, "overlap while neighbour is in flight");
        SceneryStore.Entry next = empty(east);
        window.put(east, next);
        check(window.areaAt(lat, lon + 0.22 / 192) == next.tile.area, "use new tile inside its own cell");
        long west = SceneryWindow.key(lat, lon - 1.0 / 192);
        window.put(west, empty(west));
        window.needed(lat, lon, 90, 60, null, 0, true);
        long north = SceneryWindow.key(lat + 1.0 / 240, lon);
        window.put(north, empty(north));
        check(window.entry(here) != null, "turning back keeps occupied tile during speculative fetch");
        long previous = here;
        for (int i = 2; i <= 7; i++) {
            long id = SceneryWindow.key(lat, lon + i / 192.0);
            window.put(id, empty(id));
            check(window.size() <= 3, "bounded rolling window");
            previous = id;
        }
        check(window.areaAt(lat, lon) == null && window.entry(previous) != null, "old areas are evicted");
        window.clear();
        check(window.size() == 0, "release transient data");
        System.out.println("PASS driving map prefetch, overlap, stationary, empty and eviction");
    }

    private static SceneryStore.Entry empty(long key) {
        MapTileIO.Box box = SceneryWindow.box(key);
        return new SceneryStore.Entry(0, new MapTileIO.Tile(new Scenery.Area(box.south, box.west, box.north, box.east, null), ""));
    }
}
