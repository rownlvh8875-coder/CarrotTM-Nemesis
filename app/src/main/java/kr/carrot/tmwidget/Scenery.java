package kr.carrot.tmwidget;

/** A read-only map observation. Local X points forward and Y left, in metres. */
final class Scenery {
    static final int BUILDING = 1, TREE = 2, WOOD = 3, TUNNEL = 4, UNDERPASS = 5, CUTTING = 6;
    static final Scenery EMPTY = new Scenery(new Item[0], false);
    final Item[] items;
    final boolean osm;
    final Passage passage;
    final float alpha;

    static boolean isPassage(int kind) { return kind >= TUNNEL && kind <= CUTTING; }

    /** Signed distances along the mapped road. The cutaway profile is schematic, in display metres. */
    static final class Passage {
        final int kind;
        final float entry, exit;
        final boolean estimated, held, recovering;
        final PassageInfo info;
        final SceneryProjector.Track track;
        // Local centreline samples at X = -24, -16, ... 128 m.
        final float[] center;
        float centerAt(float x) {
            float u=Math.max(0,Math.min(center.length-1,(x+24)/8));
            int i=Math.min((int)u,center.length-2);
            return center[i]+(center[i+1]-center[i])*(u-i);
        }
        Passage(int kind, float entry, float exit) {
            this(kind,entry,exit,false);
        }
        Passage(int kind, float entry, float exit, boolean estimated) {
            this(kind,entry,exit,PassageInfo.NONE,null,estimated,false,false,new float[20]);
        }
        Passage(int kind, float entry, float exit, PassageInfo info, SceneryProjector.Track track,
                boolean estimated, boolean held, boolean recovering, float[] center) {
            this.kind=kind; this.entry=entry; this.exit=exit; this.info=info; this.track=track;
            this.estimated=estimated; this.held=held; this.recovering=recovering; this.center=center;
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

    /** Physical speed and integrated metres for one uninterrupted carState stream. */
    static final class Odometry {
        final int epoch;
        final float speedMps;
        final double metres;

        Odometry(int epoch, float speedMps, double metres) {
            this.epoch=epoch; this.speedMps=speedMps; this.metres=metres;
        }
    }

    /** Display-only distance since a confirmed pose inside a specific mapped, covered passage. */
    static final class PassageGap {
        private static final long CORRECT_MS=500;
        private static final float HELD_ALPHA=.38f;
        private Scenery anchor=EMPTY, shown=EMPTY, correctionFrom, correctionTarget;
        private SceneryProjector projector;
        private long fixAt, tickAt, lossMs, correctionAt;
        private double travel, drawnTravel, yawOffset, mapBearing;
        private boolean lost, held;
        private Odometry previousMotion;

        void reset() {
            anchor=shown=EMPTY;
            previousMotion=null;
            correctionFrom=correctionTarget=null;
            projector=null;
            lost=held=false;
            lossMs=0;
            travel=drawnTravel=yawOffset=0;
        }

        long lossDurationMs() { return lossMs; }

        Scenery update(Scenery observed, boolean hasPose, int speedKph, long now) {
            return update(observed,hasPose,speedKph/3.6f,Float.NaN,now);
        }

        Scenery update(Scenery observed, boolean hasPose, float speedMps, float yawRate, long now) {
            previousMotion=null;
            long dt=now-tickAt;
            double step=dt>=0 && dt<=1000 ? speedMps*dt*.001 : Double.NaN;
            return update(observed,hasPose,speedMps,yawRate,now,step);
        }

        Scenery update(Scenery observed, boolean hasPose, Odometry motion, float yawRate, long now) {
            double step=Double.NaN;
            if (motion!=null && previousMotion!=null && motion.epoch==previousMotion.epoch) {
                step=motion.metres-previousMotion.metres;
            }
            previousMotion=motion;
            return update(observed,hasPose,motion==null ? Float.NaN : motion.speedMps,yawRate,now,step);
        }

        private Scenery update(Scenery observed, boolean hasPose, float speedMps, float yawRate,
                               long now, double step) {
            if (hasPose) return observe(observed,now);
            boolean firstLoss=!lost;
            if (firstLoss) {
                // A second dropout during correction starts from the visible location, provided
                // the latest real fix still confirms this same road and direction.
                if (correctionFrom!=null) {
                    correctionFrom=correctionTarget=null;
                    if (anchor!=EMPTY && shown.passage!=null && anchor.passage.track.sameRoad(shown.passage.track)) {
                        anchor=shown;
                    } else if (shown.passage!=null && shown.passage.estimated) {
                        lost=true;
                        hold();
                    }
                }
                if (!held) {
                    if (anchor==EMPTY) return EMPTY;
                    mapBearing=anchor.passage.track.bearing;
                    lost=true;
                }
            }
            lossMs=Math.max(lossMs,now-fixAt);
            long dt=now-tickAt;
            tickAt=now;
            if (held) return shown;
            if (dt<0 || !(step>=0) || !(speedMps>=0 && speedMps<=50)) return hold();
            if (!firstLoss && step==0 && yawOffset==0 && (speedMps==0 || !(Math.abs(yawRate)<=1f))) return shown;
            Passage p=anchor.passage;
            double limit=p.exit+50.0;
            travel=Math.min(limit,travel+step);
            SceneryProjector.Track base=p.track;
            double station=base.station+base.direction*travel;
            SceneryProjector.Track pose=base.at(station,base.lateral,base.forward,base.headingBias);
            double bearing=pose.bearing, oldOffset=yawOffset;
            if (dt<=1000 && speedMps>0 && Math.abs(yawRate)<=1f) {
                double mapTurn=SceneryProjector.angleDifference(bearing-mapBearing);
                double delta=Math.toDegrees(yawRate)*dt*.001-mapTurn;
                yawOffset=Math.max(-4,Math.min(4,yawOffset*Math.exp(-dt*.002)+delta));
            } else yawOffset=0;
            mapBearing=bearing;
            // Rebuild the bounded scene when the pose has visibly moved, or on a state change.
            if (firstLoss || travel-drawnTravel>=.5 || travel>=limit
                    || Math.abs(yawOffset-(shown.passage.track.headingBias-base.headingBias))>=.15
                    || (yawOffset==0 && oldOffset!=0)) {
                if (yawOffset!=0) pose=base.at(station,base.lateral,base.forward,base.headingBias+yawOffset);
                shown=project(pose,false);
                drawnTravel=travel;
            }
            return travel>=limit ? hold() : shown;
        }

        private Scenery hold() {
            held=true;
            yawOffset=0;
            shown=shown.state(Math.min(HELD_ALPHA,shown.alpha),true,false);
            return shown;
        }

        private Scenery observe(Scenery observed, long now) {
            if (lost || (correctionFrom!=null && !sameTarget(correctionTarget,observed))) {
                // A tile can arrive after the GPS fix. Retarget from the frame actually on screen.
                correctionFrom=shown;
                correctionAt=now;
            }
            if (correctionFrom!=null) correctionTarget=observed;
            lost=held=false;
            lossMs=0;
            travel=drawnTravel=yawOffset=0;
            fixAt=tickAt=now;
            Passage p=observed.passage;
            anchor=observed.osm && p!=null && p.track!=null && p.kind!=CUTTING
                    && !p.estimated && !p.recovering && p.entry<0 && p.exit>0 ? observed : EMPTY;
            if (correctionFrom!=null) {
                float t=(now-correctionAt)/(float)CORRECT_MS;
                if (t>=0 && t<1) return shown=correct(observed,t);
                correctionFrom=correctionTarget=null;
                projector=null;
            }
            shown=observed;
            return shown;
        }

        private static boolean sameTarget(Scenery a, Scenery b) {
            if (a==b) return true;
            if (a==EMPTY || b==EMPTY) return false;
            if (a.passage==null || b.passage==null) return a.passage==b.passage;
            SceneryProjector.Track track=a.passage.track;
            return track==null ? b.passage.track==null && a.passage.kind==b.passage.kind
                    : track.sameRoad(b.passage.track);
        }

        private Scenery correct(Scenery observed, float t) {
            Scenery from=correctionFrom;
            SceneryProjector.Track a=from.passage==null ? null : from.passage.track;
            SceneryProjector.Track b=observed.passage==null ? null : observed.passage.track;
            if (a!=null && a.sameRoad(b)) {
                double station=a.station+(b.station-a.station)*t;
                double left=a.lateral+(b.lateral-a.lateral)*t;
                double forward=a.forward+(b.forward-a.forward)*t;
                double bias=a.headingBias+SceneryProjector.angleDifference(b.headingBias-a.headingBias)*t;
                Scenery corrected=project(a.at(station,left,forward,bias),true);
                return corrected.opacity(from.alpha+(1-from.alpha)*t);
            }
            // Unrelated geometry has no common station; change maps only while fully transparent.
            boolean wasHeld=from.passage!=null && from.passage.held;
            if (observed==EMPTY) return from.state(from.alpha*(1-t),wasHeld,true);
            if (t<.5f) return from.state(from.alpha*(1-2*t),wasHeld,true);
            return observed.state(2*t-1,false,true);
        }

        private Scenery project(SceneryProjector.Track pose, boolean recovering) {
            if (projector==null) projector=new SceneryProjector();
            return projector.along(pose,recovering);
        }
    }

    private Scenery state(float opacity, boolean held, boolean recovering) {
        Passage p=passage;
        if (p!=null && (p.held!=held || p.recovering!=recovering)) {
            p=new Passage(p.kind,p.entry,p.exit,p.info,p.track,p.estimated || held,held,recovering,p.center);
        }
        return p==passage ? opacity(opacity) : new Scenery(items,osm,p,opacity);
    }

    private Scenery opacity(float value) {
        return value==alpha ? this : new Scenery(items,osm,passage,value);
    }

    Scenery(Item[] items, boolean osm) {
        this(items, osm, null);
    }
    Scenery(Item[] items, boolean osm, Passage passage) {
        this(items,osm,passage,1);
    }
    private Scenery(Item[] items, boolean osm, Passage passage, float alpha) {
        this.alpha = alpha;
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
