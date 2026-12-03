package kr.carrot.tmwidget;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Passive diagnostics for the four CVS1 schemas pinned in docs/compact-service-survey.md. */
final class CompactSurvey {
    private final Sample selfdrive = new Sample("selfdriveState", 1000);
    private final Sample gps = new Sample("gpsLocationExternal", 2000);
    private final Sample plan = new Sample("longitudinalPlan", 1000);
    private final Sample pose = new Sample("livePose", 1000);
    static final String WAITING = new CompactSurvey().status(0);

    private boolean enabled, hasFix;
    private float accuracy, acceleration, yawRate = Float.NaN;
    private int alertStatus, planSource;

    void clear() {
        selfdrive.count = gps.count = plan.count = pose.count = 0;
    }

    boolean observe(int service, ByteBuffer payload, long now) {
        if (!validPayload(service, payload)) return false;
        int start = payload.position();
        switch (service) {
            case 6:
                enabled = payload.get(start) == 1;
                alertStatus = payload.get(start + 2);
                selfdrive.received(now);
                break;
            case 7:
                hasFix = payload.get(start + 32) == 1;
                accuracy = payload.getFloat(start + 41);
                gps.received(now);
                break;
            case 8:
                acceleration = payload.getShort(start) != 0 ? payload.getFloat(start + 2) : Float.NaN;
                planSource = payload.get(payload.limit() - 5);
                plan.received(now);
                break;
            case 20:
                yawRate = headingRate(payload, start);
                pose.received(now);
                break;
            default:
                return false;
        }
        return true;
    }

    // Device axes are forward/right/down. Convert body rates to clockwise NED yaw rate.
    // Absolute yaw is not needed. Ignore uncertain attitude and poorly mounted/extreme poses.
    private static float headingRate(ByteBuffer p, int start) {
        if (p.get(start+24) != 1 || p.get(start+99) != 1 || p.get(start+100) != 1
                || p.get(start+101) != 1 || p.get(start+102) != 1) return Float.NaN;
        float roll = p.getFloat(start), pitch = p.getFloat(start+4);
        if (Math.abs(roll) > .6f || Math.abs(pitch) > .6f
                || !usableStd(p.getFloat(start+12)) || !usableStd(p.getFloat(start+16))
                || !usableStd(p.getFloat(start+91)) || !usableStd(p.getFloat(start+95))) return Float.NaN;
        double rate = (p.getFloat(start+79)*Math.sin(roll) + p.getFloat(start+83)*Math.cos(roll))
                / Math.cos(pitch);
        return Math.abs(rate) <= 1.2 ? (float)rate : Float.NaN;
    }

    private static boolean usableStd(float sigma) { return sigma >= 0 && sigma <= .12f; }

    float tunnelYawRate(long now) {
        return pose.count > 0 && now >= pose.last && now - pose.last < 250 ? yawRate : Float.NaN;
    }

    String status(long now) {
        StringBuilder out = new StringBuilder(192);
        if (selfdrive.appendStatus(out, now)) {
            out.append(" · enabled=").append(enabled ? 1 : 0).append(" · alertStatus=").append(alertStatus);
        }
        if (gps.appendStatus(out, now)) {
            out.append(" · hasFix=").append(hasFix ? 1 : 0).append(" · hAcc=");
            if (hasFix && accuracy >= 0) out.append(accuracy).append('m');
            else out.append("—");
        }
        if (plan.appendStatus(out, now)) {
            out.append(" · source=").append(planSource);
            if (!Float.isNaN(acceleration)) out.append(" · a0=").append(acceleration).append("m/s²");
        }
        pose.appendStatus(out, now);
        return out.toString();
    }

    void appendCsv(StringBuilder out, long now) {
        boolean selfFresh = selfdrive.fresh(now), gpsFresh = gps.fresh(now), planFresh = plan.fresh(now);
        out.append(',');
        if (selfFresh) out.append(enabled ? 1 : 0);
        out.append(',');
        if (gpsFresh) out.append(hasFix ? 1 : 0);
        out.append(',');
        if (gpsFresh && hasFix && accuracy >= 0) out.append(accuracy);
        out.append(',');
        if (planFresh && !Float.isNaN(acceleration)) out.append(acceleration);
        out.append(',');
        if (planFresh) out.append(planSource);
        out.append(',');
        if (pose.fresh(now)) out.append('1');
        out.append(',');
        if (selfFresh) out.append(alertStatus);
    }

    private static final class Sample {
        final String name;
        final long staleMs;
        long count, last;

        Sample(String name, long staleMs) { this.name = name; this.staleMs = staleMs; }
        void received(long now) { count++; last = now; }
        boolean fresh(long now) { return count > 0 && now >= last && now - last < staleMs; }

        boolean appendStatus(StringBuilder out, long now) {
            if (out.length() > 0) out.append('\n');
            out.append(name).append(" · ");
            if (count == 0) {
                out.append("미수신");
                return false;
            }
            out.append(count).append("건 · ");
            if (now >= last) out.append(now - last).append("ms 전");
            else out.append("시각 확인");
            if (fresh(now)) return true;
            out.append(" · 수신 지연");
            return false;
        }
    }

    /** Share the exact same wire checks with privacy export. start/end delimit the payload only. */
    static boolean validPayload(int service, byte[] data, int start, int end) {
        if (data == null || start < 0 || start > end || end > data.length) return false;
        return validPayload(service, ByteBuffer.wrap(data, start, end - start).order(ByteOrder.LITTLE_ENDIAN));
    }

    // Absolute reads preserve the cursor. A malformed service never mutates the previous observation.
    private static boolean validPayload(int service, ByteBuffer p) {
        int start = p.position(), length = p.remaining();
        switch (service) {
            case 6: {
                if (length < 10 || !within(p, start, 1) || !within(p, start + 1, 3)
                        || !within(p, start + 2, 2) || !within(p, start + 3, 3)) return false;
                int at = start + 4;
                for (int i = 0; i < 3; i++) {
                    if (p.limit() - at < 2) return false;
                    int bytes = p.getShort(at) & 0xffff;
                    at += 2;
                    if (bytes > p.limit() - at) return false;
                    at += bytes;
                }
                return at == p.limit();
            }
            case 7:
                return length == 57 && finite(p.getDouble(start)) && finite(p.getDouble(start + 8))
                        && finiteFloats(p, start + 16, 4) && within(p, start + 32, 1)
                        && finite(p.getDouble(start + 33)) && finiteFloats(p, start + 41, 2)
                        && finite(p.getDouble(start + 49));
            case 8: {
                int at = start;
                for (int i = 0; i < 3; i++) {
                    if (p.limit() - at < 2) return false;
                    int samples = p.getShort(at) & 0xffff;
                    at += 2;
                    if (samples > 1 || p.limit() - at < samples * 4 || !finiteFloats(p, at, samples)) return false;
                    at += samples * 4;
                }
                return p.limit() - at == 25 && finiteFloats(p, at, 2) && within(p, at + 20, 4)
                        && finiteFloats(p, at + 21, 1);
            }
            case 20:
                if (length != 111) return false;
                for (int i = 0; i < 4; i++) {
                    int at = start + 25 * i;
                    if (!finiteFloats(p, at, 6) || !within(p, at + 24, 1)) return false;
                }
                return within(p, start + 100, 1) && within(p, start + 101, 1) && within(p, start + 102, 1);
            default:
                return false;
        }
    }

    private static boolean within(ByteBuffer p, int at, int max) { return (p.get(at) & 255) <= max; }

    private static boolean finiteFloats(ByteBuffer p, int at, int count) {
        for (int i = 0; i < count; i++) if (!finite(p.getFloat(at + 4 * i))) return false;
        return true;
    }

    private static boolean finite(double value) { return !Double.isNaN(value) && !Double.isInfinite(value); }
}
