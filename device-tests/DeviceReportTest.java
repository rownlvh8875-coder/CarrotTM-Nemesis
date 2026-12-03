package kr.carrot.tmwidget;

public final class DeviceReportTest {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    public static void main(String[] args) {
        DeviceReport.Snapshot waiting = new DeviceReport.Snapshot(1920, 720, 160, 0, 0,
                192L << 20, 40L << 20, 0, 12L << 20, 59_999);
        String text = DeviceReport.display(waiting);
        check(text.contains("1920×720 px · 160 dpi"), "screen line: " + text);
        check(text.contains("3D 화면 · 측정 대기"), "view not measured yet");
        check(waiting.peakUsedHeap == 40L << 20, "peak never below current use");
        check(text.contains("최대 사용 40.0 MiB") && text.contains("(최대 21%)"), "peak share: " + text);
        check(text.contains("앱 실행 시간 · 0분"), "minutes floor");

        DeviceReport.view(1280, 480);
        DeviceReport.Snapshot drive = new DeviceReport.Snapshot(1920, 720, 160,
                DeviceReport.viewWidth(), DeviceReport.viewHeight(), 192L << 20, 60L << 20, 150L << 20, 30L << 20,
                2 * 3_600_000L + 5 * 60_000L);
        text = DeviceReport.display(drive);
        check(text.contains("3D 화면 · 1280×480 px"), "view size: " + text);
        check(text.contains("(최대 78%)"), "peak percent rounding: " + text);
        check(text.contains("2시간 5분"), "hours: " + text);

        String csv = DeviceReport.exportText(drive);
        String[] lines = csv.split("\n");
        check(lines.length == 2 && lines[0].split(",").length == lines[1].split(",").length, "csv shape: " + csv);
        check(lines[1].startsWith("1920,720,160,1280,480,"), "csv values: " + csv);

        DeviceReport.Snapshot unlimited = new DeviceReport.Snapshot(800, 480, 120, 800, 400,
                Long.MAX_VALUE, 1, 1, 0, 0);
        check(unlimited.peakPercent() == -1 && DeviceReport.display(unlimited).contains("한도 제한 없음"), "no limit");
        check(DeviceReport.mib(-1).equals("알 수 없음"), "unknown bytes");
        System.out.println("device report tests passed");
    }
}
