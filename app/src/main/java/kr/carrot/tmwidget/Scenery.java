package kr.carrot.tmwidget;

/** A read-only map observation. Local X points forward and Y left, in metres. */
final class Scenery {
    static final int BUILDING = 1, TREE = 2, WOOD = 3;
    static final Scenery EMPTY = new Scenery(new Item[0], false);
    final Item[] items;
    final boolean osm;

    Scenery(Item[] items, boolean osm) {
        this.items = items;
        this.osm = osm;
    }

    static final class Item {
        final Object key;
        final int kind;
        final float[] x, y;
        final float height;

        Item(Object key, int kind, float[] x, float[] y, float height) {
            this.key = key;
            this.kind = kind;
            this.x = x;
            this.y = y;
            this.height = height;
        }
    }

    /** WGS84 point or outer ring. Ownership of the arrays transfers to the area. */
    static final class Feature {
        final int kind;
        final double[] lat, lon;
        final float height;

        Feature(int kind, double[] lat, double[] lon, float height) {
            this.kind = kind;
            this.lat = lat;
            this.lon = lon;
            this.height = height;
        }
    }

    static final class Area {
        final double south, west, north, east;
        final Feature[] features;
        final double centerLat, centerLon, metresLat, metresLon;
        final SceneryProjector.Index index;

        Area(double south, double west, double north, double east, Feature[] features) {
            this.south = south;
            this.west = west;
            this.north = north;
            this.east = east;
            this.features = features == null ? new Feature[0] : features;
            centerLat = (north + south) * .5;
            centerLon = (east + west) * .5;
            // WGS84 radii of curvature at the centre of this local map.
            double angle = Math.toRadians(centerLat);
            double sin = Math.sin(angle);
            double w = Math.sqrt(1 - .0066943799901413165 * sin * sin);
            metresLat = Math.PI / 180 * 6378137.0 * (1 - .0066943799901413165) / (w*w*w);
            metresLon = Math.PI / 180 * 6378137.0 * Math.cos(angle) / w;
            index = new SceneryProjector.Index(this);
        }

        boolean contains(double lat, double lon) {
            return south < north && west < east && south >= -90 && north <= 90 && west >= -180 && east <= 180
                    && lat >= south && lat <= north && lon >= west && lon <= east;
        }
    }
}
