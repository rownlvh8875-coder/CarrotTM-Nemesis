package kr.carrot.tmwidget;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.Closeable;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Locale;

/** Single writer. Every segment is independently readable. Saved directories never enter this ring. */
final class DriveRing implements Closeable {
    static final long WINDOW = 30 * 60 * 1000L, SEGMENT_MS = 15000, SEGMENT_BYTES = 2 * 1024 * 1024;
    private static final class Segment {
        File file;
        long wall, start, last, size;
    }
    private final File dir;
    private final String version;
    private final ArrayList<Segment> segments = new ArrayList<Segment>();
    private long bytes, sequence;
    private Segment current;
    private DriveLog.Writer writer;
    private BufferedOutputStream output;

    DriveRing(File dir, String version, long mono, long wall, long limit) throws IOException {
        this.dir = dir;
        this.version = version;
        mkdir(dir);
        File[] files = segmentFiles(dir);
        for (File f : files) {
            long number = Long.parseLong(f.getName().substring(8, 24));
            sequence = Math.max(sequence, number);
            Segment entry;
            try {
                entry = inspect(f);
            } catch (IOException invalid) {
                // A torn final header has no later records to separate from the valid prefix.
                // Other corrupt segments break continuity; retain only history newer than the gap.
                if (!(invalid instanceof EOFException) || !f.equals(files[files.length - 1])) clear();
                remove(f);
                continue;
            }
            if (entry == null) { remove(f); continue; }
            if (!segments.isEmpty() && last().last > entry.start) clear();
            segments.add(entry);
            bytes += entry.size;
        }
        // A changed boot or corrected wall clock makes the old monotonic axis ambiguous.
        if (!segments.isEmpty() && (mono < last().last || Math.abs((wall - mono) - (last().wall - last().start)) > 3000))
            clear();
        trim(mono, limit);
    }

    private Segment last() { return segments.get(segments.size()-1); }
    long bytes() { return bytes; }
    long durationMs() { return segments.isEmpty() ? 0 : last().last - segments.get(0).start; }

    static void mkdir(File dir) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create recording directory");
    }

    static File[] segmentFiles(File dir) throws IOException {
        File[] files = dir.listFiles(new java.io.FilenameFilter() {
            public boolean accept(File parent, String name) { return name.matches("segment-[0-9]{16}\\.tmr"); }
        });
        if (files == null) throw new IOException("Cannot list recording segments");
        Arrays.sort(files);
        return files;
    }

    private static final class Counted extends FilterInputStream {
        long position;
        Counted(InputStream in) { super(in); }
        @Override public int read() throws IOException {
            int value = super.read();
            if (value >= 0) position++;
            return value;
        }
        @Override public int read(byte[] data, int offset, int length) throws IOException {
            int count = super.read(data, offset, length);
            if (count > 0) position += count;
            return count;
        }
    }

    private static Segment inspect(File file) throws IOException {
        if (file.length() > SEGMENT_BYTES + DriveLog.MAX_PAYLOAD) throw new IOException("Oversized segment");
        Segment segment = new Segment();
        segment.file = file;
        try (Counted input = new Counted(new BufferedInputStream(new FileInputStream(file)));
             DriveLog.Reader reader = new DriveLog.Reader(input)) {
            segment.wall = reader.wallStartMs;
            segment.start = reader.monotonicStartMs;
            DriveLog.Record record;
            try {
                while ((record = reader.next()) != null) {
                    segment.last = segment.start + record.deltaMs;
                    segment.size = input.position;
                }
            } catch (EOFException interruptedAppend) {
                // A power loss can leave a partial final write. Restore the last complete boundary.
                if (segment.size > 0) {
                    try (RandomAccessFile repair = new RandomAccessFile(file, "rw")) { repair.setLength(segment.size); }
                }
            }
        }
        return segment.size == 0 ? null : segment;
    }

    void append(long mono, long wall, int source, byte[] data, long cap) throws IOException {
        long recordBytes = DriveLog.RECORD_HEADER + data.length;
        if (recordBytes + DriveLog.HEADER + 255 > cap) throw new IOException("Record exceeds storage limit");
        if (current != null && (mono < current.last || mono - current.start >= SEGMENT_MS
                || current.size + recordBytes > Math.min(SEGMENT_BYTES, cap)
                || Math.abs(wall - current.wall - (mono - current.start)) > clockTolerance(source))) close();
        if (!segments.isEmpty() && mono < last().last) clear();
        trim(mono, cap - recordBytes - (current == null ? DriveLog.HEADER + 255 : 0));
        try {
            if (current == null) {
                // The trim above may have rotated the previous writer.
                trim(mono, cap - recordBytes - DriveLog.HEADER - 255);
                Segment segment = new Segment();
                segment.file = new File(dir, String.format(Locale.US, "segment-%016d.tmr", ++sequence));
                segment.start = segment.last = mono;
                segment.wall = wall;
                if (!segment.file.createNewFile()) throw new IOException("Recording segment collision");
                current = segment;
                segments.add(segment);
                output = new BufferedOutputStream(new FileOutputStream(segment.file));
                writer = new DriveLog.Writer(output, version, wall, mono);
                output.flush();
                segment.size = segment.file.length();
                bytes += segment.size;
            }
            writer.write(mono - current.start, source, data);
            output.flush();
            current.size += recordBytes;
            current.last = mono;
            bytes += recordBytes;
        } catch (IOException failure) {
            // Drop any torn active segment and free an older segment on a full volume.
            discardCurrent();
            if (!segments.isEmpty() && dir.getUsableSpace() < SEGMENT_BYTES) evict();
            throw failure;
        }
    }

    // GRT freshness compares exact status-file epoch times against this reconstructed wall clock.
    private static int clockTolerance(int source) {
        return source == DriveLog.GRT || source == DriveLog.GRT_FALLBACK ? 0 : 100;
    }

    void trim(long mono, long cap) throws IOException {
        while (!segments.isEmpty() && (segments.get(0).start <= mono - WINDOW || bytes > cap)) evict();
    }

    private void clear() throws IOException { while (!segments.isEmpty()) evict(); }
    private void evict() throws IOException {
        Segment first = segments.get(0);
        if (first == current) close();
        remove(first.file);
        segments.remove(0);
        bytes -= first.size;
    }

    private void discardCurrent() throws IOException {
        Segment failed = current;
        if (failed == null) return;
        try { close(); } catch (IOException ignored) { /* remove failed append below */ }
        remove(failed.file);
        segments.remove(failed);
        bytes -= failed.size;
    }

    public void close() throws IOException {
        BufferedOutputStream stream = output;
        current = null;
        output = null;
        writer = null;
        if (stream != null) stream.close();
    }

    static void remove(File f) throws IOException {
        if (f.exists() && !f.delete()) throw new IOException("Cannot remove recording file");
    }

    /** Copy the worker-owned closed prefix. A destination is published only after every copy is synced. */
    void copyTo(File dest) throws IOException {
        close();
        if (segments.isEmpty()) throw new IOException("Empty ring");
        mkdir(dest);
        if (dest.getUsableSpace() < bytes) throw new IOException("Insufficient space to preserve recording");
        byte[] buffer = new byte[65536];
        for (Segment segment : segments) {
            try (FileInputStream in = new FileInputStream(segment.file);
                 FileOutputStream out = new FileOutputStream(new File(dest, segment.file.getName()))) {
                int n;
                while ((n = in.read(buffer)) >= 0) out.write(buffer, 0, n);
                out.getFD().sync();
            }
        }
    }
}
