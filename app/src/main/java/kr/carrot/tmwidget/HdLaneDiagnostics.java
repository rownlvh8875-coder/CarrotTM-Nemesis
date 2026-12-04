package kr.carrot.tmwidget;

/** Per-process live fullscreen observations. The fixed-width recording contains no positions or link IDs. */
final class HdLaneDiagnostics {
    private static final String[] CODES = {"unknown", "matched", "no_pose", "no_tile", "no_vision",
            "no_link", "no_boundary", "mismatch", "ambiguous"};
    private static final String[] LABELS = {"대기", "맞춤", "위치·방향 대기", "타일 없음 또는 읽는 중",
            "양쪽 차선 관측 대기", "같은 방향 차로 없음", "차로 경계 부족", "오차 초과", "후보 중복"};
    private static long decisions, matches, lastRecord;
    private static int state, cm = 65535;

    static synchronized void sample(String status, float error) {
        int code = 0;
        for (int i = 1; i < CODES.length; i++) if (CODES[i].equals(status)) { code = i; break; }
        long now = DriveCapture.now();
        int residual = error >= 0 && error < 655.34f ? Math.round(error * 100) : 65535;
        boolean changed = decisions == 0 || code != state;
        state = code;
        cm = residual;
        decisions++;
        if (code == 1) matches++;
        if (DriveCapture.enabled() && (changed || now - lastRecord >= 1000 || now < lastRecord)) {
            lastRecord = now;
            DriveCapture.offer(DriveLog.HD_LANES, now, new byte[] {1, (byte)code, (byte)(cm >> 8), (byte)cm});
        }
    }

    static byte[] redact(byte[] payload) {
        if (payload.length != 4 || payload[0] != 1 || (payload[1] & 255) >= CODES.length) return null;
        return payload.clone();
    }

    static synchronized String display() {
        return "국토지리정보원 정밀도로지도 · " + LABELS[state] + (cm == 65535 ? "" : " · 오차 " + cm + " cm")
                + "\n현재 실행 중 실시간 맞춤 " + matches + " / " + decisions + "회";
    }

    static synchronized String exportText() {
        return "source=국토지리정보원 정밀도로지도\nliveDecisions=" + decisions + "\nliveMatches=" + matches
                + "\nlastStatus=" + CODES[state] + "\nlastErrorCm=" + (cm == 65535 ? "unknown" : cm) + "\n";
    }

    private HdLaneDiagnostics() {}
}
