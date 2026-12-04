package kr.carrot.tmwidget;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Immutable HLT1 cell. WGS84 signed E7, latitude then longitude, integers in network order. */
final class HdLaneTile {
    static final int CELL_E7 = 50000;
    static final int MAX_BYTES = 512 * 1024;
    static final class Line {
        final int id, rightLink, leftLink, type, kind;
        final int[] latE7, lonE7;
        final int minLatE7, maxLatE7, minLonE7, maxLonE7;
        Line(int id, int rightLink, int leftLink, int type, int kind, int[] latE7, int[] lonE7) {
            this.id = id;
            this.rightLink = rightLink;
            this.leftLink = leftLink;
            this.type = type;
            this.kind = kind;
            this.latE7 = latE7;
            this.lonE7 = lonE7;
            int south = Integer.MAX_VALUE, north = Integer.MIN_VALUE;
            int west = Integer.MAX_VALUE, east = Integer.MIN_VALUE;
            for (int p = 0; p < latE7.length; p++) {
                south = Math.min(south, latE7[p]);
                north = Math.max(north, latE7[p]);
                west = Math.min(west, lonE7[p]);
                east = Math.max(east, lonE7[p]);
            }
            minLatE7 = south; maxLatE7 = north;
            minLonE7 = west; maxLonE7 = east;
        }
    }

    final Line[] lines;
    HdLaneTile(Line[] lines) { this.lines = lines; }

    static int cell(double degrees) {
        return (int) Math.floor(Math.round(degrees * 1e7) / (double) CELL_E7);
    }

    static HdLaneTile read(InputStream stream) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(stream));
        if (in.readInt() != 0x484c5431) throw new IOException("HLT1 header");
        int count = in.readInt();
        if (count < 1 || count > 2048) throw new IOException("HLT1 line count");
        Line[] lines = new Line[count];
        int budget = MAX_BYTES - 8 - count * 18;
        for (int i = 0; i < count; i++) {
            int id = in.readInt(), right = in.readInt(), left = in.readInt();
            int type = in.readUnsignedShort(), kind = in.readUnsignedShort();
            int points = in.readUnsignedShort();
            budget -= points * 8;
            if (id <= 0 || right < 0 || left < 0 || points < 2 || budget < 0)
                throw new IOException("HLT1 line");
            int[] lat = new int[points], lon = new int[points];
            for (int p = 0; p < points; p++) {
                lat[p] = in.readInt();
                lon[p] = in.readInt();
                if (lat[p] < -900000000 || lat[p] > 900000000
                        || lon[p] < -1800000000 || lon[p] > 1800000000) throw new IOException("WGS84 range");
            }
            lines[i] = new Line(id, right, left, type, kind, lat, lon);
        }
        if (in.read() != -1) throw new IOException("HLT1 trailing bytes");
        return new HdLaneTile(lines);
    }
}
