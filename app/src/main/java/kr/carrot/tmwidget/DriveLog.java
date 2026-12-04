package kr.carrot.tmwidget;

import java.io.Closeable;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;

/** One versioned little-endian segment. Payloads are unchanged complete socket messages or status files. */
public final class DriveLog {
    public static final int PRIMARY = 1, NAV = 2, PERF = 3, PRIMARY_RESET = 4, NAV_RESET = 5,
            GRT = 6, GRT_FALLBACK = 7, GRT_RESET = 8, TUNNEL_SIGNAL = 9, DEVICE_METRICS = 10,
            PERF_FULLSCREEN = 11, PERF_PREVIEW = 12, HD_LANES = 15;
    public static final int MAX_PAYLOAD = 512 * 1024;
    static final int HEADER = 30, RECORD_HEADER = 9;
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private DriveLog() {}

    public static final class Record {
        public final long deltaMs;
        public final int source;
        public final byte[] payload;
        Record(long deltaMs, int source, byte[] payload) {
            this.deltaMs = deltaMs;
            this.source = source;
            this.payload = payload;
        }
    }

    public static final class Reader implements Closeable {
        private final DataInputStream in;
        public final long wallStartMs, monotonicStartMs;
        public final int carStateBytes, radarStructBytes;
        public final String appVersion;
        private long lastDelta;
        public Reader(InputStream input) throws IOException {
            in = new DataInputStream(input);
            if (in.readInt() != 0x544d5231 || readLE(in, 2) != 1) throw new IOException("Invalid TMR1 header");
            int header = (int) readLE(in, 2);
            wallStartMs = readLE(in, 8);
            monotonicStartMs = readLE(in, 8);
            carStateBytes = (int) readLE(in, 2);
            radarStructBytes = (int) readLE(in, 2);
            int size = (int) readLE(in, 2);
            if (size > 255 || header != HEADER + size || wallStartMs < 0 || monotonicStartMs < 0)
                throw new IOException("Invalid TMR1 metadata");
            byte[] version = new byte[size];
            in.readFully(version);
            appVersion = new String(version, UTF8);
        }
        public Record next() throws IOException {
            int low = in.read();
            if (low < 0) return null;
            long delta = low | readLE(in, 3) << 8;
            int source = in.readUnsignedByte();
            long length = readLE(in, 4);
            check(delta, lastDelta, wallStartMs, monotonicStartMs, source, length);
            byte[] data = new byte[(int)length];
            in.readFully(data);
            lastDelta = delta;
            return new Record(delta, source, data);
        }
        public void close() throws IOException { in.close(); }
    }

    public static final class Writer implements Closeable {
        private final OutputStream out;
        private final long wall, mono;
        private long lastDelta;
        public Writer(OutputStream out, String appVersion, long wallStartMs, long monotonicStartMs) throws IOException {
            this.out = out;
            this.wall = wallStartMs;
            this.mono = monotonicStartMs;
            byte[] version = appVersion.getBytes(UTF8);
            if (wall < 0 || mono < 0 || version.length > 255) throw new IOException("Invalid TMR1 metadata");
            out.write(new byte[]{'T', 'M', 'R', '1'});
            put(out, 1, 2);
            put(out, HEADER + version.length, 2);
            put(out, wall, 8);
            put(out, mono, 8);
            put(out, 67, 2);
            put(out, 63, 2);
            put(out, version.length, 2);
            out.write(version);
        }
        public void write(long deltaMs, int source, byte[] payload) throws IOException {
            check(deltaMs, lastDelta, wall, mono, source, payload.length);
            put(out, deltaMs, 4);
            out.write(source);
            put(out, payload.length, 4);
            out.write(payload);
            lastDelta = deltaMs;
        }
        public void close() throws IOException { out.close(); }
    }

    private static void check(long delta, long prior, long wall, long mono, int source, long length) throws IOException {
        if (delta < prior || delta > 0xffffffffL || wall > Long.MAX_VALUE - delta || mono > Long.MAX_VALUE - delta
                || source < 1 || source > 255 || length < 0 || length > MAX_PAYLOAD
                || ((source == GRT || source == GRT_FALLBACK) && length > 65536)
                || ((source == PRIMARY_RESET || source == NAV_RESET || source == GRT_RESET) && length != 0))
            throw new IOException("Invalid TMR1 record");
    }
    private static long readLE(DataInputStream in, int bytes) throws IOException {
        long value = 0;
        for (int i = 0; i < bytes; i++) value |= (long)in.readUnsignedByte() << (8*i);
        return value;
    }
    private static void put(OutputStream out, long value, int bytes) throws IOException {
        for (int i = 0; i < bytes; i++) out.write((int)(value >>> (8*i)) & 255);
    }
}
