package kr.carrot.tmwidget;

import java.util.Arrays;

/** UI-thread collector. Durations enter in monotonic nanoseconds and are rounded only for export. */
final class RenderPerformance {
    static final int INTERVAL = 0, DRAW = 1, ROAD = 2, SCENERY = 3, VEHICLE = 4, HUD = 5, METRICS = 6;
    static final long SECOND = 1000000000L;
    private final Series[] series = new Series[METRICS];
    private long windowStart, previousDraw;
    private boolean windowOpen, hasPreviousDraw;

    RenderPerformance() {
        for (int i = 0; i < METRICS; i++) series[i] = new Series();
    }

    static final class Stages {
        long road, scenery, vehicle, hud;
    }

    void reset() {
        windowOpen = false;
        idle();
        clear();
    }

    void idle() {
        hasPreviousDraw = false;
    }

    void drawn(long start, long end, Stages stages) {
        if (hasPreviousDraw && start > previousDraw) series[INTERVAL].add(start - previousDraw);
        previousDraw = start;
        hasPreviousDraw = true;
        series[DRAW].add(end - start);
        series[ROAD].add(stages.road);
        series[SCENERY].add(stages.scenery);
        series[VEHICLE].add(stages.vehicle);
        series[HUD].add(stages.hud);
    }

    // Poll on existing display callbacks, including the idle poll. Never schedule a frame for metrics.
    Window tick(long now) {
        if (!windowOpen) {
            windowOpen = true;
            windowStart = now;
            return null;
        }
        long elapsed = now - windowStart;
        if (elapsed < SECOND) return null;
        windowStart = now;
        if (series[DRAW].count == 0) return null;
        Window result = new Window(now, elapsed, series);
        clear();
        return result;
    }

    private void clear() {
        for (Series values : series) values.clear();
    }

    private static final class Series {
        // The app targets at most 30 FPS. Keep exact ns quantiles up through 128 draws/window.
        final long[] values = new long[128];
        // For higher rates, 16 bins per power of two, with exact counts and an upper-edge p95.
        final int[] bins = new int[16 * 41];
        int count;
        long sum, max;

        void add(long nanos) {
            // Bound both the v1 wire representation and the aggregate arithmetic.
            long value = Math.max(0L, Math.min(1000000000000L, nanos));
            if (count == 1000000) return;
            if (count < values.length) values[count] = value;
            else {
                if (count == values.length) for (long prior : values) bins[bin(prior)]++;
                bins[bin(value)]++;
            }
            count++;
            sum += value;
            max = Math.max(max, value);
        }

        private static int bin(long value) {
            if (value < 16) return (int) value;
            int shift = 63 - Long.numberOfLeadingZeros(value) - 4;
            return (shift << 4) + (int)(value >> shift);
        }

        long p95() {
            if (count == 0) return 0;
            int rank = (count * 95 + 99) / 100;
            if (count <= values.length) {
                Arrays.sort(values, 0, count);
                return values[rank - 1];
            }
            for (int i = 0; i < bins.length; i++) {
                rank -= bins[i];
                if (rank <= 0) {
                    int shift = Math.max(0, i / 16 - 1);
                    long upper = (((long)(i - (shift << 4)) + 1) << shift) - 1;
                    return Math.min(upper, max);
                }
            }
            return max;
        }

        void clear() {
            if (count > values.length) Arrays.fill(bins, 0);
            count = 0;
            sum = max = 0;
        }
    }

    /** Drive recording performance window, v1. A fixed 88 bytes, little-endian u32s only, with no absolute timestamps. */
    static final class Window {
        static final int WORDS = 4 + 3 * METRICS;
        final long endedNanos, elapsedNanos;
        private final int[] words = new int[WORDS];

        private Window(long end, long elapsed, Series[] rows) {
            endedNanos = end;
            elapsedNanos = elapsed;
            Series intervals = rows[INTERVAL];
            words[0] = 1;
            words[1] = rows[DRAW].count;
            words[2] = intervals.count;
            words[3] = intervals.sum == 0 ? 0 : (int)Math.min(1000000L,
                    Math.round((double) intervals.count * SECOND * 1000 / intervals.sum));
            for (int i = 0; i < METRICS; i++) {
                Series row = rows[i];
                int index = 4 + i * 3;
                words[index] = row.count == 0 ? 0 : (int)Math.round((double) row.sum / row.count / 1000);
                words[index + 1] = micros(row.p95());
                words[index + 2] = micros(row.max);
            }
        }

        private static int micros(long nanos) { return (int)((nanos + 500) / 1000); }
        int frames() { return words[1]; }
        int intervals() { return words[2]; }
        int fpsMilli() { return words[3]; }
        int micros(int metric, int statistic) { return words[4 + metric * 3 + statistic]; }

        byte[] encode() {
            byte[] payload = new byte[4 * WORDS];
            for (int i = 0; i < words.length; i++) {
                int word = words[i];
                for (int b = 0; b < 4; b++) payload[4 * i + b] = (byte)(word >>> (8 * b));
            }
            return payload;
        }
    }
}
