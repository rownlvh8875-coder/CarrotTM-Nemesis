package kr.carrot.tmwidget;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Creates a single new archive at the selected mount root, publishing only after sync and close. */
final class DiagnosticsZip {
    interface MountCheck { void check() throws IOException; }
    interface Entries { void write(ZipOutputStream archive) throws IOException; }

    static File save(File root, MountCheck mount, Entries entries) throws IOException {
        mount.check();
        if (!root.isDirectory() || !root.canWrite()) throw new IOException("USB root is not writable");
        String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
        String name = "CarrotTM-" + stamp + "-" + UUID.randomUUID().toString();
        File pending = new File(root, name + ".part");
        File target = new File(root, name + ".zip");
        if (target.exists() || !pending.createNewFile()) throw new IOException("Archive name unavailable");
        boolean published = false;
        try {
            mount.check();
            try (FileOutputStream file = new FileOutputStream(pending)) {
                // Recheck after opening: a stick can disappear between path resolution and open.
                // Once validated, all payload bytes go through this same open descriptor.
                mount.check();
                try (ZipOutputStream zip = new ZipOutputStream(new BufferedOutputStream(file))) {
                    entries.write(zip);
                    zip.finish();
                    zip.flush();
                    file.getFD().sync();
                }
            }
            mount.check();
            if (target.exists() || !pending.renameTo(target)) throw new IOException("ZIP publication failed");
            published = true;
            mount.check();
            return target;
        } finally {
            if (!published) {
                // Never unlink a similarly named file on a newly inserted device.
                mount.check();
                if (pending.exists() && !pending.delete()) throw new IOException("Partial ZIP could not be removed");
            }
        }
    }

    static void text(ZipOutputStream zip, String fixedName, String text) throws IOException {
        zip.putNextEntry(new ZipEntry(fixedName));
        zip.write(text.getBytes("UTF-8"));
        zip.closeEntry();
    }

    static void copy(File source, OutputStream output) throws IOException {
        try (FileInputStream in = new FileInputStream(source)) {
            byte[] buffer = new byte[16 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) output.write(buffer, 0, read);
        }
    }

    static void requireDirectFile(File directory, File file) throws IOException {
        File expected = new File(directory.getCanonicalFile(), file.getName());
        if (!file.isFile() || !file.getCanonicalFile().equals(expected) || !directory.getCanonicalFile().equals(file.getParentFile().getCanonicalFile()))
            throw new IOException("Unexpected diagnostic input");
    }

    private DiagnosticsZip() {}
}
