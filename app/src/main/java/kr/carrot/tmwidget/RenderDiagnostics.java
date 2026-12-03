package kr.carrot.tmwidget;

/** Latest complete, immutable window for each view. Export can run on the USB worker. */
final class RenderDiagnostics {
    static final int FULLSCREEN = 0, PREVIEW = 1;
    private static final RenderPerformance.Window[] latest = new RenderPerformance.Window[2];
    private static final String[] NAMES = {"interval", "draw", "road", "scenery", "vehicle", "hud"};
    private static final String[] LABELS = {"프레임 간격", "전체 그리기", "도로", "주변 경관", "차량 래스터", "HUD"};

    static void update(int view, RenderPerformance.Window result) {
        synchronized (RenderDiagnostics.class) { latest[view] = result; }
        if (DriveCapture.enabled()) {
            int source = view == PREVIEW ? DriveLog.PERF_PREVIEW : DriveLog.PERF_FULLSCREEN;
            DriveCapture.offer(source, DriveCapture.now(), result.encode());
        }
    }

    static synchronized String exportText() {
        StringBuilder out = new StringBuilder("view,frames,intervals,fps_milli");
        for (String metric : NAMES) {
            out.append(',').append(metric).append("_avg_us,").append(metric).append("_p95_us,")
                    .append(metric).append("_max_us");
        }
        out.append(",window_ms\n");
        for (int view = 0; view < latest.length; view++) {
            RenderPerformance.Window window = latest[view];
            if (window == null) continue;
            out.append(view == PREVIEW ? "preview," : "fullscreen,").append(window.frames())
                    .append(',').append(window.intervals()).append(',').append(window.fpsMilli());
            for (int metric = 0; metric < NAMES.length; metric++) {
                for (int s = 0; s < 3; s++) out.append(',').append(window.micros(metric, s));
            }
            out.append(',').append(window.elapsedNanos / 1000000L).append('\n');
        }
        return out.toString();
    }

    static String display() {
        StringBuilder out = new StringBuilder();
        appendView(out, FULLSCREEN, "전체 화면");
        out.append("\n\n");
        appendView(out, PREVIEW, "설정 미리보기");
        return out.toString();
    }

    private static void appendView(StringBuilder out, int view, String title) {
        RenderPerformance.Window window;
        synchronized (RenderDiagnostics.class) { window = latest[view]; }
        out.append(title);
        if (window == null) {
            out.append(" · 측정 대기");
            return;
        }
        boolean fresh = System.nanoTime() - window.endedNanos < 2 * RenderPerformance.SECOND;
        out.append(view == PREVIEW && fresh ? " · 실시간" : " · 최근 측정").append(" · ")
                .append(window.elapsedNanos / 1000000L).append(" ms 동안 ").append(window.frames()).append("프레임");
        if (window.intervals() > 0) out.append(" · 활성 ").append(Math.round(window.fpsMilli() / 100f) / 10f).append(" FPS");
        out.append("\n평균 / P95 / 최대 (ms)");
        for (int m = 0; m < LABELS.length; m++) {
            out.append('\n').append(LABELS[m]).append("  ");
            if (m == RenderPerformance.INTERVAL && window.intervals() == 0) {
                out.append("연속 프레임 대기");
                continue;
            }
            for (int s = 0; s < 3; s++) {
                if (s > 0) out.append(" / ");
                int us = window.micros(m, s);
                int hundredths = (us + 5) / 10;
                out.append(hundredths / 100).append('.');
                if (hundredths % 100 < 10) out.append('0');
                out.append(hundredths % 100);
            }
        }
    }
}
