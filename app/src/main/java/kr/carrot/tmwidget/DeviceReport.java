package kr.carrot.tmwidget;

import java.util.Locale;

/**
 * Screen and memory facts for diagnostics, free of Android types so the text can be tested.
 * Every performance number so far comes from a 1024x600 emulator; this records what the head
 * unit actually renders and how close the process gets to its heap limit on a long drive.
 */
final class DeviceReport {
    private static volatile int viewWidth, viewHeight;

    /** Latest 3D view size in pixels, set by the renderer when its viewport changes. */
    static void view(int width, int height) {
        viewWidth = width;
        viewHeight = height;
    }

    static int viewWidth() { return viewWidth; }
    static int viewHeight() { return viewHeight; }

    static final class Snapshot {
        final int screenWidth, screenHeight, densityDpi, viewWidth, viewHeight;
        final long maxHeap, usedHeap, peakUsedHeap, nativeHeap, uptimeMs;

        Snapshot(int screenWidth, int screenHeight, int densityDpi, int viewWidth, int viewHeight,
                 long maxHeap, long usedHeap, long peakUsedHeap, long nativeHeap, long uptimeMs) {
            this.screenWidth = screenWidth;
            this.screenHeight = screenHeight;
            this.densityDpi = densityDpi;
            this.viewWidth = viewWidth;
            this.viewHeight = viewHeight;
            this.maxHeap = maxHeap;
            this.usedHeap = usedHeap;
            this.peakUsedHeap = Math.max(peakUsedHeap, usedHeap);
            this.nativeHeap = nativeHeap;
            this.uptimeMs = uptimeMs;
        }

        /** Peak heap use as a share of the limit, 0..100, or -1 when the limit is unknown. */
        int peakPercent() {
            if (maxHeap <= 0 || maxHeap == Long.MAX_VALUE) return -1;
            return (int) Math.min(100, Math.round(peakUsedHeap * 100.0 / maxHeap));
        }
    }

    /** Text shown under the rendering diagnostics in settings. */
    static String display(Snapshot s) {
        StringBuilder out = new StringBuilder("기기 화면 · ");
        out.append(s.screenWidth).append('×').append(s.screenHeight).append(" px · ").append(s.densityDpi).append(" dpi");
        out.append("\n3D 화면 · ");
        if (s.viewWidth > 0 && s.viewHeight > 0) out.append(s.viewWidth).append('×').append(s.viewHeight).append(" px");
        else out.append("측정 대기");
        out.append("\n메모리 · 사용 ").append(mib(s.usedHeap)).append(" / 최대 사용 ").append(mib(s.peakUsedHeap))
                .append(" / 한도 ").append(s.maxHeap == Long.MAX_VALUE ? "제한 없음" : mib(s.maxHeap));
        int percent = s.peakPercent();
        if (percent >= 0) out.append(" (최대 ").append(percent).append("%)");
        out.append("\n네이티브 메모리 · ").append(mib(s.nativeHeap));
        out.append("\n앱 실행 시간 · ").append(duration(s.uptimeMs));
        return out.toString();
    }

    /** One header line and one value line for the USB diagnostics bundle. */
    static String exportText(Snapshot s) {
        return "screen_width_px,screen_height_px,density_dpi,view_width_px,view_height_px,"
                + "heap_max_bytes,heap_used_bytes,heap_peak_bytes,native_heap_bytes,uptime_ms\n"
                + s.screenWidth + ',' + s.screenHeight + ',' + s.densityDpi + ',' + s.viewWidth + ',' + s.viewHeight + ','
                + s.maxHeap + ',' + s.usedHeap + ',' + s.peakUsedHeap + ',' + s.nativeHeap + ',' + s.uptimeMs + '\n';
    }

    static String mib(long bytes) {
        if (bytes < 0) return "알 수 없음";
        return String.format(Locale.US, "%.1f MiB", bytes / 1048576.0);
    }

    static String duration(long ms) {
        if (ms < 0) return "알 수 없음";
        long minutes = ms / 60000;
        return minutes < 60 ? minutes + "분" : (minutes / 60) + "시간 " + (minutes % 60) + "분";
    }

    private DeviceReport() {}
}
