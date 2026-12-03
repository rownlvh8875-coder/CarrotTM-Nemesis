package kr.carrot.tmwidget;

/** Keeps the last drawn geometry of only the map objects that left the current set. */
final class SceneryFades {
    static final int LIMIT = 36;
    final Scenery.Item[] items = new Scenery.Item[LIMIT];
    final long[] lostAt = new long[LIMIT];
    final float[] initialAlpha = new float[LIMIT];
    final boolean[] osm = new boolean[LIMIT];
    private Scenery previous = Scenery.EMPTY;
    int count;

    boolean update(Scenery current, long now) {
        boolean changed = previous != current;
        for (int i = count - 1; i >= 0; i--) {
            if (VisualFade.alpha(lostAt[i], now) == 0 || (changed && contains(current, items[i]))) {
                count--;
                items[i] = items[count];
                lostAt[i] = lostAt[count];
                initialAlpha[i] = initialAlpha[count];
                osm[i] = osm[count];
                items[count] = null;
                changed = true;
            }
        }
        if (previous != current) {
            for (Scenery.Item item : previous.items) {
                if (count == LIMIT) break;
                if (previous.alpha>0 && !contains(current, item)) {
                    items[count] = item;
                    lostAt[count] = now;
                    initialAlpha[count] = previous.alpha;
                    osm[count++] = previous.osm;
                }
            }
            previous = current;
        }
        return changed;
    }

    Scenery current() { return previous; }

    boolean hasOsm() {
        if (previous.osm) return true;
        for (int i = 0; i < count; i++) if (osm[i]) return true;
        return false;
    }

    void reset() {
        while (count > 0) items[--count] = null;
        previous = Scenery.EMPTY;
    }

    private static boolean contains(Scenery scene, Scenery.Item item) {
        for (Scenery.Item current : scene.items) if (current.key == item.key) return true;
        return false;
    }
}
