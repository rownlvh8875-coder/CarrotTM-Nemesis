package kr.carrot.tmwidget;

/** Presentation of a matched passage, independent of the navigation position and guidance. */
final class PassageDisplay {
    static final float DEFAULT_WIDTH_M = 15.2f;
    private PassageDisplay() {}

    static float width(Scenery.PassageInfo info, RoadFrame frame) {
        if (Scenery.PassageInfo.validWidth(info.widthM)) return info.widthM;
        if (Scenery.PassageInfo.validLanes(info.lanes)) return info.lanes * 3.5f;
        if (RoadsideTarget.hasEdges(frame)) {
            float left = RoadsideTarget.edgeAt(frame, 0, 8);
            float right = RoadsideTarget.edgeAt(frame, 1, 8);
            float width = left - right;
            float path = LaneEstimator.at(frame.pathX, frame.pathY, 8, RoadsideTarget.MAX_SAMPLE_GAP);
            if (Scenery.PassageInfo.validWidth(width)
                    && RoadsideTarget.boundsRoad(frame, 8, path, 0, left, right)
                    && RoadsideTarget.boundsRoad(frame, 8, path, 1, right, left)) return width;
        }
        return DEFAULT_WIDTH_M;
    }

    static String name(int kind, String mapped) {
        if (kind == Scenery.CUTTING) return "지도 · 절개도로";
        if (!mapped.isEmpty()) return mapped;
        return kind == Scenery.UNDERPASS ? "지하차도" : "터널";
    }

    static String detail(int kind, int remaining, boolean estimated, boolean held, boolean recovering) {
        if (kind == Scenery.CUTTING) return "";
        String state = recovering ? " · 위치 복귀" : held ? " · 위치 보류" : estimated ? " · 위치 추정" : "";
        return " · 남은 " + Math.max(0, remaining) + "m" + state;
    }
}
