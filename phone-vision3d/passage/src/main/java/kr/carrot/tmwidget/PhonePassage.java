package kr.carrot.tmwidget;

import java.util.ArrayList;
import java.util.List;
import org.teavm.jso.JSExport;

/** One scene per WebView. JS provides WGS84 fixes; the estimator owns its map and dropout state. */
public final class PhonePassage {
    private static final List<Scenery.Feature> features = new ArrayList<>();
    private static final Scenery.PassageGap gap = new Scenery.PassageGap();
    private static SceneryProjector projector = new SceneryProjector();
    private static Scenery.Area area;
    private static Scenery shown = Scenery.EMPTY;
    private static int revision, previousEpoch;
    private static double previousMetres = Double.NaN;
    private static double south, west, north, east;

    @JSExport public static void clearMap() {
        features.clear();
        south = west = Double.POSITIVE_INFINITY;
        north = east = Double.NEGATIVE_INFINITY;
        area = null;
        resetPassage();
    }

    @JSExport public static void resetPassage() {
        gap.reset();
        previousMetres = Double.NaN;
        projector = new SceneryProjector();
        shown = Scenery.EMPTY;
    }

    @JSExport public static void addWay(int kind, String name, double width, int lanes, double[] lat, double[] lon) {
        if (!Scenery.isPassage(kind) || lat.length < 2 || lat.length != lon.length) return;
        for (int i=0; i<lat.length; i++) {
            if (!(Math.abs(lat[i]) < 85 && Math.abs(lon[i]) <= 180)) return;
        }
        for (int i=0; i<lat.length; i++) {
            south=Math.min(south,lat[i]); north=Math.max(north,lat[i]);
            west=Math.min(west,lon[i]); east=Math.max(east,lon[i]);
        }
        features.add(new Scenery.Feature(kind, lat, lon, 0, new Scenery.PassageInfo(
                name, Scenery.PassageInfo.validWidth((float)width) ? (float)width : 0,
                Scenery.PassageInfo.validLanes(lanes) ? lanes : 0)));
    }

    @JSExport public static void finishMap() {
        if (features.isEmpty()) return;
        area = new Scenery.Area(south-.002,west-.005,north+.002,east+.005,
                features.toArray(new Scenery.Feature[0]));
        features.clear();
    }

    @JSExport public static int updatePassage(boolean fixed, double lat, double lon, double heading,
                                               double speed, double yawRate, double nowMs, int epoch, double metres) {
        Scenery observed = fixed && area != null ? projector.project(area,lat,lon,(float)heading) : Scenery.EMPTY;
        boolean valid = Double.isFinite(metres) && Double.isFinite(speed) && speed >= 0 && speed <= 50;
        boolean continuous = valid && Double.isFinite(previousMetres) && epoch == previousEpoch
                && metres >= previousMetres;
        // Use a finite invalid-speed sentinel on discontinuities. TeaVM's JS floating comparison
        // optimization can otherwise let an epoch change's NaN distance pass the Java guard.
        float effectiveSpeed = valid && (fixed || continuous) ? (float)speed : -1;
        Scenery.Odometry motion = new Scenery.Odometry(epoch, effectiveSpeed, valid ? metres : 0);
        previousEpoch = epoch;
        previousMetres = valid ? metres : Double.NaN;
        float yaw = Double.isFinite(yawRate) ? (float)yawRate : 2;
        Scenery next = gap.update(observed, fixed, motion, yaw, (long)nowMs);
        if (shown != next) revision++;
        shown = next;
        return shown.passage == null ? 0 : shown.passage.kind;
    }

    @JSExport public static int sceneRevision() { return revision; }
    @JSExport public static String passageName() { return shown.passage.info.name; }
    @JSExport public static double passageExit() { return shown.passage.exit; }
    @JSExport public static double passageEntry() { return shown.passage.entry; }
    @JSExport public static double centerLeft(double x) { return shown.passage.centerAt((float)x); }
    @JSExport public static double floorHeight(double x) { return shown.passage.relativeZ((float)x); }
    @JSExport public static double widthMetres() {
        Scenery.PassageInfo info=shown.passage.info;
        return info.widthM > 0 ? info.widthM : info.lanes > 0 ? Math.max(5,info.lanes*3.5+1) : 15.2;
    }
    @JSExport public static double passageAlpha() { return shown.alpha; }
    @JSExport public static boolean passageEstimated() { return shown.passage.estimated; }
    @JSExport public static boolean passageHeld() { return shown.passage.held; }
    @JSExport public static boolean passageRecovering() { return shown.passage.recovering; }
    @JSExport public static double passageLossMs() { return gap.lossDurationMs(); }
    @JSExport public static boolean hasTrack() { return area != null && shown.passage != null && shown.passage.track != null && shown.passage.track.index == area.index; }
    @JSExport public static double passageLat() { return area.centerLat+shown.passage.track.north()/area.metresLat; }
    @JSExport public static double passageLon() { return area.centerLon+shown.passage.track.east()/area.metresLon; }
    @JSExport public static double passageHeading() { return (shown.passage.track.bearing+shown.passage.track.headingBias+360)%360; }
}
