package kr.carrot.tmwidget;

import java.io.BufferedReader;
import java.io.FileReader;

/** Regenerate the TSV's last four columns with the archived production classes. */
public final class CameraReference {
    public static void main(String[] args) throws Exception {
        try (BufferedReader in = new BufferedReader(new FileReader(args[0]))) {
            System.out.println(in.readLine());
            String previous = "", line;
            AutoCamera camera = null;
            while ((line = in.readLine()) != null) {
                String[] row = line.split("\t", -1);
                if (!row[0].equals(previous)) camera = new AutoCamera();
                previous = row[0];
                int start = Integer.parseInt(row[1]), end = Integer.parseInt(row[2]);
                int step = Integer.parseInt(row[3]), fallback = Integer.parseInt(row[6]);
                boolean active = row[4].equals("1");
                RoadFrame frame = new RoadFrame();
                frame.speedKph = Integer.parseInt(row[5]);
                frame.motionSpeedMps = frame.speedKph / 3.6f;
                NavInfo.Builder nav = new NavInfo.Builder();
                nav.source = NavInfo.COMMA;
                nav.turnClass = Integer.parseInt(row[7]);
                nav.turn = nav.turnClass == NavInfo.TURN_LEFT ? "좌회전" : "우회전";
                nav.turnM = Integer.parseInt(row[8]);
                frame.nav = nav.build();
                frame.displayTurnM = Integer.parseInt(row[9]);
                frame.guidanceState = GuidanceDisplay.GUIDING;
                float curve = Float.parseFloat(row[10]);
                frame.freshVision = row[11].equals("1");
                frame.motionAccelMps2 = Float.parseFloat(row[12]);
                frame.pathX = new float[25];
                frame.pathY = new float[25];
                for (int i = 0; i < 25; i++) {
                    frame.pathX[i] = i;
                    frame.pathY[i] = .5f * curve * i * i;
                }
                switch (row[13]) {
                    case "drag359": camera.yaw = 359; camera.manualInput(start, true); break;
                    case "release": camera.endGesture(start); break;
                    case "dial45": camera.yaw = 45; camera.manualInput(start, false); break;
                    case "pause": camera.pause(start); break;
                    default: break;
                }
                int changes = 0;
                for (int time = start; time <= end; time += step) {
                    if (camera.sample(active, frame, fallback, time)) changes++;
                }
                for (int i = 0; i < 14; i++) System.out.print(row[i] + "\t");
                System.out.println(changes + "\t" + camera.yaw + "\t" + camera.pitch + "\t" + camera.zoom);
            }
        }
    }
}
