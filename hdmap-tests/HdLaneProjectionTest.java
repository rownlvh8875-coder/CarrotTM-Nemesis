package kr.carrot.tmwidget;

import java.io.*;
import java.util.Locale;

/** Verify the shipping decoder against the 48 source vertices of NGII B2218B105001.
 * The CSV retains original EPSG:5179 east/north plus the independently transformed WGS84 reference. */
public final class HdLaneProjectionTest {
    private static double distance(double latitude, double longitude, HdLaneTile.Line line) {
        double best = Double.POSITIVE_INFINITY;
        double lonScale = Math.cos(Math.toRadians(latitude)) * 111319.5;
        for (int i = 1; i < line.latE7.length; i++) {
            double ex = (line.lonE7[i-1] * 1e-7 - longitude) * lonScale;
            double ny = (line.latE7[i-1] * 1e-7 - latitude) * 111132.0;
            double dx = (line.lonE7[i] - line.lonE7[i-1]) * 1e-7 * lonScale;
            double dy = (line.latE7[i] - line.latE7[i-1]) * 1e-7 * 111132.0;
            double length2 = dx * dx + dy * dy;
            double t = length2 > 0 ? Math.max(0, Math.min(1, -(ex*dx + ny*dy) / length2)) : 0;
            best = Math.min(best, Math.hypot(ex + t * dx, ny + t * dy));
        }
        return best;
    }

    public static void main(String[] args) throws Exception {
        File assets = new File(args[0]);
        double peak = 0;
        int count = 0;
        try (BufferedReader input = new BufferedReader(new FileReader(args[1]))) {
            input.readLine();
            String row;
            while ((row = input.readLine()) != null) {
                String[] fields = row.split(",");
                double lon = Double.parseDouble(fields[2]), lat = Double.parseDouble(fields[3]);
                String name = HdLaneTile.cell(lat) + "_" + HdLaneTile.cell(lon) + ".hlt";
                double nearest = Double.POSITIVE_INFINITY;
                try (InputStream stream = new FileInputStream(new File(assets, name))) {
                    for (HdLaneTile.Line l : HdLaneTile.read(stream).lines) {
                        if (l.id == 1516 && l.type == 212 && l.kind == 503 && l.latE7.length < 48)
                            nearest = Math.min(nearest, distance(lat, lon, l));
                    }
                }
                if (!(nearest <= .05)) throw new AssertionError("SHP to tile disagreement " + nearest);
                peak = Math.max(peak, nearest);
                count++;
            }
        }
        if (count != 48) throw new AssertionError("source count");
        System.out.printf(Locale.US, "PASS %d EPSG:5179 to WGS84 source controls, B2 paint 212/503; max error %.4f m%n", count, peak);
    }
}
