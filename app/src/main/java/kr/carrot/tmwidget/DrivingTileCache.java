package kr.carrot.tmwidget;

import java.io.*;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Locale;
import kr.carrot.maplink.MapGrid;

/** App-private automatic tiles. Callers serialize all operations on a background thread. */
final class DrivingTileCache {
    static final int MAX_TILES = 256;
    static final long MAX_BYTES = 24L * 1024 * 1024;
    static final long FRESH_MS = 7L * 24 * 60 * 60 * 1000;
    private static final int LEGACY_MAGIC = 0x544d4401, MAGIC = 0x544d4402;
    private final File directory;

    DrivingTileCache(File files) { directory = new File(files, "driving-scenery-v1"); }

    static boolean fresh(long saved, long now) { return saved <= now && now - saved < FRESH_MS; }

    static final class Usage {
        final int tiles;
        final long bytes;
        Usage(int tiles, long bytes) { this.tiles = tiles; this.bytes = bytes; }
        String summary() {
            String size = bytes < 1024 * 1024 ? (bytes + 1023) / 1024 + " KiB"
                    : String.format(Locale.KOREA, "%.1f MiB", bytes / 1048576.0);
            return "자동 저장 구역 " + tiles + "곳 · " + size + " / 24 MiB";
        }
    }

    private File tileFile(long key) {
        if (!MapGrid.valid(key)) throw new IllegalArgumentException("지도 구역 번호 오류");
        return new File(directory, Long.toString(key) + ".tile");
    }

    SceneryStore.Entry read(long key, long now) throws IOException {
        File file = tileFile(key);
        if (!file.isFile()) return null;
        MapTileIO.Box bounds = SceneryWindow.box(key);
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(file)))) {
            int version = in.readInt();
            if ((version != MAGIC && version != LEGACY_MAGIC) || in.readLong() != key) throw new IOException("캐시 구역 번호 오류");
            SceneryStore.Entry entry = SceneryStore.readEntry(in, true, version == MAGIC);
            Scenery.Area area = entry.tile.area;
            if (area.south != bounds.south || area.west != bounds.west || area.north != bounds.north
                    || area.east != bounds.east || in.read() != -1) throw new IOException("캐시 구역 범위 오류");
            // The header records the fetch date. mtime independently tracks access for eviction.
            file.setLastModified(now);
            return entry;
        } catch (IOException damaged) {
            // Only this tile is affected. A replacement can be fetched on the same visit.
            if (!file.delete() && file.exists()) throw damaged;
            return null;
        }
    }

    Usage save(long key, SceneryStore.Entry entry) throws IOException {
        File target = tileFile(key);
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("자동 저장 폴더를 열 수 없습니다.");
        // A process stop can leave at most this single, uncommitted file.
        File pending = new File(directory, "pending.tmp");
        try {
            try (FileOutputStream stream = new FileOutputStream(pending);
                    DataOutputStream out = new DataOutputStream(new BufferedOutputStream(stream))) {
                out.writeInt(MAGIC);
                out.writeLong(key);
                SceneryStore.write(out, entry);
                out.flush();
                stream.getFD().sync();
            }
            File[] previous = tiles();
            long bytes = pending.length();
            if (bytes > MAX_BYTES) throw new IOException("자동 저장 용량 초과");
            int count = 1;
            for (File file : previous) {
                if (!file.equals(target)) { bytes += file.length(); count++; }
            }
            if (count > MAX_TILES || bytes > MAX_BYTES) {
                Arrays.sort(previous, new Comparator<File>() {
                    @Override public int compare(File a, File b) {
                        return Long.compare(a.lastModified(), b.lastModified());
                    }
                });
                for (File victim : previous) {
                    if (count <= MAX_TILES && bytes <= MAX_BYTES) break;
                    if (victim.equals(target)) continue;
                    long length = victim.length();
                    if (!victim.delete()) throw new IOException("자동 저장 공간을 확보할 수 없습니다.");
                    bytes -= length;
                    count--;
                }
            }
            if (!pending.renameTo(target)) throw new IOException("자동 저장 구역을 교체하지 못했습니다.");
            return new Usage(count, bytes);
        } finally {
            if (pending.exists()) pending.delete();
        }
    }

    private File[] tiles() throws IOException {
        if (!directory.exists()) return new File[0];
        File[] files = directory.listFiles(new FilenameFilter() {
            @Override public boolean accept(File dir, String name) { return name.endsWith(".tile"); }
        });
        if (files == null) throw new IOException("자동 저장 목록을 열 수 없습니다.");
        return files;
    }

    Usage usage() throws IOException {
        File[] files = tiles();
        long bytes = 0;
        for (File file : files) bytes += file.length();
        return new Usage(files.length, bytes);
    }

    void clear() throws IOException {
        for (File tile : tiles()) {
            if (!tile.delete()) throw new IOException("자동 저장 구역을 지울 수 없습니다.");
        }
        File pending = new File(directory, "pending.tmp");
        if (pending.exists() && !pending.delete()) throw new IOException("임시 지도 파일을 지울 수 없습니다.");
    }
}
