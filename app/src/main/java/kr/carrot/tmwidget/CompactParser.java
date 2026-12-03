package kr.carrot.tmwidget;

import java.nio.Buffer;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;

/** Read-only subset of CarrotVisionCompact's CVS1 records and CVB1 batches. */
final class CompactParser {
    private static final int MAX_MESSAGE = 512 * 1024;
    private static final int MAX_POINTS = 512;
    private static final int MAX_BATCH_RECORDS = 256;
    private static final int MAX_RECORDED_BATCH_DEPTH = 4;
    private static final float RADAR_TO_CAMERA = 1.52f;
    private long modelTime = -1, speedTime = -1, limitTime = -1, radarTime = -1;
    private static final RoadFrame EMPTY = new RoadFrame();
    private final CompactSurvey survey = new CompactSurvey();
    private final CompactNavigation navigation = new CompactNavigation();
    private final CarrotManNav carrotMan = new CarrotManNav();
    private RoadFrame model;
    private RoadFrame published;
    private boolean checkGeometry;
    private int speed = -1, roadLimit = -1;
    private float physicalSpeed = Float.NaN;
    private int motionEpoch;
    private Scenery.Odometry tunnelMotion;
    private int decelLevel;
    private float accelMps2 = Float.NaN;
    static final int SIGNALS_WAITING = -1, SIGNALS_UNSUPPORTED = -2, SIGNALS_STALE = -3;
    static final int CAR_STATE_PAYLOAD_BYTES = 67;
    private static final long SIGNAL_AGE_MS = 1000;
    private long signalTime = -1;
    private int signals = SIGNALS_WAITING;
    private final RadarTargets.LeadInfo radarLead = new RadarTargets.LeadInfo();
    private static final long MOTION_CUE_AGE_MS = 600;
    private long modelFrameId = -1, observedModelAt = -1;
    private float radarX = Float.NaN, radarY = Float.NaN;
    private float[] radarOthers = RadarTargets.NONE;

    synchronized void clear() {
        model = published = null;
        tunnelMotion = null;
        modelTime = speedTime = limitTime = radarTime = -1;
        accelMps2 = Float.NaN;
        signalTime = -1;
        signals = SIGNALS_WAITING;
        modelFrameId = observedModelAt = -1;
        navigation.suspended();
        carrotMan.clear();
        survey.clear();
    }

    synchronized NavInfo navigation(long now) { return navigation.get(now); }
    synchronized float tunnelSpeedMps(long now) {
        return fresh(speedTime, now, 1000) ? physicalSpeed : Float.NaN;
    }
    synchronized Scenery.Odometry tunnelMotion(long now) {
        return fresh(speedTime, now, 1000) ? tunnelMotion : null;
    }
    synchronized float tunnelYawRate(long now) { return survey.tunnelYawRate(now); }

    synchronized String surveyStatus(long now) { return survey.status(now); }
    synchronized void appendSurveyCsv(StringBuilder row, long now) { survey.appendCsv(row, now); }
    synchronized int carSignalStatus(long now) {
        if (signalTime < 0) return SIGNALS_WAITING;
        return fresh(signalTime, now, SIGNAL_AGE_MS) ? signals : SIGNALS_STALE;
    }
    synchronized NavInfo carrotMan(long now) { return carrotMan.get(now); }
    synchronized void suspendNavigation() { navigation.suspended(); }
    synchronized long modelSample(long now) {
        return hasRoad(now) && fresh(observedModelAt, now, 1250) ? observedModelAt : 0;
    }

    synchronized boolean hasRoad(long now) {
        if (!fresh(modelTime, now, 1250)) model = published = null;
        return model != null;
    }

    synchronized RoadFrame snapshot(long now) {
        if (!hasRoad(now)) return null;
        int currentSpeed = fresh(speedTime, now, 2000) ? speed : -1;
        float motionSpeed = tunnelSpeedMps(now);
        int currentSignals = Math.max(0, carSignalStatus(now));
        int deceleration = currentSpeed > 0 && fresh(speedTime,now,MOTION_CUE_AGE_MS) ? decelLevel : 0;
        float motionAccel = fresh(speedTime, now, MOTION_CUE_AGE_MS) ? accelMps2 : Float.NaN;
        int currentLimit = fresh(limitTime, now, 5000) ? roadLimit : -1;
        boolean freshVision = fresh(observedModelAt, now, 1250);
        boolean radarFresh = fresh(radarTime, now, 1000);
        float x = radarFresh ? radarX : model.leadX;
        float y = radarFresh ? radarY : model.leadY;
        int source = Float.isNaN(x) ? RoadFrame.NONE : (radarFresh ? RoadFrame.RADAR : RoadFrame.MODEL);
        int trackId = source == RoadFrame.RADAR ? radarLead.trackId : -1;
        int cue = source == RoadFrame.RADAR && fresh(radarTime,now,MOTION_CUE_AGE_MS) ? radarLead.cue : 0;
        float[] others = radarFresh ? radarOthers : RadarTargets.NONE;

        boolean same = published != null && published.speedKph == currentSpeed
                && Float.compare(motionSpeed, published.motionSpeedMps) == 0 && motionEpoch == published.motionEpoch
                && published.carSignals == currentSignals && published.freshVision == freshVision
                && Float.compare(published.motionAccelMps2, motionAccel) == 0
                && published.decelLevel == deceleration && published.leadCue == cue && published.leadTrackId == trackId
                && published.limitKph == currentLimit && published.leadSource == source
                && (source == RoadFrame.NONE || (published.leadX == x && published.leadY == y))
                && java.util.Arrays.equals(published.others, others)
                && (!checkGeometry || RoadFrame.sameGeometry(published, model));
        checkGeometry = false;
        if (same) return published;

        RoadFrame out = new RoadFrame();
        out.pathX = model.pathX;
        out.pathY = model.pathY;
        out.laneX = model.laneX;
        out.laneY = model.laneY;
        out.laneProb = model.laneProb;
        out.edgeX = model.edgeX;
        out.edgeY = model.edgeY;
        out.edgeStd = model.edgeStd;
        out.freshVision = freshVision;
        out.speedKph = currentSpeed;
        out.motionSpeedMps = motionSpeed;
        out.motionEpoch = motionEpoch;
        out.carSignals = currentSignals;
        out.motionAccelMps2 = motionAccel;
        out.decelLevel = deceleration;
        out.leadCue = cue;
        out.leadTrackId = trackId;
        out.limitKph = currentLimit;
        out.leadSource = source;
        out.leadX = x;
        out.leadY = y;
        out.others = others;
        published = out;
        return published;
    }

    private static boolean fresh(long time, long now, long maxAge) {
        return time >= 0 && now >= time && now - time < maxAge;
    }

    private enum Input {
        LIVE, PRIMARY_WATCHDOG, NAVIGATION, RECORDED_PRIMARY, RECORDED_NAVIGATION;

        boolean recording() { return this == RECORDED_PRIMARY || this == RECORDED_NAVIGATION; }
        boolean navigationOnly() { return this == NAVIGATION || this == RECORDED_NAVIGATION; }
    }

    synchronized boolean accept(byte[] bytes, long now) {
        return accept(bytes, now, Input.LIVE);
    }

    // Survey-only traffic is observed even though it cannot extend the road connection watchdog.
    synchronized boolean acceptPrimary(byte[] bytes, long now) {
        return accept(bytes, now, Input.PRIMARY_WATCHDOG);
    }

    synchronized boolean acceptNavigation(byte[] bytes, long now) {
        return accept(bytes, now, Input.NAVIGATION);
    }

    synchronized boolean acceptRecording(byte[] bytes, long now, boolean navigationOnly) {
        return accept(bytes, now, navigationOnly ? Input.RECORDED_NAVIGATION : Input.RECORDED_PRIMARY);
    }

    // CVR1 is a TMR export format. Only its two navigation services carry a bounded count.
    static boolean validRecordedCount(int service, int count) {
        return (service == 5 || service == 21) && count != 1
                && count >= 0 && count <= (service == 21 ? CompactNavigation.MAX_ROUTE_POINTS : 255);
    }

    private boolean accept(byte[] bytes, long now, Input input) {
        if (bytes.length < 5 || bytes.length > MAX_MESSAGE) return false;
        ByteBuffer packet = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        try {
            if (!hasMagic(packet, 'B')) return readRecord(packet, now, input);
            if (input.recording()) {
                boolean recognised = false;
                for (ByteBuffer record : recordedLeaves(bytes)) {
                    recognised |= readFramedRecord(record, now, input);
                }
                return recognised;
            }
            ((Buffer) packet).position(4);
            int count = unsignedShort(packet);
            if (count > MAX_BATCH_RECORDS) return false;
            // Validate the complete envelope before applying any observations.
            int records = packet.position();
            for (int i = 0; i < count; i++) {
                int length = packet.getInt();
                if (length < 0 || length > packet.remaining()) return false;
                skip(packet, length);
            }
            if (packet.hasRemaining()) return false;
            ((Buffer)packet).position(records);
            boolean recognised = false;
            for (int i = 0; i < count; i++) {
                int length = packet.getInt();
                if (length >= 8) {
                    ByteBuffer record = packet.slice().order(ByteOrder.LITTLE_ENDIAN);
                    ((Buffer) record).limit(length);
                    recognised |= readFramedRecord(record, now, input);
                }
                skip(packet, length);
            }
            return recognised && !packet.hasRemaining();
        } catch (BufferUnderflowException malformed) {
            return false;
        }
    }

    private boolean readFramedRecord(ByteBuffer record, long now, Input input) {
        if (record.remaining() < 8) return false;
        try {
            return readRecord(record, now, input);
        } catch (BufferUnderflowException malformedRecord) {
            // The envelope established this boundary, so siblings are still independently readable.
            return false;
        }
    }

    /** Replay and privacy export use the same leaf order, scope and atomic envelope validation. */
    static ArrayList<ByteBuffer> recordedLeaves(byte[] bytes) {
        ByteBuffer batch = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        if (bytes.length > MAX_MESSAGE || !hasMagic(batch, 'B')) throw new BufferUnderflowException();
        ArrayList<ByteBuffer> leaves = new ArrayList<ByteBuffer>();
        collectRecordedLeaves(batch, leaves, 1);
        return leaves;
    }

    private static void collectRecordedLeaves(ByteBuffer batch, ArrayList<ByteBuffer> leaves, int depth) {
        if (depth > MAX_RECORDED_BATCH_DEPTH || batch.remaining() < 6) throw new BufferUnderflowException();
        ((Buffer) batch).position(4);
        int count = unsignedShort(batch);
        if (count == 0 || count > MAX_BATCH_RECORDS) throw new BufferUnderflowException();
        for (int i = 0; i < count; i++) {
            int length = batch.getInt();
            if (length < 0 || length > batch.remaining()) throw new BufferUnderflowException();
            ByteBuffer child = batch.slice().order(ByteOrder.LITTLE_ENDIAN);
            ((Buffer) child).limit(length);
            skip(batch, length);
            if (hasMagic(child, 'B')) {
                collectRecordedLeaves(child, leaves, depth + 1);
            } else {
                if (leaves.size() == MAX_BATCH_RECORDS) throw new BufferUnderflowException();
                leaves.add(child);
            }
        }
        if (batch.hasRemaining()) throw new BufferUnderflowException();
    }

    private boolean readRecord(ByteBuffer in, long now, Input input) {
        boolean redacted = input.recording() && hasMagic(in, 'R');
        if ((!redacted && !hasMagic(in, 'S')) || in.remaining() < 5) return false;
        int service = in.get(4) & 255;
        if (in.remaining() < 8) {
            if (service == 13 && !input.navigationOnly()) radarTime = -1;
            return false;
        }
        int recordedCount = redacted ? in.get(5) & 255 : -1;
        if (redacted && !validRecordedCount(service, recordedCount)) return false;
        ((Buffer) in).position(8);
        if (service == 21) return navigation.read(in, now, recordedCount);
        if (input.navigationOnly()) return false;
        switch (service) {
            case 1: { // carState: vEgo, aEgo, vEgoCluster, ...
                signals = readCarSignals(in);
                signalTime = now;
                accelMps2 = Float.NaN;
                float current = in.getFloat();
                boolean continuous = fresh(speedTime, now, 1000) && validSpeed(physicalSpeed);
                boolean tunnelSpeed = current >= 0 && current <= 50;
                if (!continuous || (tunnelSpeed && physicalSpeed > 50)) motionEpoch++;
                if (tunnelSpeed) {
                    // Both endpoints are received carState measurements. A late display frame can
                    // consume the entire interval without projecting the last speed through a gap.
                    double metres = continuous && tunnelMotion != null
                            ? tunnelMotion.metres + (physicalSpeed + current) * .0005 * (now-speedTime) : 0;
                    tunnelMotion = new Scenery.Odometry(motionEpoch, current, metres);
                } else tunnelMotion = null;
                physicalSpeed = validSpeed(current) ? current : Float.NaN;
                float acceleration = in.remaining() >= 4 ? in.getFloat() : Float.NaN;
                if(in.remaining()>0 && in.remaining()<4) acceleration=Float.NaN;
                if (in.remaining() >= 4) {
                    float cluster = in.getFloat();
                    if (validSpeed(cluster) && cluster > 0.05f) current = cluster;
                }
                speed = validSpeed(current) ? Math.round(current * 3.6f) : -1;
                accelMps2 = acceleration >= -15f && acceleration <= 15f ? acceleration : Float.NaN;
                decelLevel = RoadFrame.decelerationBand(acceleration);
                speedTime = now;
                return true;
            }
            case 5: { // carrotMan: activeCarrot, nRoadLimitSpeed, GRT guidance relay, ...
                roadLimit = carrotMan.read(in, now, recordedCount);
                limitTime = now;
                return true;
            }
            case 6: case 7: case 8: case 20:
                return in.get(5) == 0 && survey.observe(service, in, now) && input != Input.PRIMARY_WATCHDOG;
            case 9: {
                if (in.remaining() < 8) throw new BufferUnderflowException();
                long frameId = in.getInt(in.position()) & 0xffffffffL;
                RoadFrame next = readModel(in, hasRoad(now) ? model : EMPTY);
                model = hasGeometry(next) ? next : null;
                if (model == null) {
                    published = null;
                    observedModelAt = -1;
                } else if (frameId != modelFrameId) {
                    observedModelAt = now;
                }
                modelFrameId = frameId;
                modelTime = now;
                checkGeometry = true;
                return true;
            }
            case 13: {
                // The first 42 bytes are also present on older senders. Keep their position,
                // but trust FCW, TTC and track ID only after validating the entire newer layout.
                if (in.remaining() < 42) {
                    radarTime = -1;
                    radarLead.clear();
                    return false;
                }
                int start = in.position();
                float x = in.getFloat(start), y = in.getFloat(start + 4);
                boolean valid = in.get(start + 41) == 1 && validLead(x, y);
                radarX = valid ? x : Float.NaN;
                radarY = valid ? y : Float.NaN;
                float[] others = RadarTargets.others(in, radarX, radarY, radarLead);
                if (!java.util.Arrays.equals(others, radarOthers)) radarOthers = others;
                radarTime = now;
                return true;
            }
            default:
                return false;
        }
    }

    // Offsets from the first payload byte, excluding the 8-byte CVS1 header.
    // docs/car-state.md pins the writer. Absolute reads preserve the legacy speed cursor.
    private static int readCarSignals(ByteBuffer in) {
        if (in.remaining() != CAR_STATE_PAYLOAD_BYTES) return SIGNALS_UNSUPPORTED;
        int start = in.position();
        int brake = in.get(start + 31) & 0xff;
        int blindLeft = in.get(start + 32) & 0xff;
        int blindRight = in.get(start + 33) & 0xff;
        int blinkLeft = in.get(start + 39) & 0xff;
        int blinkRight = in.get(start + 40) & 0xff;
        if ((brake | blindLeft | blindRight | blinkLeft | blinkRight) > 1) return SIGNALS_UNSUPPORTED;
        return brake * RoadFrame.BRAKE_LIGHTS | blindLeft * RoadFrame.BLIND_LEFT
                | blindRight * RoadFrame.BLIND_RIGHT | blinkLeft * RoadFrame.BLINK_LEFT
                | blinkRight * RoadFrame.BLINK_RIGHT;
    }

    private static RoadFrame readModel(ByteBuffer in, RoadFrame previous) {
        skip(in, 8); // frameId and frameIdExtra
        RoadFrame next = new RoadFrame();
        float[][] path = line(in, previous.pathX, previous.pathY);
        next.pathX = path[0];
        next.pathY = path[1];
        if (in.hasRemaining()) skipList(in, 2); // velocity.x
        if (in.hasRemaining()) {
            int count = in.get() & 255;
            if (count > 16) throw new BufferUnderflowException();
            next.laneX = new float[count][];
            next.laneY = new float[count][];
            for (int i = 0; i < count; i++) {
                float[] oldX = i < previous.laneX.length ? previous.laneX[i] : null;
                float[] oldY = i < previous.laneY.length ? previous.laneY[i] : null;
                float[][] lane = line(in, oldX, oldY);
                next.laneX[i] = lane[0];
                next.laneY[i] = lane[1];
            }
        }
        if (in.hasRemaining()) {
            next.laneProb = readValues(in, Axis.CONFIDENCE, previous.laneProb);
        }
        if (in.hasRemaining()) {
            int edges = in.get() & 255;
            if (edges > 16) throw new BufferUnderflowException();
            next.edgeX = new float[edges][];
            next.edgeY = new float[edges][];
            for (int i = 0; i < edges; i++) {
                float[] oldX = i < previous.edgeX.length ? previous.edgeX[i] : null;
                float[] oldY = i < previous.edgeY.length ? previous.edgeY[i] : null;
                float[][] edge = line(in, oldX, oldY);
                next.edgeX[i] = edge[0];
                next.edgeY[i] = edge[1];
            }
        }
        if (in.hasRemaining()) next.edgeStd = readValues(in, Axis.EDGE_STD, previous.edgeStd);
        if (in.hasRemaining() && (in.get() & 255) > 0) {
            // leadsV3[0] is the in-path model hypothesis. Never invent a lead.
            float probability = in.getFloat();
            int countX = checkedListSize(in, 2);
            float x = countX == 0 ? Float.NaN : unsignedShort(in) / 100f - RADAR_TO_CAMERA;
            if (countX > 0) skip(in, (countX - 1) * 2);
            int countY = checkedListSize(in, 4);
            float y = countY == 0 ? Float.NaN : -in.getFloat();
            if (probability >= 0.5f && probability <= 1 && validLead(x, y)) {
                next.leadX = x;
                next.leadY = y;
            }
        }
        return next;
    }

    private static boolean hasGeometry(RoadFrame frame) {
        if (usableLine(frame.pathX)) return true;
        int count = Math.min(frame.laneX.length, frame.laneProb.length);
        for (int i = 0; i < count; i++) {
            if (frame.laneProb[i] >= 0.5f && usableLine(frame.laneX[i])) return true;
        }
        return false;
    }

    private static boolean usableLine(float[] x) {
        return x.length >= 2 && x[x.length - 1] > 0 && x[x.length - 1] > x[0];
    }

    private enum Axis { FORWARD, LEFT, CONFIDENCE, EDGE_STD }

    private static float[][] line(ByteBuffer in, float[] oldX, float[] oldY) {
        float[] x = readValues(in, Axis.FORWARD, oldX);
        float[] y = readValues(in, Axis.LEFT, oldY);
        skipList(in, 2); // z
        if (x.length != y.length) return new float[][] { EMPTY.pathX, EMPTY.pathY };
        return new float[][] { x, y };
    }

    /** Decode directly against the previous immutable samples. An unchanged vector is shared. */
    private static float[] readValues(ByteBuffer in, Axis axis, float[] previous) {
        int count = checkedListSize(in, axis == Axis.FORWARD || axis == Axis.LEFT ? 2 : 4);
        float[] values = previous != null && previous.length == count ? previous : new float[count];
        for (int i = 0; i < count; i++) {
            float value;
            if (axis == Axis.FORWARD) value = unsignedShort(in) / 100f - RADAR_TO_CAMERA;
            else if (axis == Axis.LEFT) value = -in.getShort() / 1000f; // Native model Y is right-positive.
            else {
                value = in.getFloat();
                if (axis == Axis.EDGE_STD) {
                    if (!(value >= 0)) value = Float.POSITIVE_INFINITY;
                } else if (!(value >= 0 && value <= 1)) value = 0;
            }
            if (values[i] == value) continue;
            if (values == previous) values = previous.clone();
            values[i] = value;
        }
        return values;
    }

    private static boolean validSpeed(float metresPerSecond) {
        return metresPerSecond >= 0 && metresPerSecond < 100;
    }

    private static boolean validLead(float x, float y) {
        return x > 0 && x <= 200 && Math.abs(y) <= 35;
    }

    private static boolean hasMagic(ByteBuffer in, char kind) {
        return in.limit() >= 4 && in.get(0) == 'C' && in.get(1) == 'V'
                && in.get(2) == kind && in.get(3) == '1';
    }

    private static int unsignedShort(ByteBuffer in) {
        return in.getShort() & 65535;
    }

    private static int checkedListSize(ByteBuffer in, int width) {
        int size = unsignedShort(in);
        if (size > MAX_POINTS || size * width > in.remaining()) throw new BufferUnderflowException();
        return size;
    }

    private static void skipList(ByteBuffer in, int width) {
        skip(in, checkedListSize(in, width) * width);
    }

    private static void skip(ByteBuffer in, int bytes) {
        if (bytes < 0 || bytes > in.remaining()) throw new BufferUnderflowException();
        ((Buffer) in).position(in.position() + bytes);
    }
}
