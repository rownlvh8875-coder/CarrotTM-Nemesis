package kr.carrot.maplink;

import java.util.Locale;

/** Stable grid used by both ends of the hotspot link. No GPS session or route is transmitted. */
public final class MapGrid {
    public static final int PORT = 8765;
    public static final long NONE = -1;
    private static final int LAT_CELLS = 240, LON_CELLS = 192;

    public static long key(double lat, double lon) {
        if (!(lat >= -85 && lat < 85 && lon >= -180 && lon < 180)) return NONE;
        return (long)Math.floor((lat + 90) * LAT_CELLS) << 32
                | (long)Math.floor((lon + 180) * LON_CELLS);
    }

    public static boolean valid(long key) {
        long row = key >>> 32, col = key & 0xffffffffL;
        return row >= 5 * LAT_CELLS && row < 175 * LAT_CELLS && col < 360 * LON_CELLS;
    }

    public static double[] bounds(long key) {
        if (!valid(key)) throw new IllegalArgumentException("지도 구역 번호 오류");
        double south = (key >>> 32) / (double)LAT_CELLS - 90;
        double west = (key & 0xffffffffL) / (double)LON_CELLS - 180;
        double dy = 150.0 / 111320;
        double dx = dy / Math.cos(Math.toRadians(south + 0.5 / LAT_CELLS));
        return new double[]{Math.max(-85, south - dy), Math.max(-180, west - dx),
                Math.min(85, south + 1.0 / LAT_CELLS + dy), Math.min(180, west + 1.0 / LON_CELLS + dx)};
    }

    public static String bbox(long key) {
        double[] b = bounds(key);
        return String.format(Locale.US, "%.7f,%.7f,%.7f,%.7f", b[0], b[1], b[2], b[3]);
    }

    public static boolean privateHost(String host) {
        String[] pieces = host.split("[.]", -1);
        if (pieces.length != 4) return false;
        int[] nums = new int[4];
        for (int i = 0; i < pieces.length; i++) {
            if (!pieces[i].matches("0|[1-9][0-9]{0,2}")) return false;
            nums[i] = Integer.parseInt(pieces[i]);
            if (nums[i] > 255) return false;
        }
        return nums[0] == 10 || (nums[0] == 172 && nums[1] >= 16 && nums[1] <= 31)
                || (nums[0] == 192 && nums[1] == 168);
    }

    private MapGrid() {}
}
