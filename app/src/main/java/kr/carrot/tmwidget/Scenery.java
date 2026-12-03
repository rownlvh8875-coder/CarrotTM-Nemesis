package kr.carrot.tmwidget;

/** A read-only map observation. Local X points forward and Y left, in metres. */
final class Scenery {
    static final int BUILDING = 1, TREE = 2, WOOD = 3, TUNNEL = 4, UNDERPASS = 5, CUTTING = 6;
    static final Scenery EMPTY = new Scenery(new Item[0], false);
    final Item[] items;
    final boolean osm;
    final Passage passage;

    static boolean isPassage(int kind) { return kind >= TUNNEL && kind <= CUTTING; }

    /** Signed distances along the mapped road. The cutaway profile is schematic, in display metres. */
    static final class Passage {
        final int kind;
        final float entry, exit;
        final boolean estimated;
        // Local centreline samples at X = -24, -16, ... 128 m.
        final float[] center = new float[20];
        float centerAt(float x) {
            float u=Math.max(0,Math.min(center.length-1,(x+24)/8));
            int i=Math.min((int)u,center.length-2);
            return center[i]+(center[i+1]-center[i])*(u-i);
        }
        Passage(int kind, float entry, float exit) {
            this(kind,entry,exit,false);
        }
        Passage(int kind, float entry, float exit, boolean estimated) {
            this.kind = kind; this.entry = entry; this.exit = exit; this.estimated=estimated;
        }
        float depthAt(float x) {
            if (kind == TUNNEL) return 0;
            float ramp = 32f;
            // Named covered underpasses have approaches outside the roof; open cuts ramp inside the way.
            float shoulder = kind == UNDERPASS ? ramp : 0;
            float t = Math.min(x - entry + shoulder, exit + shoulder - x) / ramp;
            t = Math.max(0, Math.min(1, t));
            return 2.4f*t*t*(3-2*t);
        }
        float relativeZ(float x) { return depthAt(0) - depthAt(x); }
    }

    /** Bridges brief loss of a pose only after entry was observed. Never supplies a navigation fix. */
    static final class PassageGap {
        private Passage last;
        private long fixAt, tickAt;
        private float travel, shownDistance;
        private Scenery shown=EMPTY;

        void reset() { last=null; shown=EMPTY; }

        Scenery update(Scenery observed, boolean hasPose, int speedKph, long now) {
            if (hasPose) {
                Passage p=observed.passage;
                last=p!=null && p.kind!=CUTTING && p.entry<=0 && p.exit>0 ? p : null;
                fixAt=tickAt=now; travel=0; shown=EMPTY;
                return observed;
            }
            long dt=now-tickAt;
            if (last==null || dt<0 || dt>1000 || now-fixAt>6000 || speedKph<0 || speedKph>180) {
                reset(); return EMPTY;
            }
            tickAt=now;
            travel+=speedKph*dt/3600f;
            if (travel>=last.exit || travel>60) { reset(); return EMPTY; }
            if (shown==EMPTY || travel-shownDistance>=.5f) {
                Passage p=new Passage(last.kind,last.entry-travel,last.exit-travel,true);
                float shift=last.centerAt(travel)-last.centerAt(0);
                for (int i=0;i<p.center.length;i++) p.center[i]=last.centerAt(8*i-24+travel)-shift;
                shown=new Scenery(EMPTY.items,true,p);
                shownDistance=travel;
            }
            return shown;
        }
    }

    Scenery(Item[] items, boolean osm) {
        this(items, osm, null);
    }
    Scenery(Item[] items, boolean osm, Passage passage) {
        this.passage = passage;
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

    /** Optional attributes of a mapped road section. Zero means the tag was absent or unusable. */
    static final class PassageInfo {
        static final PassageInfo NONE = new PassageInfo("", 0, 0);
        final String name;
        final float widthM;
        final int lanes;

        PassageInfo(String name, float widthM, int lanes) {
            this.name = name;
            this.widthM = widthM;
            this.lanes = lanes;
        }

        static boolean validWidth(float metres) { return metres >= 2.5f && metres <= 45f; }
        static boolean validLanes(int count) { return count >= 1 && count <= 12; }
    }

    /** WGS84 point or outer ring. Ownership of the arrays transfers to the area. */
    static final class Feature {
        final int kind;
        final double[] lat, lon;
        final float height;
        final PassageInfo info;

        Feature(int kind, double[] lat, double[] lon, float height) {
            this(kind, lat, lon, height, PassageInfo.NONE);
        }

        Feature(int kind, double[] lat, double[] lon, float height, PassageInfo info) {
            this.info = info;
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
