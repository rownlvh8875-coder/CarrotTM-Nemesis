package kr.carrot.tmwidget;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.atomic.AtomicBoolean;

/** Crash-time work stays bounded. Messages, thread names, source paths and local variables are omitted. */
final class CrashJournal implements Thread.UncaughtExceptionHandler {
    static final int KEEP = 3;
    private static final int MAX_BYTES = 8192;
    private final File dir;
    private final String version;
    private final Thread.UncaughtExceptionHandler previous;
    private final AtomicBoolean handling = new AtomicBoolean();

    CrashJournal(File files, String version, Thread.UncaughtExceptionHandler previous) {
        this.dir = new File(files, "diagnostic-crashes");
        this.version = version;
        this.previous = previous;
    }

    @Override public void uncaughtException(Thread thread, Throwable error) {
        try {
            if (handling.compareAndSet(false, true)) {
                try { write(error); }
                finally { handling.set(false); }
            }
        } catch (Throwable loggingFailed) {
            // A full disk or a second OutOfMemoryError must not prevent the Android handler running.
        } finally {
            previous.uncaughtException(thread, error);
        }
    }

    private void write(Throwable error) throws IOException {
        if (!dir.mkdir() && !dir.isDirectory()) return;
        File oldest = slot(dir, 0);
        for (int i = 0; i < KEEP; i++) {
            File candidate = slot(dir, i);
            if (!candidate.exists()) { oldest = candidate; break; }
            if (candidate.lastModified() < oldest.lastModified()) oldest = candidate;
        }
        SimpleDateFormat utc = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        utc.setTimeZone(TimeZone.getTimeZone("UTC"));
        StringBuilder out = new StringBuilder(1024);
        out.append(utc.format(new Date())).append("  ").append(version).append('\n');
        for (int cause = 0; cause < 3 && error != null; cause++) {
            out.append(cause == 0 ? "Exception " : "Cause ").append(symbol(error.getClass().getName())).append('\n');
            StackTraceElement[] stack = error.getStackTrace();
            for (int i = 0; i < Math.min(stack.length, 32) && out.length() < MAX_BYTES - 512; i++) {
                StackTraceElement frame = stack[i];
                out.append("  at ").append(symbol(frame.getClassName())).append('.')
                        .append(symbol(frame.getMethodName())).append(" (").append(frame.getLineNumber()).append(")\n");
            }
            Throwable next = error.getCause();
            if (next == error || out.length() >= MAX_BYTES - 512) break;
            error = next;
        }
        File pending = new File(dir, "crash.tmp");
        try {
            try (FileOutputStream stream = new FileOutputStream(pending)) {
                stream.write(out.toString().getBytes("US-ASCII"));
                stream.getFD().sync();
            }
            if (!pending.renameTo(oldest)) throw new IOException("Cannot publish crash record");
        } finally { if (pending.exists()) pending.delete(); }
    }

    private static String symbol(String value) {
        if (value.equals("<init>") || value.equals("<clinit>")) return value;
        return value.length() <= 160 && value.matches("[A-Za-z_$][A-Za-z0-9_$.]*") ? value : "?";
    }

    private static File slot(File dir, int index) { return new File(dir, "crash-" + index + ".txt"); }

    static List<String> reports(File files) throws IOException {
        File dir = new File(files, "diagnostic-crashes");
        List<String> logs = new ArrayList<String>();
        if (!dir.exists()) return logs;
        if (!new File(files.getCanonicalFile(), dir.getName()).equals(dir.getCanonicalFile())) throw new IOException("Unexpected crash directory");
        for (int i = 0; i < KEEP; i++) {
            File saved = slot(dir, i);
            if (!saved.exists()) continue;
            DiagnosticsZip.requireDirectFile(dir, saved);
            long size = saved.length();
            if (size <= 0 || size > MAX_BYTES) throw new IOException("Invalid crash record size");
            try (DataInputStream in = new DataInputStream(new FileInputStream(saved))) {
                byte[] data = new byte[(int) size];
                in.readFully(data);
                logs.add(new String(data, "US-ASCII"));
            }
        }
        Collections.sort(logs, Collections.reverseOrder()); // ISO-8601 UTC header.
        return logs;
    }
}
