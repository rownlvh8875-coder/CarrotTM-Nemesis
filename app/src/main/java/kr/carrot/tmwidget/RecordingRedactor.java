package kr.carrot.tmwidget;

import java.io.ByteArrayOutputStream;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.util.ArrayList;

/** Export-only recognizer of the complete dee6cc5 compact wire layouts. Live parsers accept prefixes. */
final class RecordingRedactor {
    private static final int MAX_BYTES = DriveLog.MAX_PAYLOAD;
    private static final int MAX_RECORDS = 256;
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private final ArrayList<String> sessionIds = new ArrayList<String>();
    private final ArrayList<String> aliases = new ArrayList<String>();
    private long nextAlias;
    long dropped;

    static byte[] redact(int source, byte[] payload) {
        return new RecordingRedactor().packet(source, payload);
    }

    byte[] packet(int source, byte[] payload) {
        byte[] clean = null;
        if (payload != null && payload.length <= MAX_BYTES) {
            try {
                switch (source) {
                    case DriveLog.PRIMARY: case DriveLog.NAV:
                        clean = compact(source, payload); break;
                    case DriveLog.PERF: clean = performance(payload); break;
                    case DriveLog.PRIMARY_RESET: case DriveLog.NAV_RESET: case DriveLog.GRT_RESET:
                        if (payload.length == 0) clean = new byte[0];
                        break;
                    case DriveLog.GRT: case DriveLog.GRT_FALLBACK:
                        clean = BridgeStatusRedactor.redact(payload); break;
                    default: break;
                }
            } catch (BufferUnderflowException malformed) {
                // Declared field lengths, discriminators and exact end-of-record are all mandatory.
            }
        }
        if (clean == null) dropped++;
        return clean;
    }

    private byte[] compact(int source, byte[] data) {
        Cursor c = new Cursor(data, 0, data.length);
        if (!c.magic('B')) return record(source, c);
        // Validate the entire batch envelope before using children. Nested batches are flattened
        // because the production receiver understands only direct CVS1 children of CVB1.
        ArrayList<Cursor> leaves = new ArrayList<Cursor>();
        unpack(c, leaves, 0);
        ArrayList<byte[]> valid = new ArrayList<byte[]>();
        for (Cursor leaf : leaves) {
            byte[] clean = null;
            try { clean = record(source, leaf); }
            catch (BufferUnderflowException malformed) { /* omit this framed record */ }
            if (clean != null) valid.add(clean);
        }
        if (valid.isEmpty()) {
            dropped += leaves.size() - 1; // packet() counts the final missing frame
            return null;
        }
        int total = 6;
        for (byte[] item : valid) total += 4 + item.length;
        require(total <= MAX_BYTES);
        dropped += leaves.size() - valid.size();
        ByteArrayOutputStream batch = new ByteArrayOutputStream(total);
        batch.write('C'); batch.write('V'); batch.write('B'); batch.write('1');
        little(batch, valid.size(), 2);
        for (byte[] item : valid) {
            little(batch, item.length, 4);
            batch.write(item, 0, item.length);
        }
        return batch.toByteArray();
    }

    private static void unpack(Cursor c, ArrayList<Cursor> leaves, int depth) {
        require(depth < 4);
        c.advance(4);
        int count = c.read(2);
        require(count > 0 && count <= MAX_RECORDS);
        for (int i = 0; i < count; i++) {
            int length = c.read(4);
            require(length >= 6 && length <= c.end - c.at);
            Cursor child = new Cursor(c.data, c.at, c.at + length);
            c.advance(length);
            if (child.magic('B')) unpack(child, leaves, depth + 1);
            else {
                require(leaves.size() < MAX_RECORDS);
                leaves.add(child);
            }
        }
        require(c.at == c.end);
    }

    private byte[] record(int source, Cursor c) {
        boolean redacted = c.redacted;
        if (!redacted && !c.magic('S')) return null;
        c.keep(4);
        int service = c.number(1);
        int count = c.number(1);
        require(redacted ? CompactParser.validRecordedCount(service, count) : count == 0);
        c.keep(2); // sequence
        if (source == DriveLog.NAV && service != 21) return null;
        switch (service) {
            case 1: car(c); break;
            case 5: count = carrotMan(c, redacted ? count : -1); break;
            case 6: case 7: case 8: case 20: survey(service, c); break;
            case 9: model(c); break;
            case 13: radar(c); break;
            case 21: count = navigation(c, redacted ? count : -1); break;
            default: return null;
        }
        require(c.at == c.end);
        byte[] result = c.out.toByteArray();
        if (service == 5 || service == 21) {
            result[2] = 'R'; // TMR-only CVR1, with empty route fields in the scrubbed CVS1 layout
            result[5] = (byte) count;
        }
        return result;
    }

    private static void car(Cursor c) {
        c.keep(20); c.flag(); c.keep(10);
        c.flag(); c.flag(); c.flag();
        c.keep(4); require(c.number(1) <= 9); // gear enum
        c.flag(); c.flag(); c.keep(24); c.flag(); c.flag();
    }

    private static int carrotMan(Cursor c, int recordedCount) {
        c.keep(36); // control, limits, maneuver and countdown
        c.blankText(256); c.blankText(1024); c.blankText(1024); // ATC, road, TBT
        c.keep(4); c.zero(12); // desired speed; latitude, longitude, heading
        c.keep(16); // speed, traffic state, distance and time
        c.blankText(1024); // SDI description
        int length = c.read(2);
        require(recordedCount < 0 || length == 0);
        c.advance(length);
        int points = recordedCount >= 0 ? recordedCount : CarrotManNav.points(new String(c.data, c.at - length, length, UTF8));
        little(c.out, 0, 2); // naviPaths
        c.blankText(65535); // desiredSource
        c.flag(); c.keep(4); c.flag(); c.flag(); c.keep(4); c.flag(); c.keep(6);
        return points;
    }

    private static void survey(int service, Cursor c) {
        require(CompactSurvey.validPayload(service, c.data, c.at, c.end));
        // Consume only pinned fields even if the live schema later accepts appended bytes.
        switch (service) {
            case 6: // selfdriveState
                c.keep(4); // enabled, personality, alert status and size
                c.blankText(65535); c.blankText(65535); c.blankText(65535); // type, text 1 and 2
                break;
            case 7: // gpsLocationExternal
                c.zero(16); c.keep(4); c.zero(4); // lat/lon, speed, absolute bearing
                c.keep(9); // bearing accuracy, speed accuracy, hasFix
                c.zero(8); c.keep(16); // altitude, horizontal/vertical accuracy, UTC timestamp
                break;
            case 8: // longitudinalPlan
                for (int i = 0; i < 3; i++) c.vector(4, 1); // first acceleration, speed and jerk
                c.keep(25); // tFollow through cruiseTarget (including one-byte source enum)
                break;
            case 20: // livePose
                c.zero(12); c.keep(13); // absolute NED orientation, its deviations and validity
                c.keep(75); // velocity, acceleration and angular velocity in the device frame
                c.keep(11); // health flags and monotonic timestamp
                break;
        }
    }

    private static void model(Cursor c) {
        c.keep(8); xyz(c); c.vector(2, 512); // frame IDs, ego-relative model path and velocity
        int lanes = c.number(1); require(lanes <= 16);
        for (int i = 0; i < lanes; i++) xyz(c);
        c.vector(4, 512);
        int edges = c.number(1); require(edges <= 16);
        for (int i = 0; i < edges; i++) xyz(c);
        c.vector(4, 512);
        int leads = c.number(1);
        for (int i = 0; i < leads; i++) {
            c.keep(4); c.vector(2, 512); c.vector(4, 1); c.vector(4, 1);
        }
        c.vector(4, 512); c.keep(12); // lane line stds, frame age, drops and execution time
    }

    private static void xyz(Cursor c) {
        c.vector(2, 512); c.vector(2, 512); c.vector(2, 512);
    }

    private static void radar(Cursor c) {
        for (int i = 0; i < 4; i++) radarLead(c);
        for (int i = 0; i < 6; i++) {
            int count = c.number(1);
            for (int j = 0; j < count; j++) radarLead(c);
        }
    }

    private static void radarLead(Cursor c) {
        c.keep(40); c.flag(); c.flag(); c.keep(8); c.flag(); c.keep(12);
    }

    private int navigation(Cursor c, int recordedCount) {
        require(c.number(2) == 1);
        require(c.longNumber() >= 0); // generation
        int length = c.read(2);
        require(length <= 128);
        int start = c.at;
        c.advance(length);
        String id = new String(c.data, start, length, UTF8);
        int known = sessionIds.indexOf(id);
        String label = id.isEmpty() ? "" : known >= 0 ? aliases.get(known) : Long.toString(nextAlias + 1);
        byte[] alias = label.getBytes(UTF8);
        little(c.out, alias.length, 2);
        c.out.write(alias, 0, alias.length);
        require(c.longNumber() > 0); // publish monotonic time
        boolean online = c.flag();
        require(!online || !id.isEmpty());
        c.flag(); c.zero(20); c.keep(4); c.blankText(1024); // vehicle lat/lon/heading, speed, road
        for (int i = 0; i < 2; i++) {
            c.flag(); c.keep(12); c.blankText(1024); c.blankText(2048);
            c.flag(); c.zero(16); // current/next maneuver lat/lon
        }
        lane(c);
        int ahead = c.number(1);
        for (int i = 0; i < ahead; i++) lane(c);
        c.flag(); c.keep(2); // road limit
        for (int i = 0; i < 2; i++) { c.flag(); c.keep(24); } // primary/secondary SDI
        c.flag(); c.flag(); c.keep(22); c.flag(); c.flag(); // section speed
        c.flag(); c.keep(4);
        for (int i = 0; i < 5; i++) { c.flag(); c.flag(); c.keep(2); } // signal lamps
        c.flag(); c.keep(2); c.flag(); c.keep(8); // counter, junction
        boolean routeIndicated = c.flag();
        c.keep(16); // route distance/time/moved/total
        int count = c.read(1);
        require(count <= CompactNavigation.MAX_ROUTE_POINTS && (recordedCount < 0 || count == 0));
        int routeBytes = count == 0 ? 0 : 16 + 8 * (count - 1);
        c.advance(routeBytes);
        int points = recordedCount >= 0 ? recordedCount : CompactNavigation.routePoints(
                ByteBuffer.wrap(c.data, c.at - routeBytes, routeBytes).order(ByteOrder.LITTLE_ENDIAN), count);
        c.out.write(0); // no absolute anchor or relative offsets
        boolean guidance = c.flag(), offRoute = c.flag(), routePresent = c.flag();
        require(c.at == c.end);
        // Only accepted records consume an alias. Keep the current and four retired sessions.
        if (!id.isEmpty() && known < 0) {
            if (sessionIds.size() == 5) { sessionIds.remove(0); aliases.remove(0); }
            sessionIds.add(id);
            aliases.add(label);
            nextAlias++;
        }
        return online && routeIndicated && guidance && !offRoute && routePresent ? points : 0;
    }

    private static void lane(Cursor c) {
        c.flag(); c.keep(6); c.flag(); c.vector(2, 65535);
    }

    private static byte[] performance(byte[] data) {
        if (data.length != 88) return null;
        ByteBuffer in = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int version = in.getInt(), frames = in.getInt(), intervals = in.getInt(), fps = in.getInt();
        if (version != 1 || frames < 1 || frames > 1000000 || intervals < 0 || intervals > frames
                || fps < 0 || fps > 1000000 || (intervals == 0 && fps != 0)) return null;
        for (int i = 0; i < 6; i++) {
            int avg = in.getInt(), p95 = in.getInt(), max = in.getInt();
            if (avg < 0 || p95 < 0 || avg > max || p95 > max || max > 1000000000
                    || (i == 0 && intervals == 0 && max != 0)) return null;
        }
        return data.clone();
    }

    private static void require(boolean condition) {
        if (!condition) throw new BufferUnderflowException();
    }

    private static void little(ByteArrayOutputStream out, int value, int bytes) {
        for (int i = 0; i < bytes; i++) out.write(value >>> (i * 8));
    }

    private static final class Cursor {
        final byte[] data;
        final int end;
        final boolean redacted;
        final ByteArrayOutputStream out = new ByteArrayOutputStream();
        int at;
        Cursor(byte[] data, int start, int end) {
            this.data = data; this.at = start; this.end = end;
            redacted = magic('R');
        }

        boolean magic(char kind) {
            return end-at >= 4 && data[at] == 'C' && data[at+1] == 'V'
                    && data[at+2] == kind && data[at+3] == '1';
        }
        void advance(int length) { require(length >= 0 && length <= end - at); at += length; }
        void keep(int length) { advance(length); out.write(data, at - length, length); }
        void zero(int length) {
            advance(length);
            for (int i = at - length; i < at; i++) {
                require(!redacted || data[i] == 0);
                out.write(0);
            }
        }
        int read(int width) {
            advance(width);
            int value = 0;
            for (int i = 0; i < width; i++) value |= (data[at-width+i] & 255) << (i*8);
            return value;
        }
        int number(int width) { int value = read(width); little(out, value, width); return value; }
        long longNumber() {
            long low = number(4) & 0xffffffffL;
            return low | ((long) number(4) << 32);
        }
        boolean flag() {
            int value = number(1);
            require(value <= 1);
            return value == 1;
        }
        void blankText(int limit) {
            int length = read(2);
            require(length <= limit && (!redacted || length == 0));
            advance(length);
            little(out, 0, 2);
        }
        void vector(int width, int max) { int count = number(2); require(count <= max); keep(count * width); }
    }
}
