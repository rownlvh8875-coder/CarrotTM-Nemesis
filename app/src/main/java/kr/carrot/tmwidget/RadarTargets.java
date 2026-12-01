package kr.carrot.tmwidget;

import java.nio.Buffer;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Comparator;

/**
 * Other vehicles in compact radarState (service 13), as published by CarrotPilot's
 * realtime/compact_state.py: leadOne, leadTwo, leadRight, leadLeft (one struct each), then
 * leadsLeft, leadsCenter, leadsRight, leadsLeft2, leadsRight2, leadsCutIn (u8 count + structs).
 * Each struct is 63 bytes: dRel, yRel, vRel, aRel, vLead, aLead, dPath, vLat, vLeadK, aLeadK (f32),
 * fcw, status (bool), aLeadTau, modelProb (f32), radar (bool), radarTrackId (i32), jLead, score (f32).
 *
 * The lists are only trusted when the whole record parses to its exact end with that layout.
 * A build with a different struct leaves the other vehicles empty; leadOne is parsed elsewhere.
 * Selection follows the Carrot Vision 3D viewer: skip invalid entries and the synthetic on-path
 * SCC copy, merge entries that share a track ID or sit within 2.5 m / 1 m of each other.
 */
final class RadarTargets {
    static final int MAX = 6;
    static final float[] NONE = new float[0];
    private static final int STRUCT = 63, SINGLES = 4, LISTS = 6;
    private static final float MIN_X = -10f, MAX_X = 120f, MAX_Y = 12f;
    // Lists are usually a few entries; later ones are still parsed for layout validation.
    private static final int CANDIDATES = 64;

    private RadarTargets() {}

    /**
     * Returns packed {x0, y0, x1, y1, ...} metres (x forward, y left), nearest first,
     * excluding the displayed lead at (leadX, leadY). {@code record} must be positioned at the
     * first byte of leadOne; its position is not changed.
     */
    static float[] others(ByteBuffer record, float leadX, float leadY) {
        ByteBuffer in = record.duplicate().order(record.order());
        float[] xs = new float[CANDIDATES], ys = new float[CANDIDATES];
        int[] ids = new int[CANDIDATES];
        int count = 0, leadId = -1;
        try {
            for (int slot = 0; slot < SINGLES; slot++) {
                Target t = read(in);
                if (slot == 0) {
                    leadId = t.status ? t.trackId : -1;
                    continue;
                }
                count = add(t, xs, ys, ids, count);
            }
            for (int list = 0; list < LISTS; list++) {
                int entries = in.get() & 255;
                if ((long) entries * STRUCT > in.remaining()) return NONE;
                for (int i = 0; i < entries; i++) count = add(read(in), xs, ys, ids, count);
            }
        } catch (BufferUnderflowException differentLayout) {
            return NONE;
        }
        if (in.hasRemaining()) return NONE;

        boolean haveLead = finite(leadX) && finite(leadY);
        int kept = 0;
        int[] order = new int[count];
        for (int i = 0; i < count; i++) {
            if (leadId >= 0 && ids[i] == leadId) continue;
            if (haveLead && near(xs[i], ys[i], leadX, leadY)) continue;
            boolean duplicate = false;
            for (int k = 0; k < kept && !duplicate; k++) {
                int j = order[k];
                duplicate = (ids[i] >= 0 && ids[i] == ids[j]) || near(xs[i], ys[i], xs[j], ys[j]);
            }
            if (!duplicate) order[kept++] = i;
        }
        if (kept == 0) return NONE;
        // Nearest first so the cap keeps the vehicles beside and just ahead of the driver.
        Integer[] sorted = new Integer[kept];
        for (int k = 0; k < kept; k++) sorted[k] = order[k];
        final float[] fx = xs, fy = ys;
        Arrays.sort(sorted, new Comparator<Integer>() {
            @Override public int compare(Integer a, Integer b) {
                return Float.compare(fx[a] * fx[a] + fy[a] * fy[a], fx[b] * fx[b] + fy[b] * fy[b]);
            }
        });
        int n = Math.min(MAX, kept);
        float[] out = new float[n * 2];
        for (int k = 0; k < n; k++) {
            out[2 * k] = xs[sorted[k]];
            out[2 * k + 1] = ys[sorted[k]];
        }
        return out;
    }

    private static int add(Target t, float[] xs, float[] ys, int[] ids, int count) {
        if (count >= CANDIDATES) return count;
        if (!t.status || !finite(t.x) || !finite(t.y) || t.x < MIN_X || t.x > MAX_X || Math.abs(t.y) > MAX_Y) return count;
        // carrot radard republishes the SCC lead centred on the path; the measured twin is kept.
        if (t.radar && t.y == 0f && t.dPath == 0f && t.vLat == 0f) return count;
        xs[count] = t.x;
        ys[count] = t.y;
        ids[count] = t.trackId >= 0 ? t.trackId : -1;
        return count + 1;
    }

    private static Target read(ByteBuffer in) {
        Target t = new Target();
        t.x = in.getFloat();
        t.y = in.getFloat();
        skip(in, 4 * 4); // vRel, aRel, vLead, aLead
        t.dPath = in.getFloat();
        t.vLat = in.getFloat();
        skip(in, 2 * 4 + 1); // vLeadK, aLeadK, fcw
        t.status = flag(in);
        skip(in, 2 * 4); // aLeadTau, modelProb
        t.radar = flag(in);
        t.trackId = in.getInt();
        skip(in, 2 * 4); // jLead, score
        return t;
    }

    private static final class Target {
        float x, y, dPath, vLat;
        boolean status, radar;
        int trackId;
    }

    private static boolean near(float x, float y, float otherX, float otherY) {
        return Math.abs(x - otherX) < 2.5f && Math.abs(y - otherY) < 1f;
    }

    private static boolean flag(ByteBuffer in) {
        int value = in.get() & 255;
        if (value > 1) throw new BufferUnderflowException();
        return value != 0;
    }

    private static void skip(ByteBuffer in, int bytes) {
        if (bytes > in.remaining()) throw new BufferUnderflowException();
        ((Buffer) in).position(in.position() + bytes);
    }

    private static boolean finite(float value) { return !Float.isNaN(value) && !Float.isInfinite(value); }
}
