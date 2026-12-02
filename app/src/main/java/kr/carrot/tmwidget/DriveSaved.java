package kr.carrot.tmwidget;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;

/** Private, immutable snapshots. The highest published id is the selected saved drive. */
final class DriveSaved {
    private static final HashMap<File,Integer> readers = new HashMap<File,Integer>();
    private final File dir;
    DriveSaved(File dir) { this.dir = dir; }

    private File[] all() throws IOException {
        DriveRing.mkdir(dir);
        File[] files = dir.listFiles(new java.io.FileFilter() {
            public boolean accept(File f) { return f.isDirectory() && f.getName().matches("session-[0-9]{16}"); }
        });
        if (files == null) throw new IOException("Cannot list saved sessions");
        Arrays.sort(files, Collections.reverseOrder());
        return files;
    }

    File[] sessions() throws IOException {
        synchronized (readers) {
            File[] files = all();
            return files.length <= 1 ? files : new File[]{files[0]};
        }
    }

    File[] acquire(File session) throws IOException {
        synchronized (readers) {
            File[] files = sessions();
            if (files.length == 0 || !files[0].equals(session)) throw new IOException("Saved session unavailable");
            File[] segments = DriveRing.segmentFiles(session);
            if (segments.length == 0) throw new IOException("Saved session empty");
            Integer refs = readers.get(session);
            readers.put(session, refs == null ? 1 : refs + 1);
            return segments;
        }
    }
    static void release(File session) {
        synchronized (readers) {
            Integer refs = readers.get(session);
            if (refs != null && refs == 1) readers.remove(session);
            else if (refs != null) readers.put(session, refs-1);
        }
    }

    private static void erase(File f) throws IOException {
        if (!f.exists()) return;
        File[] children = f.listFiles();
        if (children == null) throw new IOException("Cannot list saved directory");
        for (File child : children) DriveRing.remove(child);
        DriveRing.remove(f);
    }

    void recover() throws IOException {
        synchronized (readers) {
            File[] files = all();
            for (int i = 1; i < files.length; i++) if (!readers.containsKey(files[i])) erase(files[i]);
        }
        erase(new File(dir, ".pending"));
    }

    long bytes() throws IOException {
        File[] sessions = sessions();
        long total = 0;
        if (sessions.length > 0) for (File f : DriveRing.segmentFiles(sessions[0])) total += f.length();
        return total;
    }

    static final class Busy extends IOException {}

    private static void checkReaders(File[] previous) throws IOException {
        for (File session : previous) if (readers.containsKey(session)) throw new Busy();
    }

    void preserve(DriveRing ring) throws IOException {
        recover();
        File[] previous = sessions();
        synchronized (readers) { checkReaders(previous); }
        File pending = new File(dir, ".pending");
        try {
            ring.copyTo(pending);
            synchronized (readers) {
                checkReaders(previous);
                long id = System.currentTimeMillis();
                if (previous.length > 0) id = Math.max(id, 1 + Long.parseLong(previous[0].getName().substring(8)));
                File next = new File(dir, String.format(Locale.US, "session-%016d", id));
                if (!pending.renameTo(next)) throw new IOException("Cannot publish saved session");
                // After a power loss here, recover() selects next and reclaims the older directory.
                for (File old : previous) erase(old);
            }
        } finally {
            erase(pending);
        }
    }
}
