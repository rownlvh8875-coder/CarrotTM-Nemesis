package kr.carrot.tmwidget;

import java.io.BufferedInputStream;
import java.io.Closeable;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilenameFilter;
import java.io.IOException;
import java.io.InterruptedIOException;
import java.util.Arrays;

/** Forward-only replay of one segment or saved session. Only one packet is read ahead. */
final class ReplaySource implements Closeable {
    private final File[] segments;
    private final CompactParser parser = new CompactParser();
    private BridgeStatus.Cache bridge = new BridgeStatus.Cache();
    private final DriveFrames frames = new DriveFrames();
    private int index, signalStatus = CompactParser.SIGNALS_WAITING;
    private DriveLog.Reader reader;
    private DriveLog.Record next;
    private long sampledTime, sampledWallTime = -1;
    // Model evidence on this exact replay tick, before display hysteresis and smoothing.
    private RoadFrame sampledRaw;
    private long sampledModelTime;
    private long tunnelEventAt = -1, tunnelLossMs;
    private int tunnelState;
    private long deviceSampleAt = -1;
    private DeviceMetrics deviceSample;
    private long origin = -1, nextAt, lastAt, wallAtLast, lastSample = -1;

    ReplaySource(File input) throws IOException {
        this(segmentsOf(input));
    }

    private static File[] segmentsOf(File input) throws IOException {
        if (!input.isDirectory()) return new File[]{input};
        File[] files = input.listFiles(new FilenameFilter() {
            @Override public boolean accept(File dir, String name) { return name.endsWith(".tmr"); }
        });
        if (files == null) throw new IOException("Cannot read session directory");
        Arrays.sort(files);
        return files;
    }

    ReplaySource(File[] orderedSegments) throws IOException {
        if (orderedSegments.length == 0) throw new IOException("No .tmr segments");
        segments = orderedSegments;
        try {
            readAhead();
        } catch (IOException failure) {
            close();
            throw failure;
        }
    }

    boolean ended() { return next == null; }
    long sampledTime() { return sampledTime; }
    long sampledWallTime() { return sampledWallTime; }
    RoadFrame sampledRaw() { return sampledRaw; }
    long sampledModelTime() { return sampledModelTime; }
    long sampledModelClock() { return origin + sampledTime; }
    Scenery.Odometry sampledMotion() { return parser.tunnelMotion(sampledModelClock()); }
    float sampledYawRate() { return parser.tunnelYawRate(sampledModelClock()); }
    int signalStatus() { return signalStatus; }
    void appendSurveyCsv(StringBuilder row) { parser.appendSurveyCsv(row, origin + sampledTime); }
    void appendTunnelCsv(StringBuilder row) {
        row.append(',');
        if (tunnelEventAt == origin + sampledTime) {
            row.append(tunnelState == TunnelSignalDiagnostics.COMPLETE ? "complete"
                    : tunnelState == TunnelSignalDiagnostics.INTERRUPTED ? "interrupted" : "checkpoint");
            row.append(',').append(tunnelLossMs);
        } else row.append(',');
    }
    void appendDeviceCsv(StringBuilder row) {
        DeviceMetrics.appendCsv(row, deviceSampleAt == origin + sampledTime ? deviceSample : null);
    }
    long nextTimeMs() { return nextAt - origin; }

    /** The display samples between packets as well. Age road, radar, signals and guidance on recorded time. */
    RoadFrame frameAt(long offset) throws IOException {
        if (offset < 0 || offset < lastSample) throw new IOException("Replay clock moved backwards");
        lastSample = offset;
        long time = add(origin, offset);
        while (next != null && nextAt <= time) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException("Replay closed");
            lastAt = nextAt;
            wallAtLast = add(reader.wallStartMs, next.deltaMs);
            switch (next.source) {
                case DriveLog.PRIMARY: case DriveLog.NAV:
                    parser.acceptRecording(next.payload, lastAt, next.source == DriveLog.NAV);
                    break;
                case DriveLog.PRIMARY_RESET: parser.clear(); break;
                case DriveLog.NAV_RESET: parser.suspendNavigation(); break;
                case DriveLog.GRT_RESET: bridge = new BridgeStatus.Cache(); break;
                case DriveLog.GRT:
                    bridge.update(BridgeStatus.parse(next.payload), null, wallAtLast, lastAt);
                    break;
                case DriveLog.GRT_FALLBACK:
                    bridge.update(null, BridgeStatus.parse(next.payload), wallAtLast, lastAt);
                    break;
                case DriveLog.DEVICE_METRICS:
                    deviceSample = DeviceMetrics.decode(next.payload);
                    deviceSampleAt = lastAt;
                    break;
                case DriveLog.TUNNEL_SIGNAL:
                    long duration = TunnelSignalDiagnostics.decode(next.payload);
                    if (duration >= 0) {
                        tunnelEventAt = lastAt;
                        tunnelLossMs = duration;
                        tunnelState = next.payload[0];
                    }
                    break;
                // Performance records advance time but carry no telemetry.
            }
            readAhead();
        }
        if (ended()) time = lastAt;
        sampledTime = time - origin;
        sampledWallTime = add(wallAtLast, time - lastAt);
        signalStatus = parser.carSignalStatus(time);
        NavInfo rich = parser.navigation(time);
        frames.navigation(rich, bridge.navigation(sampledWallTime, time), parser.carrotMan(time));
        sampledRaw = parser.snapshot(time);
        sampledModelTime = parser.modelSample(time);
        return frames.frame(sampledRaw, sampledModelTime, rich, Scenery.EMPTY, time);
    }

    private void readAhead() throws IOException {
        while (true) {
            if (reader != null) {
                next = reader.next();
                if (next != null) {
                    nextAt = add(reader.monotonicStartMs, next.deltaMs);
                    if (nextAt < lastAt) throw new IOException("Out-of-order .tmr record");
                    return;
                }
                close();
            }
            if (index == segments.length) return;
            BufferedInputStream input = new BufferedInputStream(new FileInputStream(segments[index++]));
            try {
                reader = new DriveLog.Reader(input);
                if (reader.carStateBytes != CompactParser.CAR_STATE_PAYLOAD_BYTES
                        || reader.radarStructBytes != RadarTargets.STRUCT) {
                    throw new IOException("Unsupported recorded carState/radar schema");
                }
            } catch (IOException error) {
                input.close();
                throw error;
            }
            if (origin < 0) {
                origin = lastAt = reader.monotonicStartMs;
                wallAtLast = reader.wallStartMs;
            }
        }
    }

    private static long add(long start, long delta) throws IOException {
        if (start < 0 || delta < 0 || start > Long.MAX_VALUE - delta) throw new IOException("Invalid .tmr clock");
        return start + delta;
    }

    @Override public void close() throws IOException {
        if (reader != null) reader.close();
        reader = null;
    }
}
