package kr.carrot.tmwidget;

import java.io.File;
import java.io.FileInputStream;

/** Run the production playback decoder and matcher against the synthetic HD-lane drive. */
public final class HdLaneReplayTest {
    public static void main(String[] args) throws Exception {
        File input = new File(args[0]);
        File first = input;
        if (input.isDirectory()) {
            File[] files = DriveRing.segmentFiles(input);
            if (files.length == 0) throw new AssertionError("Recording is empty");
            first = files[0];
        }
        long start;
        try (DriveLog.Reader r = new DriveLog.Reader(new FileInputStream(first))) {
            DriveLog.Record record;
            do {
                record = r.next();
                if (record == null) throw new AssertionError("Missing compact stream");
            } while (record.source != DriveLog.PRIMARY);
            start = record.deltaMs;
        }

        try (ReplaySource replay = new ReplaySource(input)) {
            for (int second = 3; second <= 30; second++) {
                if (second > 14 && second < 19) continue;
                RoadFrame frame = replay.frameAt(start + second * 1000);
                RoadFrame raw = replay.sampledRaw();
                NavInfo nav = frame == null ? NavInfo.EMPTY : frame.nav;
                if (raw == null || !raw.freshVision || !nav.usableSceneryPose(false))
                    throw new AssertionError("Missing recorded pose or camera at " + second);
                String tile = HdLaneTile.cell(nav.latitude) + "_" + HdLaneTile.cell(nav.longitude) + ".hlt";
                HdLaneMatch.Result result;
                try (FileInputStream in = new FileInputStream(new File(args[1], tile))) {
                    result = HdLaneMatch.fit(HdLaneTile.read(in), nav.latitude, nav.longitude, nav.headingDeg,
                            raw.laneX, raw.laneY, raw.laneProb);
                }
                String expected = second < 16 ? "matched" : "mismatch";
                if (!expected.equals(result.status) || result.matched != (second < 16))
                    throw new AssertionError(second + " s: " + result.status + " / " + result.error);
                if (result.matched && (result.marks.length != 2 || result.marks[0].kind != 501
                        || result.marks[1].kind != 505))
                    throw new AssertionError("Unexpected B2 pair at " + second);
            }
        }
        System.out.println("Production replay: 12/12 surveyed samples matched, 12/12 bowed samples rejected.");
    }
}
