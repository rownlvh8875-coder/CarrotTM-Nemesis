package kr.carrot.tmwidget;

import java.io.File;
import java.io.IOException;
import java.io.PrintStream;

/** Deterministic CSV observations at each distinct record time. No device or wall clock needed. */
public final class ReplayCsv {
    static final String HEADER = "elapsed_ms,frame_present,speed_kph,limit_kph,car_signal_status,"
            + "brake_lights,left_blinker,right_blinker,left_blind_spot,right_blind_spot,"
            + "lead_source,lead_track_id,lead_x_m,lead_y_m,lead_cue,other_targets,path_points,lane_lines,"
            + "nav_source,guidance,route_points,remaining_m,remaining_s,turn_m,nav_limit_kph,"
            + "sdi_type,sdi_m,sdi_limit_kph,section_limit_kph,lamp_mask,recommended_lane_mask,"
            + "selfdrive_enabled,gps_has_fix,gps_horizontal_accuracy_m,plan_accel_mps2,"
            + "plan_source,live_pose_received,selfdrive_alert_status,tunnel_loss_state,tunnel_loss_ms"
            + DeviceMetrics.csvHeader();

    public static void main(String[] args) {
        if (args.length != 1) {
            System.err.println("Usage: ReplayCsv <segment.tmr | saved-session-directory>");
            System.exit(2);
        }
        try {
            write(new File(args[0]), System.out);
            if (System.out.checkError()) throw new IOException("CSV output failed");
        } catch (IOException | SecurityException invalid) {
            System.err.println("Cannot replay recording: " + invalid.getMessage());
            System.exit(1);
        }
    }

    static void write(File input, PrintStream out) throws IOException {
        try (ReplaySource source = new ReplaySource(input)) {
            out.println(HEADER);
            while (!source.ended()) {
                long at = source.nextTimeMs();
                RoadFrame frame = source.frameAt(at);
                int signals = source.signalStatus();
                StringBuilder row = new StringBuilder();
                row.append(at).append(',').append(frame == null ? 0 : 1);
                if (frame == null) frame = new RoadFrame();
                row.append(',').append(frame.speedKph).append(',').append(frame.limitKph).append(',').append(signals);
                for (int bit = RoadFrame.BRAKE_LIGHTS; bit <= RoadFrame.BLIND_RIGHT; bit <<= 1) {
                    row.append(',');
                    if (signals >= 0) row.append((signals & bit) == 0 ? 0 : 1);
                }
                row.append(',').append(frame.leadSource).append(',').append(frame.leadTrackId).append(',');
                if (!Float.isNaN(frame.leadX)) row.append(frame.leadX);
                row.append(',');
                if (!Float.isNaN(frame.leadY)) row.append(frame.leadY);
                row.append(',').append(frame.leadCue).append(',').append(frame.others.length / 2)
                        .append(',').append(frame.pathX.length).append(',').append(frame.laneX.length);
                NavInfo nav = frame.nav;
                row.append(',').append(nav.source).append(',').append(nav.guidance)
                        .append(',').append(nav.routePointCount).append(',').append(nav.remainingM)
                        .append(',').append(nav.remainingSec).append(',').append(nav.turnM)
                        .append(',').append(nav.roadLimitKph).append(',').append(nav.sdiType)
                        .append(',').append(nav.sdiM).append(',').append(nav.sdiLimitKph)
                        .append(',').append(nav.sectionLimitKph).append(',').append(nav.lampMask)
                        .append(',').append(nav.recommendedMask);
                source.appendSurveyCsv(row);
                source.appendTunnelCsv(row);
                source.appendDeviceCsv(row);
                out.println(row);
            }
        }
    }
}
