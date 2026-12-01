package kr.carrot.tmwidget;

public final class SceneThemeTest {
    private static void check(boolean condition, String description) {
        if (!condition) throw new AssertionError(description);
    }

    private static boolean grayscale(int color) {
        return ((color >> 16) & 255) == ((color >> 8) & 255)
                && ((color >> 8) & 255) == (color & 255);
    }

    public static void main(String[] args) {
        SceneTheme classic = SceneTheme.CLASSIC, minimal = SceneTheme.MINIMAL;
        check(classic.routeHalfWidth == .52f && classic.laneHalfWidth == .073f,
                "classic keeps its original road geometry");
        check(minimal.routeHalfWidth >= .9f && minimal.routeHalfWidth <= 1.05f,
                "minimal route is about one vehicle wide");
        check(minimal.laneHalfWidth < classic.laneHalfWidth, "minimal lanes are thinner");
        int tree = 0xff3b594b, carRoof = 0xffcfdbdc;
        int nearby = minimal.sceneryHaze(tree, 18), distant = minimal.sceneryHaze(tree, 120);
        check(grayscale(nearby) && grayscale(distant) && (distant & 255) < (nearby & 255),
                "grey landscape blends into the distance");
        int roof = minimal.leadColor(carRoof), glass = minimal.leadColor(0xff334a59);
        check(grayscale(roof) && grayscale(glass) && (roof & 255) > (glass & 255)
                && (roof & 255) < (carRoof & 255), "neutral lead stays darker and keeps its contours");
        check(classic.leadColor(carRoof) == carRoof && !grayscale(classic.sceneryHaze(tree, 18)),
                "classic keeps its landscape and lead colors");
        System.out.println("PASS classic and minimal geometry, distance haze and lead palette");
    }
}
