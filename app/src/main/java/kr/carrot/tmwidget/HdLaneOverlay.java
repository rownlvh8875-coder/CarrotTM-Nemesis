package kr.carrot.tmwidget;

/** One display's visual alignment against the raw model sample and its time-matched pose. */
final class HdLaneOverlay {
    private static final HdLaneMatch.Result NO_POSE = HdLaneMatch.unavailable("no_pose");
    private static final HdLaneMatch.Result NO_VISION = HdLaneMatch.unavailable("no_vision");
    private static final HdLaneMatch.Result NO_TILE = HdLaneMatch.unavailable("no_tile");
    interface Tiles { HdLaneTile at(double lat, double lon); }
    private final Tiles tiles;
    private static final long VISION_MAX_AGE_MS = 600;
    private long lastPoseReceipt = -1;
    private HdLaneTile lastTile;
    private double lastLat, lastLon;
    private float lastBearing;
    private long lastReceipt = -1;
    private float[][] lastX, lastY;
    private float[] lastProb;
    private HdLaneMatch.Result result;

    HdLaneOverlay(Tiles tiles) { this.tiles = tiles; }

    void reset() {
        lastPoseReceipt = -1;
        lastTile = null;
        lastX = lastY = null;
        lastProb = null;
        lastReceipt = -1;
        result = null;
    }

    HdLaneMatch.Result result() { return result; }

    void update(RoadFrame raw, long receipt, long modelNow, NavInfo nav, boolean hasPose,
                Scenery.Passage gap, Scenery.Area anchor, boolean record) {
        double lat = nav.latitude, lon = nav.longitude;
        float bearing = nav.headingDeg;
        boolean vision = raw != null && raw.freshVision && modelNow >= receipt
                && modelNow - receipt < VISION_MAX_AGE_MS;
        if (hasPose) lastPoseReceipt = receipt;
        // During GPS recovery the displayed passage interpolates between different poses.
        if (gap != null && (gap.held || gap.recovering)) hasPose = false;
        if (!hasPose && gap != null && gap.estimated && !gap.held && !gap.recovering
                && gap.entry < 0 && gap.exit > 0 && gap.track != null && anchor != null
                && gap.track.index == anchor.index) {
            SceneryProjector.Track track = gap.track;
            lat = anchor.centerLat + track.north() / anchor.metresLat;
            lon = anchor.centerLon + track.east() / anchor.metresLon;
            bearing = (float)((track.bearing + track.headingBias + 360) % 360);
            // A camera sample from before signal loss cannot verify the advancing tunnel pose.
            vision &= receipt > lastPoseReceipt;
            hasPose = true;
        }
        HdLaneTile tile = hasPose && vision ? tiles.at(lat, lon) : null;
        HdLaneMatch.Result next;
        if (!vision) next = NO_VISION;
        else if (!hasPose) next = NO_POSE;
        else if (tile == null) next = NO_TILE;
        else if (lastTile == tile && lastReceipt == receipt) {
            // A moving pose (especially integrated tunnel odometry) is not a new model observation.
            if (raw.laneX == lastX && raw.laneY == lastY && raw.laneProb == lastProb
                    && samePose(lat, lon, bearing)) return;
            next = NO_VISION;
        } else {
            next = HdLaneMatch.fit(tile, lat, lon, bearing, raw.laneX, raw.laneY, raw.laneProb);
        }
        if (record && (receipt != lastReceipt || next != result)) HdLaneDiagnostics.sample(next.status, next.error);
        result = next;
        lastReceipt = receipt;
        lastTile = tile;
        lastLat = lat;
        lastLon = lon;
        lastBearing = bearing;
        lastX = raw == null ? null : raw.laneX;
        lastY = raw == null ? null : raw.laneY;
        lastProb = raw == null ? null : raw.laneProb;
    }

    private boolean samePose(double lat, double lon, float bearing) {
        if (lat == lastLat && lon == lastLon && bearing == lastBearing) return true;
        if (result == null || !result.matched) return false;
        double east = (lon - lastLon) * 111320 * Math.cos(Math.toRadians(lat));
        double north = (lat - lastLat) * 111320;
        double turn = Math.toRadians(SceneryProjector.angleDifference(bearing - lastBearing));
        // Bound displacement at the 30 m fit horizon within the remaining 50 cm residual budget.
        return Math.hypot(east, north) + 30 * Math.abs(turn) + result.error <= .5;
    }
}
