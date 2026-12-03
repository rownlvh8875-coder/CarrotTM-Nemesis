package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Locale;

/** TMR source 10, version 1: fixed-order signed little-endian counters, no free text. */
final class DeviceMetrics {
    private static final String[] NAMES = {
        "widthPixels", "heightPixels", "densityDpi", "fullscreenWidthPixels", "fullscreenHeightPixels",
        "previewWidthPixels", "previewHeightPixels", "maxMemory", "totalMemory", "freeMemory",
        "nativeHeapSize", "nativeHeapAllocatedSize", "nativeHeapFreeSize", "mapDiskBytes", "mapGeometryBytes",
        "sceneryBufferBytes", "vehicleBitmapBytes", "vehicleBufferBytes"
    };
    private static final int VERSION = 1, LENGTH = 1 + 8 * NAMES.length;
    private final long[] values;

    DeviceMetrics(long... values) {
        if (values.length != NAMES.length) throw new IllegalArgumentException("Wrong device metric count");
        this.values = values.clone();
    }

    byte[] encode() {
        ByteBuffer wire = ByteBuffer.allocate(LENGTH).order(ByteOrder.LITTLE_ENDIAN);
        wire.put((byte)VERSION);
        for (long value : values) wire.putLong(value);
        return wire.array();
    }

    static DeviceMetrics decode(byte[] bytes) {
        if (bytes.length != LENGTH || bytes[0] != VERSION) return null;
        ByteBuffer wire = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        wire.get();
        long[] values = new long[NAMES.length];
        for (int i = 0; i < values.length; i++) {
            long v = wire.getLong();
            // A never-laid-out view has (0, 0). Unavailable cache counters use -1.
            long min = i < 3 ? 1 : (i == 13 || i >= 15) ? -1 : 0;
            long max = i < 7 ? 65535 : (1L << 44);
            if (v < min || v > max) return null;
            values[i] = v;
        }
        if ((values[3] == 0) != (values[4] == 0) || (values[5] == 0) != (values[6] == 0)) return null;
        return new DeviceMetrics(values);
    }

    String exportText() {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < NAMES.length; i++) out.append(NAMES[i]).append('=').append(values[i]).append('\n');
        return out.toString();
    }

    static String csvHeader() {
        StringBuilder out = new StringBuilder();
        for (String name : NAMES) out.append(',').append(name);
        return out.toString();
    }

    static void appendCsv(StringBuilder row, DeviceMetrics sample) {
        for (int i = 0; i < NAMES.length; i++) {
            row.append(',');
            if (sample != null) row.append(sample.values[i]);
        }
    }

    String display() {
        return "화면 " + size(0) + " · " + values[2] + " dpi"
                + "\n최근 전체 3D 뷰 " + size(3) + " · 설정 미리보기 " + size(5)
                + "\nJava 힙 (최대 / 확보 / 여유) " + memory(7) + " / " + memory(8) + " / " + memory(9)
                + "\n네이티브 힙 (전체 / 할당 / 여유) " + memory(10) + " / " + memory(11) + " / " + memory(12)
                + "\n지도 디스크 " + memory(13) + " · 지도 도형 메모리 " + memory(14)
                + "\n풍경 버퍼 " + memory(15) + " · 차량 타일 비트맵 " + memory(16) + " · 차량 버퍼 " + memory(17);
    }

    private String size(int index) {
        return values[index] > 0 ? values[index] + " × " + values[index + 1] + " px" : "측정 대기";
    }
    private String memory(int index) {
        long bytes = values[index];
        if (bytes < 0) return "측정 불가";
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format(Locale.US, "%.1f KiB", bytes / 1024d);
        return String.format(Locale.US, "%.1f MiB", bytes / 1048576d);
    }
}
