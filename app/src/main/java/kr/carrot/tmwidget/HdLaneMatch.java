package kr.carrot.tmwidget;

import java.util.Arrays;

/** Local fit in the parsed RoadFrame convention (x forward, y left, metres).
 * The caller supplies fresh raw camera geometry and a contemporaneous GPS bearing.
 * Only directed A2 links with their own B2 boundaries may become candidates. */
final class HdLaneMatch {
    // Fifteen cross-sections of both ego boundaries. No extrapolation beyond the camera or map.
    private static final int FIRST = 2, LAST = 30, STEP = 2, N = (LAST - FIRST) / STEP + 1;
    private static final float MAX_ERROR = .5f, MAX_SHIFT = 1.8f, ALIAS_SHIFT = 4.5f;
    private static final int MAX_LINKS = 24;
    private static final Mark[] EMPTY = new Mark[0];
    private static final int ANGLES = 33; // -4 to +4 degrees, quarter-degree steps.
    private static final float[] COS = new float[ANGLES], SIN = new float[ANGLES];
    static {
        for (int i = 0; i < ANGLES; i++) {
            double angle = Math.toRadians(.25 * (i - ANGLES / 2));
            COS[i] = (float) Math.cos(angle);
            SIN[i] = (float) Math.sin(angle);
        }
    }

    /** Arrays are owned by this result, read-only after publication, as in RoadFrame. */
    static final class Mark {
        final int type, kind, cameraLane;
        final boolean reversed;
        final float[] x = new float[N], y = new float[N];

        private Mark(Profile profile, int cameraLane, int angle, float shift) {
            type = profile.source.type;
            kind = profile.source.kind;
            this.cameraLane = cameraLane;
            reversed = profile.direction < 0;
            for (int i = 0; i < N; i++) {
                float station = FIRST + i * STEP;
                x[i] = COS[angle] * station - SIN[angle] * profile.y[i];
                y[i] = SIN[angle] * station + COS[angle] * profile.y[i] + shift;
            }
        }
    }

    static final class Result {
        final String status;
        final boolean matched;
        final float error;
        final Mark[] marks;

        private Result(String status, float error, Mark[] marks) {
            this.status = status;
            this.matched = marks.length != 0;
            this.error = error;
            this.marks = marks;
        }
    }

    static Result unavailable(String status) { return new Result(status, Float.NaN, EMPTY); }

    private static final class Local {
        final double lat, lon, north, east, cos, sin;
        Local(double lat, double lon, float bearing) {
            this.lat = lat * 1e7;
            this.lon = lon * 1e7;
            double phi = Math.toRadians(lat);
            double s = Math.sin(phi), w = Math.sqrt(1.0 - .00669437999014 * s * s);
            // WGS84 meridional and parallel radius, converted to metres per E7.
            north = Math.toRadians(1e-7) * 6335439.32729 / (w * w * w);
            east = Math.toRadians(1e-7) * 6378137 * Math.cos(phi) / w;
            double yaw = Math.toRadians(bearing);
            cos = Math.cos(yaw);
            sin = Math.sin(yaw);
        }

        boolean nearby(HdLaneTile.Line line, int metres) {
            return (line.minLatE7 - lat) * north <= metres && (lat - line.maxLatE7) * north <= metres
                    && (line.minLonE7 - lon) * east <= metres && (lon - line.maxLonE7) * east <= metres;
        }

        Profile sample(HdLaneTile.Line line) {
            Profile profile = new Profile(line);
            double n = (line.latE7[0] - lat) * north, e = (line.lonE7[0] - lon) * east;
            double x = n * cos + e * sin, y = n * sin - e * cos;
            for (int p = 1; p < line.latE7.length; p++) {
                n = (line.latE7[p] - lat) * north;
                e = (line.lonE7[p] - lon) * east;
                double nx = n * cos + e * sin, ny = n * sin - e * cos;
                if (Math.max(x, nx) >= FIRST && Math.min(x, nx) <= LAST && nx != x) {
                    int first = Math.max(0, (int) Math.ceil((Math.min(x, nx) - FIRST) / STEP));
                    int last = Math.min(N - 1, (int) Math.floor((Math.max(x, nx) - FIRST) / STEP));
                    int dir = nx > x ? 1 : -1;
                    for (int i = first; i <= last; i++) {
                        float v = (float) (y + (ny - y) * (FIRST + i * STEP - x) / (nx - x));
                        if (Math.abs(v) > 32) continue;
                        // Exclude a return pass, crossing or hairpin intersecting the same section.
                        if ((profile.direction != 0 && profile.direction != dir)
                                || (!Float.isNaN(profile.y[i]) && Math.abs(profile.y[i] - v) > .02f)) return null;
                        profile.direction = dir;
                        profile.y[i] = v;
                    }
                }
                x = nx;
                y = ny;
            }
            for (int i = 0; i < N; i++) {
                if (Float.isNaN(profile.y[i])) return null;
                if (i > 0 && Math.abs(profile.y[i] - profile.y[i-1]) > STEP * .9f) return null;
            }
            // Keep the published 2 m chords faithful to the survey. A narrow kink or hairpin
            // between sections cannot disappear into an apparently compatible camera line.
            for (int p = 0; p < line.latE7.length; p++) {
                n = (line.latE7[p] - lat) * north;
                e = (line.lonE7[p] - lon) * east;
                x = n * cos + e * sin;
                if (x <= FIRST || x >= LAST) continue;
                y = n * sin - e * cos;
                if (Math.abs(y) > 32) continue;
                int i = (int)((x - FIRST) / STEP);
                double fraction = (x - FIRST - i * STEP) / STEP;
                double chord = profile.y[i] + fraction * (profile.y[i+1] - profile.y[i]);
                if (Math.abs(y - chord) > .1) return null;
            }
            return profile;
        }
    }

    private static final class Profile {
        final HdLaneTile.Line source;
        final float[] y = new float[N];
        int direction;
        Profile(HdLaneTile.Line line) {
            source = line;
            Arrays.fill(y, Float.NaN);
        }
    }

    private static final class Lane {
        final Profile center;
        Profile left, right;
        boolean conflict;

        Lane(Profile center) { this.center = center; }

        void attach(Profile mark, boolean onLeft) {
            for (int i = 0; i < N; i++) {
                float dist = (mark.y[i] - center.y[i]) * (onLeft ? 1 : -1);
                if (!(dist >= .6f && dist <= 3.5f)) return;
            }
            if (onLeft) {
                if (left != null) conflict = true;
                left = mark;
            } else {
                if (right != null) conflict = true;
                right = mark;
            }
        }

        boolean complete() {
            if (left == null || right == null || conflict) return false;
            for (int i = 0; i < N; i++) {
                float w = left.y[i] - right.y[i];
                if (w < 2.4f || w > 5f) return false;
            }
            return true;
        }

        Profile outer(boolean onLeft, Lane[] lanes, int count) {
            int neighbor = onLeft ? center.source.leftLink : center.source.rightLink;
            Profile shared = onLeft ? left : right;
            if (neighbor == 0 || neighbor != (onLeft ? shared.source.leftLink : shared.source.rightLink)) return null;
            for (int i = 0; i < count; i++) {
                Lane lane = lanes[i];
                if (lane.center.source.id == neighbor && lane.complete()
                        && (onLeft ? lane.center.source.rightLink : lane.center.source.leftLink) == center.source.id
                        && (onLeft ? lane.right : lane.left) == shared) return onLeft ? lane.left : lane.right;
            }
            return null;
        }

        boolean mappedEdge(boolean onLeft) {
            Profile boundary = onLeft ? left : right;
            return (onLeft ? boundary.source.leftLink : boundary.source.rightLink) == 0
                    && (onLeft ? center.source.leftLink : center.source.rightLink) == 0
                    && (boundary.source.kind == 501 || boundary.source.kind == 505);
        }
    }

    private static final class Camera {
        final float[] x, y;

        Camera(float[] x, float[] y) { this.x = x; this.y = y; }

        static Camera read(int n, float[][] xs, float[][] ys, float[] probs) {
            if (xs == null || ys == null || probs == null || n >= xs.length || n >= ys.length || n >= probs.length
                    || !(probs[n] >= .5f && probs[n] <= 1f)) return null;
            float[] x = xs[n], y = ys[n];
            if (x == null || y == null || x.length != y.length || x.length < 2 || x.length > 512
                    || !(x[0] <= FIRST && x[x.length-1] >= LAST)) return null;
            for (int i = 0; i < x.length; i++) {
                if (!finite(x[i]) || !finite(y[i]) || (i > 0 && x[i] <= x[i-1])) return null;
                if (i > 0 && x[i] > FIRST && x[i-1] < LAST && x[i] - x[i-1] > 8f) return null;
            }
            return new Camera(x, y);
        }

        float at(float station) {
            if (station < x[0] || station > x[x.length-1]) return Float.NaN;
            int lo = 0, hi = x.length - 1;
            while (hi - lo > 1) {
                int m = (hi + lo) >>> 1;
                if (x[m] < station) lo = m;
                else hi = m;
            }
            return y[lo] + (y[hi] - y[lo]) * (station - x[lo]) / (x[hi] - x[lo]);
        }
    }

    private static boolean finite(float value) { return !Float.isNaN(value) && !Float.isInfinite(value); }

    // Ignore a non-ego detection unless it behaves as the next longitudinal line across the interval.
    private static boolean beside(Camera left, Camera right) {
        if (left == null || right == null) return false;
        for (int x = FIRST; x <= LAST; x += STEP) {
            float width = left.at(x) - right.at(x);
            if (!(width >= 2.4f && width <= 5f)) return false;
        }
        return true;
    }

    private static final class Fit {
        final Profile[] marks;
        final Lane lane;
        float error = Float.POSITIVE_INFINITY, aliasError = Float.POSITIVE_INFINITY, shift;
        int angle;
        Fit(Lane lane, Profile[] marks) { this.lane = lane; this.marks = marks; }

        void solve(Camera[] camera) {
            // Each yaw is a rigid rotation. Midrange minimizes the worst signed lateral residual
            // for that rotation. Tight pose correction for display, a whole lane for ambiguity.
            for (int a = 0; a < ANGLES; a++) {
                float low = Float.POSITIVE_INFINITY, high = Float.NEGATIVE_INFINITY;
                boolean supported = true;
                for (int m = 0; m < 4 && supported; m++) {
                    Camera observed = camera[m];
                    if (observed == null || marks[m] == null) continue;
                    int next = 1;
                    float prevX = 0, prevY = 0;
                    for (int i = 0; i < N; i++) {
                        float x = FIRST + STEP*i, y = marks[m].y[i];
                        float rx = COS[a]*x - SIN[a]*y, ry = SIN[a]*x + COS[a]*y;
                        // The difference of two polylines is linear between their vertices.
                        // Checking vertices from both catches camera peaks between map stations.
                        while (next < observed.x.length && observed.x[next] < rx) {
                            if (i > 0) {
                                float t = (observed.x[next] - prevX) / (rx - prevX);
                                float residual = observed.y[next] - (prevY + t * (ry - prevY));
                                low = Math.min(low, residual);
                                high = Math.max(high, residual);
                            }
                            next++;
                        }
                        if (rx < observed.x[0] || next == observed.x.length
                                || observed.x[next] - observed.x[next-1] > 8f) {
                            supported = false;
                            break;
                        }
                        float t = (rx - observed.x[next-1]) / (observed.x[next] - observed.x[next-1]);
                        float atMap = observed.y[next-1] + t * (observed.y[next] - observed.y[next-1]) - ry;
                        low = Math.min(low, atMap);
                        high = Math.max(high, atMap);
                        prevX = rx;
                        prevY = ry;
                    }
                }
                if (!supported) continue;
                float middle = .5f * (low + high);
                float near = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, middle));
                float wide = Math.max(-ALIAS_SHIFT, Math.min(ALIAS_SHIFT, middle));
                float residual = Math.max(high - near, near - low);
                if (residual < error) {
                    error = residual;
                    angle = a;
                    shift = near;
                }
                float alias = Math.max(high - wide, wide - low);
                if (alias < aliasError) aliasError = alias;
            }
        }

        Result result() {
            int count = 0;
            for (Profile mark : marks) if (mark != null) count++;
            Mark[] out = new Mark[count];
            int n = 0;
            for (int i = 0; i < marks.length; i++)
                if (marks[i] != null) out[n++] = new Mark(marks[i], i, angle, shift);
            return new Result("matched", error, out);
        }
    }

    static Result fit(HdLaneTile tile, double lat, double lon, float bearing,
                      float[][] laneX, float[][] laneY, float[] probs) {
        if (tile == null) return unavailable("no_tile");
        if (!(lat > -90 && lat < 90 && lon >= -180 && lon <= 180 && bearing >= 0 && bearing < 360))
            return unavailable("no_pose");
        Camera[] camera = new Camera[4];
        for (int i = 0; i < camera.length; i++) camera[i] = Camera.read(i, laneX, laneY, probs);
        if (!beside(camera[1], camera[2]) || !(camera[1].at(FIRST) > .3f && camera[2].at(FIRST) < -.3f))
            return unavailable("no_vision");
        if (!beside(camera[0], camera[1])) camera[0] = null;
        if (!beside(camera[2], camera[3])) camera[3] = null;

        Local local = new Local(lat, lon, bearing);
        Lane[] lanes = new Lane[MAX_LINKS];
        int count = 0;
        for (HdLaneTile.Line line : tile.lines) {
            if (line.type != 0 || line.kind != 0 || !local.nearby(line, 15)) continue;
            Profile center = local.sample(line);
            if (center == null || center.direction != 1 || Math.abs(center.y[0]) > 12f
                    || Math.abs(center.y[2] - center.y[0]) > 1.86f) continue; // Near tangent within 25°.
            if (count == lanes.length) return unavailable("ambiguous");
            lanes[count++] = new Lane(center);
        }
        if (count == 0) return unavailable("no_link");
        for (HdLaneTile.Line line : tile.lines) {
            if (!HdLaneStyle.known(line.type) || line.kind < 501 || line.kind > 506 || !local.nearby(line, 25)) continue;
            Profile mark = null;
            for (int j = 0; j < count; j++) {
                Lane lane = lanes[j];
                int id = lane.center.source.id;
                if (line.rightLink != id && line.leftLink != id) continue;
                if (mark == null) {
                    mark = local.sample(line);
                    if (mark == null) break;
                }
                if (line.rightLink == id) lane.attach(mark, true);
                if (line.leftLink == id) lane.attach(mark, false);
            }
        }
        float nearest = Float.POSITIVE_INFINITY;
        int plausible = 0;
        Fit winner = null;
        boolean hasPair = false;
        float observedCenter = (camera[1].at(FIRST) + camera[2].at(FIRST)) * .5f;
        for (int j = 0; j < count; j++) {
            Lane lane = lanes[j];
            if (Math.abs(lane.center.y[0] - observedCenter) > 6) continue;
            if (!lane.complete()) continue;
            hasPair = true;
            Profile[] marks = {lane.outer(true, lanes, count), lane.left, lane.right, lane.outer(false, lanes, count)};
            if ((camera[0] != null && lane.mappedEdge(true)) || (camera[3] != null && lane.mappedEdge(false)))
                continue;
            Fit fit = new Fit(lane, marks);
            fit.solve(camera);
            nearest = Math.min(nearest, fit.error);
            if (fit.aliasError <= MAX_ERROR) plausible++;
            if (fit.error <= MAX_ERROR) winner = fit;
        }
        if (plausible > 1) return unavailable("ambiguous");
        if (winner != null) {
            // Co-located grade-separated links cannot be distinguished with a 2D fix, even if
            // one lacks B2. A local junction branch also withholds the overlay until separation.
            for (int i = 0; i < count; i++) {
                Lane other = lanes[i];
                if (other != winner.lane && Math.abs(other.center.y[0] - winner.lane.center.y[0]) < 1.2f
                        && Math.abs(other.center.y[2] - winner.lane.center.y[2]) < 1.2f)
                    return unavailable("ambiguous");
            }
            return winner.result();
        }
        if (!hasPair) return unavailable("no_boundary");
        return new Result("mismatch", finite(nearest) ? nearest : Float.NaN, EMPTY);
    }
}
