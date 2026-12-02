package kr.carrot.tmwidget;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.IOException;
import java.io.Reader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** An exact HMG USB mount in this app's mount namespace. Empty mountpoint directories are common. */
final class MountedUsb {
    final File root;
    final String identity;
    private static final String TABLE = "/proc/self/mountinfo";

    MountedUsb(File root, String identity) {
        this.root = root;
        this.identity = identity;
    }

    static List<MountedUsb> discover() throws IOException {
        Map<String, String[]> mounts;
        try (FileReader table = new FileReader(TABLE)) { mounts = read(table); }
        List<MountedUsb> result = new ArrayList<MountedUsb>();
        for (int i = 0; i < 3; i++) {
            String publicPath = "/storage/usb" + i, mediaPath = "/mnt/media_rw/usb" + i;
            String id = identify(mounts, publicPath, mediaPath);
            File root = new File(publicPath);
            File real = root.getCanonicalFile();
            if (id != null && (real.equals(root) || real.equals(new File(mediaPath))) && root.isDirectory() && root.canWrite()) {
                result.add(new MountedUsb(root, id));
            } else {
                // Some HMG builds expose only the alternate media_rw path. Ordinary app
                // permissions must already allow writing that exact mount root.
                File mediaRoot = new File(mediaPath);
                String[] media = mounts.get(mediaPath);
                if (physical(media) && mediaRoot.equals(mediaRoot.getCanonicalFile())
                        && mediaRoot.isDirectory() && mediaRoot.canWrite()) {
                    result.add(new MountedUsb(mediaRoot, media[0]));
                }
            }
        }
        return result;
    }

    void requireMounted() throws IOException {
        for (MountedUsb usb : discover()) {
            if (root.equals(usb.root) && identity.equals(usb.identity)) return;
        }
        throw new IOException("USB was removed or replaced");
    }

    // Rows hold the kernel mount ID, filesystem and source. Only writable root mounts qualify.
    static Map<String, String[]> read(Reader table) throws IOException {
        Map<String, String[]> mounts = new HashMap<String, String[]>();
        BufferedReader reader = new BufferedReader(table);
        String line;
        while ((line = reader.readLine()) != null) {
            int sep = line.indexOf(" - ");
            if (sep < 0) continue;
            String[] left = line.substring(0, sep).split(" ");
            String[] right = line.substring(sep + 3).split(" ");
            if (left.length < 6 || right.length < 3 || !left[4].matches("/(storage|mnt/media_rw)/usb[0-2]"))
                continue;
            // If overmounted, the newer top mount must qualify on its own.
            mounts.remove(left[4]);
            if (!"/".equals(left[3]) || !hasRw(left[5]) || !hasRw(right[2])) continue;
            mounts.put(left[4], new String[]{left[0], right[0], right[1]});
        }
        return mounts;
    }

    static String identify(Map<String, String[]> mounts, String publicPath, String mediaPath) {
        String[] visible = mounts.get(publicPath), backing = mounts.get(mediaPath);
        if (physical(visible)) return visible[0];
        if (visible != null && physical(backing)
                && ("fuse".equals(visible[1]) || "sdcardfs".equals(visible[1]))) {
            return visible[0] + "/" + backing[0];
        }
        return null;
    }

    private static boolean physical(String[] row) {
        if (row == null || !row[1].matches("vfat|msdos|exfat|texfat|tfat|fuseblk|ntfs3?|ext[234]"))
            return false;
        // USB mass storage appears as a SCSI disk, or vold's major:minor alias for it.
        return row[2].matches("/dev/block/sd[a-z]+[0-9]*")
                || row[2].matches("/dev/block/vold/(8|6[5-9]|7[0-1]|12[8-9]|13[0-5]):[0-9]+");
    }

    private static boolean hasRw(String options) { return ("," + options + ",").contains(",rw,"); }
}
