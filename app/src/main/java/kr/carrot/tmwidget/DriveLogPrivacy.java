package kr.carrot.tmwidget;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Converts one validated TMR segment at a time, preserving the caller's ZIP entry stream. */
final class DriveLogPrivacy {
    private final RecordingRedactor redactor = new RecordingRedactor();

    static int write(File source, OutputStream output) throws IOException {
        return new DriveLogPrivacy().writeSegment(source, output);
    }

    int writeSegment(File source, OutputStream entry) throws IOException {
        long before = redactor.dropped;
        try (BufferedInputStream file = new BufferedInputStream(new FileInputStream(source));
             DriveLog.Reader in = new DriveLog.Reader(file)) {
            if (in.carStateBytes != 67 || in.radarStructBytes != 63)
                throw new IOException("Unknown compact schema in TMR1 header");
            // Header appVersion is free-form UTF-8. A plain release triple is the app's manifest
            // version convention. Other labels can contain host, address or other arbitrary text.
            String version = in.appVersion.matches("[0-9]{1,2}\\.[0-9]{1,2}\\.[0-9]{1,2}")
                    ? in.appVersion : "redacted";
            // Preserve both clocks for GRT freshness checks and multi-segment replay.
            try (DriveLog.Writer out = new DriveLog.Writer(new FilterOutputStream(entry) {
                @Override public void close() throws IOException { flush(); }
                @Override public void write(byte[] b, int offset, int length) throws IOException {
                    out.write(b, offset, length);
                }
            }, version, in.wallStartMs, in.monotonicStartMs)) {
                DriveLog.Record record;
                while ((record = in.next()) != null) {
                    byte[] clean = redactor.packet(record.source, record.payload);
                    if (clean != null) out.write(record.deltaMs, record.source, clean);
                }
            }
        }
        return (int) Math.min(Integer.MAX_VALUE, redactor.dropped - before);
    }
}
