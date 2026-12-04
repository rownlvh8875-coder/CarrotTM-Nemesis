package kr.carrot.tmwidget;

/** NGII 정밀도로지도 구축 매뉴얼 (2023.7), B2 §9.4.7, tables 9.44–45.
 * Type describes paint in the B2 feature's digitized direction. Kind describes its use. */
final class HdLaneStyle {
    static boolean known(int type) {
        int color = type / 100, shape = type % 100;
        return color >= 1 && color <= 3 && (shape == 11 || shape == 12 || (shape >= 21 && shape <= 24));
    }

    static int color(int type) {
        switch (type / 100) {
            case 1: return 0xffffca31;
            case 2: return 0xfffafafa;
            case 3: return 0xff347de9;
            default: return 0;
        }
    }

    static boolean paired(int type) { return type / 10 % 10 == 2; }

    static boolean dashed(int type, boolean leftOfVehicle, boolean reversed) {
        boolean leftOfFeature = leftOfVehicle != reversed;
        int pattern = type % 10;
        return pattern == 2 || (pattern == 3 && leftOfFeature) || (pattern == 4 && !leftOfFeature);
    }
}
