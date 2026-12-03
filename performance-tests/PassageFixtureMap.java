package kr.carrot.tmwidget;

import java.io.File;
import java.io.FileInputStream;

/** Converts the synthetic Overpass JSON through the same parser and writer as the app's file import. */
public final class PassageFixtureMap {
    public static void main(String[] args) throws Exception {
        try (FileInputStream in = new FileInputStream(args[0])) {
            MapTileIO.Tile tile = MapTileIO.read(in, null);
            int tunnels = 0, underpasses = 0;
            for (Scenery.Feature feature : tile.area.features) {
                if (feature.kind == Scenery.TUNNEL) tunnels++;
                if (feature.kind == Scenery.UNDERPASS) underpasses++;
            }
            if (tunnels != 1 || underpasses != 1)
                throw new IllegalStateException("Expected one tunnel and one underpass");
            SceneryStore.save(new File(args[1]), tile, 1700000000000L);
        }
    }
}
